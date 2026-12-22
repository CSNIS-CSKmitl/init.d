import { env } from "node:process";
import { jsonErrorResponse } from "#lib/server/error";
import type { RequestHandler } from "./$types";

export const trailingSlash = "ignore";

function normalizeSubPath(pathname: string): string | null {
  let decoded = pathname.replace(/^\/api\/db/, "") || "/";
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const segments = decoded.split("/");
  const normalized: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === ".") continue;
    if (seg === "..") return null;
    normalized.push(seg);
  }
  return "/" + normalized.join("/");
}

const ALLOWED_PROXY_PATHS = new Set([
  "/api/realtime",
  "/api/oauth2-redirect",
  "/api/collections/users/auth-methods",
  "/api/collections/users/auth-with-oauth2",
  "/api/collections/users/auth-refresh",
]);

export const fallback: RequestHandler = async (event) => {
  const { request, fetch } = event;
  const pbUrl = env.POCKETBASE_URL;
  if (!pbUrl) {
    return jsonErrorResponse(event, {
      status: 500,
      code: "POCKETBASE_NOT_CONFIGURED",
      message: "POCKETBASE_URL is not set in environment variables.",
      error: new Error("Missing POCKETBASE_URL"),
      logContext: "PocketBase proxy misconfigured",
    });
  }

  const url = new URL(request.url);
  const subPath = normalizeSubPath(url.pathname);
  if (!subPath || !ALLOWED_PROXY_PATHS.has(subPath)) {
    return new Response(null, { status: 404 });
  }

  const targetUrl = `${pbUrl.replace(/\/+$/, "")}${subPath}${url.search}`;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (
      ![
        "host",
        "cookie",
        "accept-encoding",
        "content-length",
        "connection",
        "transfer-encoding",
      ].includes(key.toLowerCase())
    ) {
      headers.set(key, value);
    }
  }

  try {
    const body =
      request.method !== "GET" && request.method !== "HEAD" && request.body
        ? request.body
        : undefined;

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      // @ts-ignore
      duplex: body ? "half" : undefined,
    });

    const responseHeaders = new Headers(upstream.headers);
    for (const key of [
      "content-encoding",
      "content-length",
      "connection",
      "transfer-encoding",
      "set-cookie",
    ]) {
      responseHeaders.delete(key);
    }

    const location = responseHeaders.get("location");
    if (location) {
      const cleanPb = pbUrl.replace(/\/+$/, "");
      if (location.startsWith(cleanPb)) {
        responseHeaders.set("location", location.replace(cleanPb, "/api/db"));
      } else if (location.startsWith("/") && !location.startsWith("/api/db")) {
        responseHeaders.set("location", `/api/db${location}`);
      }
    }

    const isHtml =
      responseHeaders.get("content-type")?.includes("text/html") ?? false;
    const responseBody = isHtml ? await upstream.arrayBuffer() : upstream.body;
    return new Response(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    return jsonErrorResponse(event, {
      status: 502,
      code: "POCKETBASE_BAD_GATEWAY",
      message: "Could not reach PocketBase upstream service.",
      error: err,
      logContext: "PocketBase proxy request failed",
    });
  }
};
