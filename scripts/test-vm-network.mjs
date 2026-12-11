import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as taskHelpers from "../src/lib/server/proxmox-tasks.mjs";

function loadProxmox(api) {
  const source = readFileSync(
    new URL("../src/lib/proxmox.ts", import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const module = { exports: {} };
  const deps = {
    "proxmox-api": () => api,
    undici: {
      Agent: class {},
      fetch: () => assert.fail("No external network in tests"),
    },
    dotenv: { config() {} },
    "$static/constant": {
      CT_ID: new Map(),
      VM_ID: new Map([["ubuntu-24.04", 20002]]),
    },
    "./discord": {},
    "./server/instance-lifecycle": {},
    "./server/proxmox-tasks.mjs": taskHelpers,
    "./server/provisioning-recovery": {},
    "./server/instance-owners": {},
  };
  new Function("require", "module", "exports", "setTimeout", outputText)(
    (name) => {
      if (!(name in deps)) throw new Error(`Unexpected dependency ${name}`);
      return deps[name];
    },
    module,
    module.exports,
    (fn) => {
      fn();
      return { unref() {} };
    },
  );
  return module.exports;
}

test("resolveVmNet0 updates bridge and VLAN tag on net0 while preserving cloned MAC", () => {
  const { resolveVmNet0 } = loadProxmox({});
  assert.equal(
    resolveVmNet0(
      "virtio=BC:24:11:AA:BB:CC,bridge=vmbr0,firewall=1",
      "bridge=vmbr1,tag=15",
    ),
    "virtio=BC:24:11:AA:BB:CC,bridge=vmbr1,firewall=1,tag=15",
  );
  assert.equal(
    resolveVmNet0(
      "virtio=BC:24:11:AA:BB:CC,bridge=vmbr1,tag=15",
      "bridge=vmbr0",
    ),
    "virtio=BC:24:11:AA:BB:CC,bridge=vmbr0",
  );
  assert.equal(
    resolveVmNet0("", "bridge=vmbr1,tag=15"),
    "virtio,bridge=vmbr1,tag=15",
  );
  assert.equal(
    resolveVmNet0("virtio=BC:24:11:AA:BB:CC,bridge=vmbr0", "vmbr2"),
    "virtio=BC:24:11:AA:BB:CC,bridge=vmbr2,tag=15",
  );
});

test("createVM configures net0 without cloud-init ipconfig0 when template uses netplan", async () => {
  const putConfigs = [];
  let cloudinitCalled = false;

  const vm = {
    clone: { $post: async () => "UPID:pve6:clone" },
    config: {
      $get: async () => ({
        name: "netplan-vm",
        net0: "virtio=BC:24:11:12:34:56,bridge=vmbr0",
        ipconfig0: "ip=dhcp",
      }),
      $put: async (body) => {
        putConfigs.push(body);
        return null;
      },
    },
    cloudinit: {
      $put: async () => {
        cloudinitCalled = true;
        return null;
      },
    },
    migrate: { $post: async () => "UPID:pve6:migrate" },
    resize: { $put: async () => "UPID:pve6:resize" },
    status: {
      start: { $post: async () => "UPID:pve6:start" },
      stop: { $post: async () => "UPID:pve6:stop" },
      shutdown: { $post: async () => "UPID:pve6:shutdown" },
    },
    agent: {
      "network-get-interfaces": {
        $get: async () => ({
          result: [
            {
              name: "ens18",
              "ip-addresses": [
                { "ip-address-type": "ipv4", "ip-address": "10.0.15.42" },
              ],
            },
          ],
        }),
      },
    },
  };

  const api = {
    nodes: {
      $: () => ({
        qemu: { $: () => vm },
        tasks: {
          $: () => ({
            status: {
              $get: async () => ({ status: "stopped", exitstatus: "OK" }),
            },
          }),
        },
      }),
    },
  };

  const { createVM } = loadProxmox(api);
  const res = await createVM(
    {
      os_template: "ubuntu-24.04",
      hostname: "netplan-vm",
      cores: 2,
      memory: 4,
      specs: { disk: 20 },
    },
    "bridge=vmbr1,tag=15",
    "local-lvm",
    "pve6",
    501,
  );

  assert.equal(res.ipAddress, "10.0.15.42");
  assert.equal(cloudinitCalled, false);
  assert.equal(putConfigs.length, 1);
  assert.equal(
    putConfigs[0].net0,
    "virtio=BC:24:11:12:34:56,bridge=vmbr1,tag=15",
  );
  assert.equal("ipconfig0" in putConfigs[0], false);
  assert.equal("ciuser" in putConfigs[0], false);
  assert.equal("cipassword" in putConfigs[0], false);
  assert.equal(putConfigs[0].delete, "ipconfig0");
});
