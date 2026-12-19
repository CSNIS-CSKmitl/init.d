import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { proxmox } from "#lib/proxmox";
import { findPowerTask } from "#lib/server/power-tasks";
import { canAccessInstance } from "#lib/server/instance-owners";
import { getInstanceWithInfra } from "#lib/server/instance-infra";
import { jsonErrorResponse } from "#lib/server/error";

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
  const upid = url.searchParams.get("upid");
  if (!instanceId || !upid) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "MISSING_PARAMS",
      message: "Missing instanceId or upid parameter.",
    });
  }
  const task = findPowerTask(upid, instanceId, locals.user.id);
  if (!task) {
    return jsonErrorResponse(event, {
      status: 404,
      code: "POWER_TASK_NOT_FOUND",
      message: "Power task is no longer available. Refresh the instance status.",
    });
  }
  const record = await getInstanceWithInfra(locals.pb, instanceId).catch(
    (err) => {
      console.warn(
        "[instance-power/task] Failed to load instance:",
        err instanceof Error ? err.message : err,
      );
      return null;
    },
  );
  if (
    !record ||
    !canAccessInstance(record, locals.user.id, locals.user.role === "admin")
  ) {
    return jsonErrorResponse(event, {
      status: 403,
      code: "FORBIDDEN",
      message: "Forbidden.",
    });
  }

  try {
    const statusObj = (await proxmox.nodes
      .$(task.node)
      .tasks.$(upid)
      .status.$get()) as any;
    return json({
      status: statusObj.status, // 'running' or 'stopped'
      exitstatus: statusObj.exitstatus, // 'OK' or error message
    });
  } catch (e: unknown) {
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_TASK_ERROR",
      message: "Proxmox task check failed.",
      error: e,
      logContext: "Failed to get power task status",
    });
  }
};
