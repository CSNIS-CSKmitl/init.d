import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { getProxmoxClusterNodes, getProxmoxNodeStorage } from "#lib/proxmox";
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

  const nodeParam = url.searchParams.get("node");
  const typeParam = url.searchParams.get("type");
  const actionParam = url.searchParams.get("action");

  try {
    // If explicitly asking for nodes or node param is omitted, return cluster nodes
    if (actionParam === "nodes" || !nodeParam) {
      const nodes = await getProxmoxClusterNodes();
      return json({ nodes });
    }

    if (!/^[a-zA-Z0-9-]+$/.test(nodeParam)) {
      return jsonErrorResponse(event, {
        status: 400,
        code: "INVALID_NODE",
        message: "Invalid node parameter.",
      });
    }

    // Otherwise fetch storage info for the specified node
    const result = await getProxmoxNodeStorage(nodeParam);

    // If a specific storage type is requested, filter the storages
    if (typeParam) {
      const filtered = result.storages.filter(
        (s) => s.type.toLowerCase() === typeParam.trim().toLowerCase(),
      );
      return json({
        ...result,
        selectedType: typeParam.trim(),
        storages: filtered,
      });
    }

    return json(result);
  } catch (e: unknown) {
    return jsonErrorResponse(event, {
      status: 502,
      code: "PROXMOX_STORAGE_ERROR",
      message: "Failed to fetch Proxmox storage information.",
      error: e,
      logContext: "Proxmox storage API error",
    });
  }
};
