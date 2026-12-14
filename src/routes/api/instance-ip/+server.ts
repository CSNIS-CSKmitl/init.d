import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { adminPb, canAccessInstance } from "$lib/server/instance-owners";
import {
  resolveProxmoxGuest,
  ProxmoxGuestNotFoundError,
} from "$lib/server/proxmox-guest";
import { readProxmoxIp } from "$lib/server/proxmox-ip";
import { writeAuditLog } from "$lib/server/audit-log";
import {
  getInstanceWithInfra,
  updateInstanceInfra,
} from "$lib/server/instance-infra";
import { jsonErrorResponse } from "$lib/server/error";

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
    let observed: string | null = null;
    let available = true;
    try {
      observed = await readProxmoxIp(record, guest);
    } catch (guestError) {
      available = false;
      console.warn(
        `Unable to read IP for ${guest.type} ${record.vmid}:`,
        guestError instanceof Error ? guestError.message : guestError,
      );
    }
    const previous = record.IP?.trim() || null;
    const changed = !!observed && observed !== previous;
    if (changed) {
      const pb = await adminPb();
      await updateInstanceInfra(pb, record.id, { ip: observed });
    }
    await writeAuditLog(event, {
      userId: locals.user.id,
      instanceId: record.id,
      action: "instance_view",
      metadata: {
        available,
        ip_changed: changed,
        instance_name: record.hostname,
        instance_type: record.type,
        vmid: record.vmid ?? null,
        node: record.node ?? null,
      },
    });
    return json(
      {
        ip: observed ?? previous,
        observed,
        changed,
        available,
        source: guest.type === "qemu" ? "qemu-guest-agent" : "lxc-interfaces",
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
        message: "Instance not found.",
      });
    }
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_BAD_GATEWAY",
      message: "Proxmox communication failed.",
      error: e,
      logContext: "Failed to get instance IP",
    });
  }
};
