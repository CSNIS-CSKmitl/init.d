import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { proxmox } from "#lib/proxmox";
import { canAccessInstance } from "#lib/server/instance-owners";
import {
  resolveProxmoxGuest,
  ProxmoxGuestNotFoundError,
} from "#lib/server/proxmox-guest";
import { rememberPowerTask } from "#lib/server/power-tasks";
import { writeAuditLog, type AuditAction } from "#lib/server/audit-log";
import { getInstanceWithInfra } from "#lib/server/instance-infra";
import { jsonErrorResponse } from "#lib/server/error";

const actions = [
  "start",
  "shutdown",
  "reboot",
  "stop",
  "reset",
  "suspend",
  "resume",
  "hibernate",
] as const;
type PowerAction = (typeof actions)[number];

export const GET: RequestHandler = async (event) => {
  const { url, locals } = event;
  if (!locals.user) {
    return jsonErrorResponse(event, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Unauthorized. Please sign in.",
    });
  }

  const instanceId = url.searchParams.get("instanceId");
  if (!instanceId) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "MISSING_INSTANCE_ID",
      message: "Missing instanceId parameter.",
    });
  }

  try {
    const record = await getInstanceWithInfra(locals.pb, instanceId);
    if (
      !canAccessInstance(record, locals.user.id, locals.user.role === "admin")
    ) {
      return jsonErrorResponse(event, {
        status: 403,
        code: "FORBIDDEN",
        message: "Forbidden.",
      });
    }
    if (record.status !== "completed") {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_NOT_READY",
        message: "Instance is not ready yet.",
      });
    }

    const guest = await resolveProxmoxGuest(record);
    const target = (proxmox.nodes.$(guest.node) as any)[guest.type].$(
      record.vmid,
    );
    const statusRes = (await target.status.current.$get()) as any;
    return json({
      status: statusRes.status,
      qmpstatus: statusRes.qmpstatus ?? null,
      node: guest.node,
    });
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
        message: "Instance not found.",
      });
    }
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_BAD_GATEWAY",
      message: "Proxmox communication failed.",
      error: e,
      logContext: "Failed to get instance power status",
    });
  }
};

export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  if (!locals.user) {
    return jsonErrorResponse(event, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Unauthorized. Please sign in.",
    });
  }

  let body: { instanceId?: string; action?: string };
  try {
    body = await request.json();
  } catch (cause) {
    console.warn("[instance-power] Invalid JSON body:", cause instanceof Error ? cause.message : cause);
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_JSON",
      message: "Invalid JSON request body.",
    });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_JSON",
      message: "Invalid JSON body.",
    });
  }
  const { instanceId, action } = body;
  if (!instanceId || !action) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "MISSING_PARAMS",
      message: "Missing instanceId or action parameter.",
    });
  }
  if (!actions.includes(action as PowerAction)) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_ACTION",
      message: "Invalid power action.",
    });
  }

  try {
    const record = await getInstanceWithInfra(locals.pb, instanceId);
    if (
      !canAccessInstance(record, locals.user.id, locals.user.role === "admin")
    ) {
      return jsonErrorResponse(event, {
        status: 403,
        code: "FORBIDDEN",
        message: "Forbidden.",
      });
    }
    if (record.status !== "completed") {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_NOT_READY",
        message: "Instance is not ready yet.",
      });
    }

    const guest = await resolveProxmoxGuest(record);
    const target = (proxmox.nodes.$(guest.node) as any)[guest.type].$(
      record.vmid,
    );
    if (action === "reset" && guest.type !== "qemu") {
      return jsonErrorResponse(event, {
        status: 400,
        code: "UNSUPPORTED_GUEST_ACTION",
        message: "Reset is only available for VMs.",
      });
    }
    if (
      (action === "suspend" || action === "resume" || action === "hibernate") &&
      guest.type !== "qemu"
    ) {
      return jsonErrorResponse(event, {
        status: 400,
        code: "UNSUPPORTED_GUEST_ACTION",
        message: "Pause, resume and hibernate are only available for VMs.",
      });
    }
    const current = (await target.status.current.$get()) as {
      status: string;
      qmpstatus?: string;
    };
    const running = current.status === "running";
    const paused = guest.type === "qemu" && current.qmpstatus === "paused";
    if (action === "start" && current.status !== "stopped") {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_ALREADY_RUNNING",
        message: "Instance is already running.",
      });
    }
    if (action === "resume" && !paused) {
      return jsonErrorResponse(event, {
        status: 409,
        code: "VM_NOT_PAUSED",
        message: "VM is not paused.",
      });
    }
    if (action !== "start" && action !== "resume" && (!running || paused)) {
      return jsonErrorResponse(event, {
        status: 409,
        code: "INSTANCE_STATE_CONFLICT",
        message: paused ? "Resume the VM first." : "Instance is not running.",
      });
    }

    const upid =
      action === "hibernate"
        ? ((await target.status.suspend.$post({ todisk: true })) as string)
        : ((await target.status[action].$post()) as string);
    rememberPowerTask(upid, instanceId, locals.user.id, guest.node);
    await writeAuditLog(event, {
      userId: locals.user.id,
      instanceId,
      action: `power_${action}` as AuditAction,
      metadata: { node: guest.node, vmid: record.vmid, upid },
    });

    return json({ success: true, upid, node: guest.node });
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
        message: "Instance not found.",
      });
    }
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_ACTION_FAILED",
      message: "Proxmox action failed.",
      error: e,
      logContext: "Failed to trigger power action",
    });
  }
};
