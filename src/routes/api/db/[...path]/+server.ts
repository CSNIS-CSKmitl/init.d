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

const OAUTH2_REDIRECT_HTML = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>การเข้าสู่ระบบ — CS KMITL</title>
<style>
  :root { color-scheme: light dark; font-family: "IBM Plex Sans Thai", system-ui, -apple-system, sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f8fafc; color: #0f172a; padding: 24px; }
  .card { max-width: 360px; width: 100%; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; text-align: center; }
  h1 { margin: 0 0 8px; font-size: 18px; font-weight: 600; }
  p { margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.5; }
  button { padding: 8px 16px; border: 1px solid #cbd5e1; border-radius: 6px; background: #0f172a; color: #ffffff; font: inherit; font-size: 14px; cursor: pointer; }
  @media (prefers-color-scheme: dark) {
    body { background: #09090b; color: #f4f4f5; }
    .card { background: #18181b; border-color: #27272a; }
    p { color: #a1a1aa; }
    button { background: #f4f4f5; color: #09090b; border-color: #3f3f46; }
  }
</style>
</head>
<body>
<div class="card">
  <h1 id="title">กำลังดำเนินการ…</h1>
  <p id="message">กรุณารอสักครู่</p>
  <button type="button" onclick="window.close()">ปิดหน้าต่าง</button>
</div>
<script>
  const hash = window.location.hash || '';
  const title = document.getElementById('title');
  const message = document.getElementById('message');
  if (hash.includes('oauth2-redirect-failure')) {
    title.textContent = 'เข้าสู่ระบบไม่สำเร็จ';
    message.textContent = 'กรุณาปิดหน้าต่างนี้แล้วลองใหม่อีกครั้ง';
  } else if (hash.includes('oauth2-redirect-success')) {
    title.textContent = 'เข้าสู่ระบบสำเร็จ';
    message.textContent = 'คุณสามารถปิดหน้าต่างนี้ได้ หากหน้าต่างไม่ปิดอัตโนมัติ';
    try { window.close(); } catch {}
  } else {
    title.textContent = 'เสร็จสิ้น';
    message.textContent = 'หน้าต่างนี้ใช้สำหรับยืนยันตัวตน คุณสามารถปิดหน้าต่างนี้ได้';
  }
</script>
</body>
</html>`;

export const fallback: RequestHandler = async (event) => {
  const { request, fetch } = event;
  const url = new URL(request.url);
  const subPath = normalizeSubPath(url.pathname);
  if (request.method === "GET" && (subPath === "/_" || subPath === "/_/")) {
    return new Response(OAUTH2_REDIRECT_HTML, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }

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
