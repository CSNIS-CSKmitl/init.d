import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import type { InstanceMetricPoint, InstanceMetrics } from "$lib/types";
import { proxmox } from "$lib/proxmox";
import { canAccessInstance } from "$lib/server/instance-owners";
import {
  resolveProxmoxGuest,
  ProxmoxGuestNotFoundError,
} from "$lib/server/proxmox-guest";
import { getInstanceWithInfra } from "$lib/server/instance-infra";
import { jsonErrorResponse, logError } from "$lib/server/error";

const timeframes = ["live", "hour", "day", "week", "month", "year"] as const;

function numberOrNull(value: unknown): number | null {
  const number = Number(value);
  return value === null || value === undefined || !Number.isFinite(number)
    ? null
    : number;
}

function percentage(value: unknown): number | null {
  const number = numberOrNull(value);
  return number === null ? null : Math.max(0, number * 100);
}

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
  const timeframe = url.searchParams.get("timeframe") || "hour";
  if (!instanceId) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "MISSING_INSTANCE_ID",
      message: "Missing instanceId parameter.",
    });
  }
  if (!timeframes.includes(timeframe as (typeof timeframes)[number])) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_TIMEFRAME",
      message: "Invalid timeframe parameter.",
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
    const current = (await target.status.current.$get()) as Record<
      string,
      unknown
    >;
    const sampledAt = Date.now() / 1000;
    let points: InstanceMetricPoint[] = [];
    let chartError: string | undefined;
    if (timeframe !== "live")
      try {
        const raw = (await target.rrddata.$get({
          timeframe,
          cf: "AVERAGE",
        })) as Record<string, unknown>[];
        points = (Array.isArray(raw) ? raw : [])
          .slice(-200)
          .flatMap((point) => {
            const time = numberOrNull(point.time);
            if (time === null) return [];
            return [
              {
                time,
                cpu: percentage(point.cpu),
                memory: numberOrNull(point.mem),
                netIn: numberOrNull(point.netin),
                netOut: numberOrNull(point.netout),
              },
            ];
          });
      } catch (e) {
        logError("Failed to get instance RRD data", e, {
          requestId: locals.requestId,
          path: url.pathname,
          instanceId,
        });
        chartError = "กราฟยังไม่พร้อมใช้งาน ลองรีเฟรชอีกครั้ง";
      }

    const result: InstanceMetrics = {
      sampledAt,
      status: String(current.status || guest.status || "unknown"),
      qmpstatus:
        typeof current.qmpstatus === "string" ? current.qmpstatus : null,
      node: guest.node,
      vmid: Number(record.vmid),
      current: {
        cpu: percentage(current.cpu),
        memory: numberOrNull(current.mem),
        maxMemory: numberOrNull(current.maxmem),
        disk: numberOrNull(current.disk),
        maxDisk: numberOrNull(current.maxdisk),
        cpus: numberOrNull(current.cpus),
        uptime: numberOrNull(current.uptime),
        netIn: numberOrNull(current.netin),
        netOut: numberOrNull(current.netout),
      },
      points,
      ...(chartError ? { chartError } : {}),
    };
    return json(result, { headers: { "Cache-Control": "no-store" } });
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
      logContext: "Failed to get instance metrics",
    });
  }
};
