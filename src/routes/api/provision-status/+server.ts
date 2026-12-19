import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { provisioningProgress, getTimedOutTaskProgress } from "#lib/proxmox";
import { adminPb } from "#lib/server/instance-owners";
import { jsonErrorResponse } from "#lib/server/error";
import type { LeaseInstance } from "#lib/types";

export const GET: RequestHandler = async (event) => {
  const { locals } = event;
  if (!locals.user || locals.user.role !== "admin") {
    return jsonErrorResponse(event, {
      status: 403,
      code: "FORBIDDEN",
      message: "Access denied.",
    });
  }

  try {
    const progressObj = Object.fromEntries(provisioningProgress.entries());
    const pb = await adminPb();
    const records = await pb.collection("instances").getFullList<LeaseInstance>({
      filter:
        'status = "failed" && provision_error ~ "Timed out waiting for task UPID:"',
      fields: "id,status,type,vmid,provision_error",
    });
    for (const record of records) {
      const progress = await getTimedOutTaskProgress(record);
      if (progress) progressObj[record.id] = progress;
    }
    return json(progressObj);
  } catch (err) {
    return jsonErrorResponse(event, {
      status: 500,
      code: "PROVISION_STATUS_ERROR",
      message: "Failed to load provisioning status.",
      error: err,
      logContext: "Failed to load provisioning status",
    });
  }
};
