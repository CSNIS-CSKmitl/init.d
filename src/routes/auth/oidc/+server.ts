import { json, redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import PocketBase from "pocketbase";
import { env } from "$env/dynamic/private";
import { requiredEnv } from "$lib/server/env";
import { AUTH_COOKIE } from "$lib/constants";
import { jsonErrorResponse } from "$lib/server/error";

// PocketBase handles the complete OAuth2 flow. This endpoint only persists the
// PocketBase session as an HttpOnly cookie for server-rendered pages.
const DEFAULT_STUDENT_TYPE_ID = "000000000000001";

export const POST: RequestHandler = async (event) => {
  const { request, cookies, url } = event;
  const payload = await request.json().catch((err) => {
    console.warn("[auth/oidc] Invalid JSON body:", err instanceof Error ? err.message : err);
    return null;
  });
  const token = payload?.token;
  const claimedId = payload?.record?.id;
  if (typeof token !== "string" || typeof claimedId !== "string") {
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
    const refreshed = await pb.collection("users").authRefresh();
    let record = refreshed.record;
    if (!record?.id || record.id !== claimedId) {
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
      const service = new PocketBase(env.POCKETBASE_URL);
      service.autoCancellation(false);
      await service.admins.authWithPassword(
        requiredEnv("PB_ADMIN_EMAIL"),
        requiredEnv("PB_ADMIN_PASSWORD"),
      );
      record = await service
        .collection("users")
        .update(record.id, { user_type: DEFAULT_STUDENT_TYPE_ID });
    }

    cookies.set(
      AUTH_COOKIE,
      JSON.stringify({ token: refreshed.token, record }),
      {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: url.protocol === "https:",
        maxAge: 60 * 60 * 24 * 7,
      },
    );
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
