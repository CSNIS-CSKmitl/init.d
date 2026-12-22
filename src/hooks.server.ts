// SvelteKit server hook — runs on every request.
// Resolves the authenticated `users` record into `event.locals.user`.

import type { Handle, HandleServerError, ServerInit } from "@sveltejs/kit/hooks";
import { building, dev } from "$app/env";
import { startProvisioningRecovery } from "#lib/proxmox";
import { startNightlyIpRefresh } from "#lib/server/nightly-ip-refresh";
import { createPb } from "#lib/pb/server";
import { createHandleError, generateRequestId } from "#lib/server/error";
import type { UserRole } from "#lib/types";
import {
  isDocumentRequest,
  writeServiceAccessLog,
} from "#lib/server/service-access-log";
import {
  getUserRoles,
  hasInvalidRoleConfiguration,
  isInitDAdmin,
} from "#lib/roles";

function isAllowedForInvalidRole(pathname: string, method: string): boolean {
  if (pathname === "/logout" || pathname === "/auth/oidc") return true;
  if (method === "GET" && pathname === "/api/announcements") return true;
  if (
    /^\/api\/db\/api\/collections\/users\/(auth-refresh|auth-with-password|auth-with-oauth2|auth-methods)(?:$|\?)/.test(
      pathname,
    )
  ) {
    return true;
  }
  return false;
}

export const init: ServerInit = () => {
  if (!building && !dev) startProvisioningRecovery();
  if (!building && !dev) startNightlyIpRefresh();
};

function resolveRole(record: any): UserRole {
  return isInitDAdmin(record) ? "admin" : "user";
}

function resolveEmail(record: any): string {
  if (record.email) return record.email;
  if (record.username) return `${record.username}@cskmitl.internal`;
  return "unknown@cskmitl.internal";
}

function resolveRequestId(headerValue: string | null): string {
  const trimmed = headerValue?.trim();
  if (trimmed && /^[a-zA-Z0-9_-]{8,64}$/.test(trimmed)) {
    return trimmed;
  }
  return generateRequestId();
}

export const handle: Handle = async ({ event, resolve }) => {
  const requestId = resolveRequestId(event.request.headers.get("x-request-id"));
  event.locals.requestId = requestId;
  event.locals.pb = createPb(event);

  const pb = event.locals.pb;
  if (pb.authStore.isValid) {
    try {
      // authRefresh lives in `users` (the regular auth collection).
      // Follow up with a getOne that expands `user_type` so the role
      // check can read its `type` field.
      await pb.collection("users").authRefresh();
      const userId = pb.authStore.record?.id;
      if (!userId) throw new Error("no user id in auth store");
      const full = (await pb.collection("users").getOne(userId, {
        expand: "user_type",
      })) as unknown as any;
      const hasInvalidRole = hasInvalidRoleConfiguration(full);
      const isAdm = !hasInvalidRole && resolveRole(full) === "admin";
      event.locals.user = {
        id: full.id,
        email: resolveEmail(full),
        name: full.name ?? full.username,
        username: full.username,
        role: isAdm ? "admin" : "user",
        roles: getUserRoles(full),
        isAdmin: isAdm,
        hasInvalidRole,
      };
    } catch (err) {
      console.warn("[hooks] Failed to refresh PocketBase session:", {
        requestId,
        error: err instanceof Error ? err.message : err,
      });
      pb.authStore.clear();
      event.locals.user = null;
    }
  } else {
    event.locals.user = null;
  }

  if (
    event.locals.user?.hasInvalidRole &&
    (event.url.pathname.startsWith("/api/") || event.request.method !== "GET") &&
    !isAllowedForInvalidRole(event.url.pathname, event.request.method)
  ) {
    return new Response(
      JSON.stringify({
        error: {
          code: "INVALID_ROLE_CONFIGURATION",
          message:
            "Role ของบัญชีไม่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มบทบาทหลักให้บัญชี",
          requestId,
        },
      }),
      {
        status: 403,
        headers: {
          "content-type": "application/json",
          "x-request-id": requestId,
        },
      },
    );
  }

  const response = await resolve(event);
  if (isDocumentRequest(event))
    void writeServiceAccessLog(event, response.status);
  const applySecurityHeaders = (h: Headers) => {
    h.set("x-request-id", requestId);
    h.set("X-Frame-Options", "DENY");
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
    h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    h.set("Content-Security-Policy", "frame-ancestors 'none'");
  };
  try {
    applySecurityHeaders(response.headers);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    applySecurityHeaders(headers);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
};

export const handleError: HandleServerError = createHandleError("init.d");
