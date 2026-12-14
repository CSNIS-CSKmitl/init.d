// SvelteKit server hook — runs on every request.
// Resolves the authenticated `users` record into `event.locals.user`.

import type { Handle, HandleServerError, ServerInit } from "@sveltejs/kit";
import { building, dev } from "$app/environment";
import { startProvisioningRecovery } from "$lib/proxmox";
import { startNightlyIpRefresh } from "$lib/server/nightly-ip-refresh";
import { createPb } from "$lib/pb/server";
import { createHandleError, generateRequestId } from "$lib/server/error";
import type { UserRole } from "$lib/types";
import {
  isDocumentRequest,
  writeServiceAccessLog,
} from "$lib/server/service-access-log";
import { getUserRoles, isInitDAdmin } from "$lib/roles";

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
      const isAdm = resolveRole(full) === "admin";
      event.locals.user = {
        id: full.id,
        email: resolveEmail(full),
        name: full.name ?? full.username,
        username: full.username,
        role: resolveRole(full),
        roles: getUserRoles(full),
        isAdmin: isAdm,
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

  const response = await resolve(event);
  if (isDocumentRequest(event))
    void writeServiceAccessLog(event, response.status);
  try {
    response.headers.set("x-request-id", requestId);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set("x-request-id", requestId);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
};

export const handleError: HandleServerError = createHandleError("init.d");
