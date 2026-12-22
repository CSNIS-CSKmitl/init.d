import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import {
  getProxmoxGuestNetwork,
  getProxmoxNodeBridges,
} from "#lib/proxmox";
import { jsonErrorResponse } from "#lib/server/error";

export const GET: RequestHandler = async (event) => {
  const { url, locals } = event;
  if (!locals.user || locals.user.role !== "admin") {
    return jsonErrorResponse(event, {
      status: 403,
      code: "FORBIDDEN",
      message: "Admin access required.",
    });
  }

  const nodeParam = url.searchParams.get("node")?.trim();
  const vmidParam = url.searchParams.get("vmid")?.trim();
  const typeParam = url.searchParams.get("type")?.trim();

  if (!nodeParam || !/^[a-zA-Z0-9-]+$/.test(nodeParam)) {
    return jsonErrorResponse(event, {
      status: 400,
      code: "INVALID_NODE",
      message: "Missing or invalid node parameter.",
    });
  }

  try {
    const bridges = await getProxmoxNodeBridges(nodeParam);
    let current: { net0: string; bridge: string; vlanTag: string } | null = null;

    if (vmidParam && (typeParam === "vm" || typeParam === "ct" || typeParam === "container")) {
      const vmid = Number(vmidParam);
      if (Number.isInteger(vmid) && vmid > 0) {
        current = await getProxmoxGuestNetwork(nodeParam, vmid, typeParam).catch(
          (err) => {
            console.warn(
              "[proxmox-network] Failed to read guest network:",
              err instanceof Error ? err.message : err,
            );
            return null;
          },
        );
      }
    }

    return json({ node: nodeParam, bridges, current });
  } catch (e: unknown) {
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_NETWORK_ERROR",
      message: "Failed to fetch Proxmox network information.",
      error: e,
      logContext: "Proxmox network API error",
    });
  }
};
