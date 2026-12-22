import { json } from "@sveltejs/kit";
import { createHash } from "node:crypto";
import { loadAnnouncements } from "#lib/server/announcements";
import { adminPb } from "#lib/server/instance-owners";
import { jsonErrorResponse } from "#lib/server/error";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  try {
    return json(
      {
        items: await loadAnnouncements(event.locals.pb, "initd"),
        configured: true,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (cause) {
    const missing = (cause as { status?: number }).status === 404;
    if (missing) {
      return json(
        { items: [], configured: false },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    return jsonErrorResponse(event, {
      status: 503,
      code: "ANNOUNCEMENTS_UNAVAILABLE",
      message: "Announcements service is temporarily unavailable.",
      error: cause,
      logContext: "Failed to load announcements",
      headers: { "Cache-Control": "no-store" },
    });
  }
};

const readRateLimit = new Map<string, { count: number; resetAt: number }>();
function checkReadRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = readRateLimit.get(key);
  if (!entry || now > entry.resetAt) {
    if (readRateLimit.size > 5000) {
      for (const [k, v] of readRateLimit) {
        if (now > v.resetAt) readRateLimit.delete(k);
      }
    }
    readRateLimit.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count += 1;
  return true;
}

export const POST: RequestHandler = async (event) => {
  let ip = "127.0.0.1";
  try {
    ip = event.getClientAddress();
  } catch (cause) {
    console.warn("[announcements] Could not resolve client IP:", cause instanceof Error ? cause.message : cause);
  }
  if (!checkReadRateLimit(event.locals.user?.id || ip)) {
    return json({ ok: false, recorded: false }, { status: 429 });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await event.request.json()) as Record<string, unknown>;
  } catch (cause) {
    console.warn("[announcements] Invalid JSON body:", cause instanceof Error ? cause.message : cause);
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_JSON",
      message: "Invalid JSON request body.",
    });
  }

  const announcement = String(payload.announcement || payload.id || "").trim();
  const revision = String(payload.revision || "default")
    .trim()
    .slice(0, 100);
  if (
    !announcement ||
    announcement === "legacy-flood" ||
    !/^[a-zA-Z0-9_-]{1,32}$/.test(announcement)
  ) {
    return json({ ok: true, recorded: false });
  }

  const user = event.locals.user?.id || undefined;
  const viewer_hash = createHash("sha256")
    .update(
      `${user || ip}:${event.request.headers.get("user-agent") || "unknown"}`,
    )
    .digest("hex")
    .slice(0, 64);

  try {
    const pb = await adminPb();
    await pb.collection("announcement_reads").create({
      announcement,
      revision,
      site: "r2e4nkzzi6mae93", // init.d relation in services
      ...(user ? { user } : {}),
      viewer_hash,
    });
    return json({ ok: true, recorded: true });
  } catch (cause) {
    console.warn(
      "[announcements] Failed to record read receipt:",
      cause instanceof Error ? cause.message : cause,
    );
    return json({ ok: true, recorded: false });
  }
};
