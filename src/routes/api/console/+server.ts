import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { env } from "$env/dynamic/private";
import { getProxmoxTermTicket, getProxmoxVncTicket } from "$lib/proxmox";
import type { LeaseInstance } from "$lib/types";
import { canAccessInstance } from "$lib/server/instance-owners";
import {
  resolveProxmoxGuest,
  ProxmoxGuestNotFoundError,
} from "$lib/server/proxmox-guest";
import { createConsoleGrant } from "$lib/server/console-grant.mjs";
import { writeAuditLog } from "$lib/server/audit-log";
import { getInstanceWithInfra } from "$lib/server/instance-infra";
import { jsonErrorResponse } from "$lib/server/error";

export const POST: RequestHandler = async (event) => {
  const { request, locals, cookies, url } = event;
  // 1. Verify user is logged in
  if (!locals.user) {
    return jsonErrorResponse(event, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Unauthorized. Please sign in.",
    });
  }

  // 2. Receive the instanceId from the Client request
  let instanceId: string;
  try {
    const payload = await request.json();
    instanceId = String(payload?.instanceId || "").trim();
  } catch (cause) {
    console.warn("[console] Invalid JSON body:", cause instanceof Error ? cause.message : cause);
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_JSON",
      message: "Invalid JSON request body.",
    });
  }

  if (!instanceId) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "MISSING_INSTANCE_ID",
      message: "Missing instanceId parameter.",
    });
  }

  try {
    // 3. Query the PocketBase instances collection to verify ownership
    const record = await getInstanceWithInfra(locals.pb, instanceId);
    if (!record) {
      return jsonErrorResponse(event, {
        status: 404,
        code: "INSTANCE_NOT_FOUND",
        message: "Instance not found.",
      });
    }

    // Owner check: email (relation user ID) matches currently authenticated user's ID (admins bypass)
    if (
      !canAccessInstance(record, locals.user.id, locals.user.role === "admin")
    ) {
      return jsonErrorResponse(event, {
        status: 403,
        code: "FORBIDDEN",
        message: "Forbidden. You do not own this instance.",
      });
    }

    // 4. Extract vmid, node, and type
    const { vmid, hostname } = record;
    if (!vmid) {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_NOT_PROVISIONED",
        message: "Instance is not fully provisioned yet (missing VMID).",
      });
    }
    if (
      ["deleting", "deleted", "delete_failed"].includes(
        record.provision_state ?? "",
      ) ||
      (locals.user.role !== "admin" &&
        ["provisioning", "failed"].includes(record.provision_state ?? ""))
    ) {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_NOT_READY",
        message: "Instance is not ready for console access.",
      });
    }

    const guest = await resolveProxmoxGuest(record);
    const node = guest.node;
    const typePath = guest.type;

    // Read Proxmox credentials from environment
    const host = env.PROXMOX_HOST;
    const port = env.PROXMOX_PORT || "8006";
    const user = env.PROXMOX_USER;
    const token = env.PROXMOX_TOKEN;
    const secret = env.PROXMOX_TOKEN_SECRET;
    const password = env.PROXMOX_PASSWORD;
    const skipTls = env.PROXMOX_SKIP_TLS_VERIFY === "true";

    if (!host || !user) {
      return jsonErrorResponse(event, {
        status: 500,
        code: "PROXMOX_NOT_CONFIGURED",
        message:
          "Proxmox integration credentials are not configured on the server.",
        logContext: "Proxmox credentials missing for console endpoint",
        error: new Error("Missing PROXMOX_HOST or PROXMOX_USER"),
      });
    }

    // VMs expose a graphical display; CTs expose a PTY terminal.
    const ticketResponse = await (
      typePath === "qemu" ? getProxmoxVncTicket : getProxmoxTermTicket
    )({
      host,
      port,
      user,
      token,
      secret,
      password,
      node,
      typePath,
      vmid,
      skipTls,
    });

    // Proxmox uses /vncwebsocket for both RFB and PTY tickets.
    // Keep the Proxmox session in a same-origin, HTTP-only cookie for the WS proxy.
    if (!ticketResponse.pveAuthCookie) {
      return jsonErrorResponse(event, {
        status: 503,
        code: "PROXMOX_SESSION_UNAVAILABLE",
        message:
          "Console requires a Proxmox session. Configure PROXMOX_PASSWORD.",
      });
    }
    cookies.set("PVEAuthCookie", ticketResponse.pveAuthCookie, {
      path: "/proxmox-ws",
      secure: url.protocol === "https:",
      httpOnly: true,
      sameSite: "strict",
    });
    const wsPath = `/proxmox-ws/api2/json/nodes/${encodeURIComponent(node)}/${typePath}/${encodeURIComponent(vmid)}/vncwebsocket?port=${ticketResponse.port}&vncticket=${encodeURIComponent(ticketResponse.ticket)}`;
    const grant = createConsoleGrant(
      env.CONSOLE_GRANT_SECRET || env.PROXMOX_TOKEN_SECRET,
      {
        instanceId,
        userId: locals.user.id,
        path: wsPath,
      },
    );
    const wsUrl = `${wsPath}&grant=${encodeURIComponent(grant)}`;
    await writeAuditLog(event, {
      userId: locals.user.id,
      instanceId,
      action: "console",
      metadata: { vmid, node, type: typePath },
    });

    return json(
      {
        success: true,
        consoleType: typePath === "qemu" ? "vnc" : "terminal",
        wsUrl,
        ticket: ticketResponse.ticket,
        vncPassword:
          typePath === "qemu"
            ? ticketResponse.password || ticketResponse.ticket
            : undefined,
        port: ticketResponse.port,
        vmid,
        node,
        hostname,
        user: ticketResponse.user,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e: unknown) {
    if (e instanceof ProxmoxGuestNotFoundError) {
      return jsonErrorResponse(event, {
        status: 404,
        code: "PROXMOX_GUEST_NOT_FOUND",
        message: e.message,
      });
    }

    if ((e as { status?: number })?.status === 404) {
      return jsonErrorResponse(event, {
        status: 404,
        code: "INSTANCE_NOT_FOUND",
        message: "Instance not found in database.",
      });
    }

    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_CONSOLE_ERROR",
      message: "Failed to communicate with Proxmox hypervisor.",
      error: e,
      logContext: "Console ticket generation failed",
    });
  }
};
