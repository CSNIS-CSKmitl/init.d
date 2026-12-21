import { json, redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import crypto from "node:crypto";
import PocketBase from "pocketbase";
import { env } from "node:process";
import { requiredEnv } from "#lib/server/env";
import {
  isAdminOrSuperadmin,
  syncMissingStaffNames,
} from "#lib/server/iam-staff-sync";
import { AUTH_COOKIE } from "#lib/constants";
import { jsonErrorResponse } from "#lib/server/error";

const DEFAULT_STUDENT_TYPE_ID = "000000000000001";
const DEFAULT_OIDC_USERINFO_URL =
  "https://api.science.kmitl.ac.th/iam/oidc2/userinfo";
const ROLE_MAP: Record<string, string> = {
  student: "000000000000001",
  students: "000000000000001",
  teacher: "000000000000002",
  teachers: "000000000000002",
  staff: "000000000000002",
  guest: "000000000000003",
  guests: "000000000000003",
  reporter: "000000000000010",
  csnis_member: "000000000000011",
};

async function fetchOidcUserInfo(
  meta?: Record<string, any>,
): Promise<Record<string, any> | null> {
  if (meta?.accessToken) {
    try {
      const userInfoUrl = env.OIDC_USERINFO_URL || DEFAULT_OIDC_USERINFO_URL;
      const res = await fetch(userInfoUrl, {
        headers: { Authorization: `Bearer ${meta.accessToken}` },
      });
      if (res.ok) {
        return (await res.json()) as Record<string, any>;
      }
    } catch (err) {
      console.warn("[auth/oidc] Failed to fetch OIDC userinfo:", err);
    }
  }
  return null;
}

function resolveUserTypeId(
  identity: Record<string, any> | null,
  record?: Record<string, any> | null,
): string {
  const claimed =
    identity?.profile?.role ?? identity?.role ?? record?.iam_role;
  const normalized =
    typeof claimed === "string" ? claimed.trim().toLowerCase() : "";
  return ROLE_MAP[normalized] || DEFAULT_STUDENT_TYPE_ID;
}

async function createAdminPb(): Promise<PocketBase> {
  const service = new PocketBase(env.POCKETBASE_URL);
  service.autoCancellation(false);
  const email = requiredEnv("PB_ADMIN_EMAIL");
  const password = requiredEnv("PB_ADMIN_PASSWORD");
  try {
    await service.collection("_superusers").authWithPassword(email, password);
  } catch {
    await service.admins.authWithPassword(email, password);
  }
  return service;
}

export const POST: RequestHandler = async (event) => {
  const { request, cookies, url } = event;
  const payload = await request.json().catch((err) => {
    console.warn("[auth/oidc] Invalid JSON body:", err instanceof Error ? err.message : err);
    return null;
  });
  const token = payload?.token;
  const claimedId = payload?.record?.id;
  const meta =
    payload?.meta && typeof payload.meta === "object" ? payload.meta : undefined;
  if (typeof token !== "string" || (typeof claimedId !== "string" && !meta?.accessToken)) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_CREDENTIALS",
      message: "Missing PocketBase credentials.",
    });
  }

  try {
    const pb = new PocketBase(env.POCKETBASE_URL);
    pb.autoCancellation(false);
    pb.authStore.save(token, null);

    let record: any = null;
    let sessionToken = token;
    try {
      const refreshed = await pb
        .collection("users")
        .authRefresh({ expand: "user_type" });
      record = refreshed.record;
      sessionToken = refreshed.token || token;
    } catch {
      record = null;
    }

    const identity = await fetchOidcUserInfo(meta);
    if (identity && identity.email_verified === false) {
      return jsonErrorResponse(event, {
        status: 401,
        code: "OIDC_UNVERIFIED_EMAIL",
        message: "OIDC email is not verified.",
      });
    }
    const identityEmail = String(identity?.email || "").trim().toLowerCase();
    const recordEmail = String(record?.email || "").trim().toLowerCase();
    if (record?.id && identityEmail && recordEmail && identityEmail !== recordEmail) {
      return jsonErrorResponse(event, {
        status: 403,
        code: "ACCOUNT_MISMATCH",
        message: "OIDC account email does not match PocketBase account.",
      });
    }

    if (!record?.id && meta?.accessToken) {
      if (identityEmail) {
        const service = await createAdminPb();
        record = await service
          .collection("users")
          .getFirstListItem(service.filter("email = {:email}", { email: identityEmail }), {
            expand: "user_type",
          })
          .catch(() => null);
        if (!record) {
          const userTypeId = resolveUserTypeId(identity, null);
          const randomPassword = crypto.randomBytes(24).toString("hex");
          record = await service.collection("users").create(
            {
              email: identityEmail,
              emailVisibility: true,
              verified: true,
              name: String(identity?.name || identityEmail.split("@")[0]),
              password: randomPassword,
              passwordConfirm: randomPassword,
              user_type: [userTypeId],
            },
            { expand: "user_type" },
          );
        }
      }
    }

    if (!record?.id || (typeof claimedId === "string" && record.id !== claimedId)) {
      return jsonErrorResponse(event, {
        status: 401,
        code: "ACCOUNT_MISMATCH",
        message: "PocketBase account does not match.",
      });
    }

    const hasNoRole =
      !record.user_type ||
      (Array.isArray(record.user_type) && record.user_type.length === 0);
    if (hasNoRole) {
      const service = await createAdminPb();
      const userTypeId = resolveUserTypeId(identity, record);
      const patch: Record<string, any> = { user_type: [userTypeId] };
      if (!record.name && identity?.name) patch.name = String(identity.name);
      if (record.verified === false) patch.verified = true;
      record = await service
        .collection("users")
        .update(record.id, patch, { expand: "user_type" });
    }

    cookies.set(
      AUTH_COOKIE,
      JSON.stringify({ token: sessionToken, record }),
      {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: url.protocol === "https:",
        maxAge: 60 * 60 * 24 * 7,
      },
    );
    if (isAdminOrSuperadmin(record, identity)) {
      void syncMissingStaffNames(createAdminPb);
    }

    return json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    return jsonErrorResponse(event, {
      status: 503,
      code: "OIDC_SIGNIN_FAILED",
      message: "Could not complete PocketBase sign-in.",
      error: cause,
      logContext: "PocketBase OIDC sign-in failed",
    });
  }
};

export const GET: RequestHandler = async () => {
  throw redirect(303, "/");
};
