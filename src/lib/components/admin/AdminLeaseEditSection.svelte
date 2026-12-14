<script lang="ts">
	import type { LeaseInstance, InstanceType } from "$lib/types";
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import { toast } from "$lib/toast";
	import { extractErrorMessage } from "$lib/error";
	import { cn } from "$lib/utils";
	import * as Field from "$lib/components/ui/field";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Separator } from "$lib/components/ui/separator";
	import { TypeableDropdown } from "$lib/components/ui/combobox";
	import { Settings2, Network, RotateCcw, Trash2, Loader2 } from "@lucide/svelte";
	import { NETWORK_PRESETS, enhanceWithToast } from "./lease-detail-helpers";

	let {
		item,
		busy,
		bridgeOptions,
		loadingNetwork,
		editBridge = $bindable("vmbr1"),
		editVlanTag = $bindable(""),
		editNet0Current,
		networkError = $bindable<string | null>(null),
		networkSuccess = $bindable<string | null>(null),
		onRefreshNetwork,
	}: {
		item: LeaseInstance;
		busy: boolean;
		bridgeOptions: Array<{ value: string; label: string; badge: string }>;
		loadingNetwork: boolean;
		editBridge: string;
		editVlanTag: string;
		editNet0Current: string;
		networkError: string | null;
		networkSuccess: string | null;
		onRefreshNetwork: (node: string, vmid: number, type: InstanceType) => void;
	} = $props();

	let editCpu = $state(untrack(() => String(item.specs.cpu)));
	let editRam = $state(untrack(() => String(item.specs.ram)));
	let editDisk = $state(untrack(() => String(item.specs.disk)));
	let editPorts = $state(untrack(() => item.ports ?? ""));
	let editVmid = $state(untrack(() => (item.vmid ? String(item.vmid) : "")));
	let editNode = $state(untrack(() => (item.node ? String(item.node) : "")));
	let editIp = $state(untrack(() => item.IP ?? ""));
	let deleteConfirmation = $state("");
	let deleting = $state(false);
	let updatingNetwork = $state(false);

	let prevItemId = $state(untrack(() => item.id));
	$effect(() => {
		if (item.id !== prevItemId) {
			prevItemId = item.id;
			editCpu = String(item.specs.cpu);
			editRam = String(item.specs.ram);
			editDisk = String(item.specs.disk);
			editPorts = item.ports ?? "";
			deleteConfirmation = "";
		}
		editVmid = item.vmid ? String(item.vmid) : "";
		editNode = item.node ? String(item.node) : "";
		editIp = item.IP ?? "";
	});
</script>

<details open class="group rounded-lg border border-border bg-card">
	<summary class="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
		<span class="flex items-center gap-2"><Settings2 class="h-4 w-4 text-muted-foreground" /> แก้ไขข้อมูลและการเชื่อมต่อ</span>
	</summary>
	<div class="border-t border-border px-4 py-4">
		<section class="flex flex-col gap-2">
			<h3 class="flex items-center gap-1.5 font-mono text-xs font-bold text-foreground uppercase">
				<Settings2 class="h-3.5 w-3.5" /> Edit lease fields
			</h3>
			<form
				method="POST"
				action="?/update"
				use:enhance={enhanceWithToast("บันทึกข้อมูลคำขอเรียบร้อยแล้ว", "ไม่สามารถบันทึกข้อมูลได้")}
				class="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4"
			>
				<input type="hidden" name="id" value={item.id} />
				<Field.FieldGroup class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<Field.Field>
						<Field.FieldLabel for={`edit-cpu-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">CPU Cores</Field.FieldLabel>
						<Input id={`edit-cpu-${item.id}`} name="cpu" type="number" step="1" bind:value={editCpu} required class="font-mono text-xs" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`edit-ram-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">RAM (GB)</Field.FieldLabel>
						<Input id={`edit-ram-${item.id}`} name="ram" type="number" step="1" bind:value={editRam} required class="font-mono text-xs" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`edit-disk-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">Disk (GB)</Field.FieldLabel>
						<Input id={`edit-disk-${item.id}`} name="disk" type="number" step="1" bind:value={editDisk} required class="font-mono text-xs" />
					</Field.Field>
					<Field.Field class="sm:col-span-3">
						<Field.FieldLabel for={`edit-ports-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">Custom Firewall Ports</Field.FieldLabel>
						<Input id={`edit-ports-${item.id}`} name="ports" bind:value={editPorts} class="font-mono text-xs" placeholder="e.g. 80, 443, 3000, 8080 (comma separated)" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`edit-vmid-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">Proxmox VMID</Field.FieldLabel>
						<Input id={`edit-vmid-${item.id}`} name="vmid" type="number" bind:value={editVmid} class="font-mono text-xs" placeholder="e.g. 101" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`edit-node-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">Proxmox Node</Field.FieldLabel>
						<Input id={`edit-node-${item.id}`} name="node" type="number" bind:value={editNode} class="font-mono text-xs" placeholder="e.g. 3" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`edit-ip-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">IP Address</Field.FieldLabel>
						<Input id={`edit-ip-${item.id}`} name="IP" bind:value={editIp} class="font-mono text-xs" placeholder="192.168.15.100" disabled={busy} />
					</Field.Field>
				</Field.FieldGroup>
				<div class="flex justify-end">
					<Button type="submit" size="sm" class="w-fit font-mono" disabled={busy}>Save Fields</Button>
				</div>
			</form>
		</section>

		{#if item.vmid && item.node}
			<Separator class="my-4" />
			<section class="flex flex-col gap-2">
				<div class="flex items-center justify-between gap-2">
					<h3 class="flex items-center gap-1.5 font-mono text-xs font-bold text-foreground uppercase">
						<Network class="h-3.5 w-3.5" /> Proxmox Network (net0)
					</h3>
					{#if loadingNetwork}
						<span class="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
							<Loader2 class="h-3 w-3 animate-spin" /> กำลังดึงค่าจาก Proxmox...
						</span>
					{/if}
				</div>
				<p class="text-xs text-muted-foreground">
					เปลี่ยน Bridge (vmbr) และ VLAN Tag ของเครื่องนี้แล้วส่งไปอัปเดตที่ Proxmox ทันที (คง MAC เดิมไว้)
				</p>
				<form
					method="POST"
					action="?/updateNetwork"
					use:enhance={() => {
						updatingNetwork = true;
						networkSuccess = null;
						networkError = null;
						return async ({ update }) => {
							try {
								await update();
							} finally {
								updatingNetwork = false;
							}
						};
					}}
					class="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4"
				>
					<input type="hidden" name="id" value={item.id} />
					<Field.FieldGroup class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Field.Field>
							<Field.FieldLabel for={`edit-bridge-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">
								Bridge (vmbr)
							</Field.FieldLabel>
							<TypeableDropdown
								id={`edit-bridge-${item.id}`}
								name="bridge"
								bind:value={editBridge}
								options={bridgeOptions}
								loading={loadingNetwork}
								disabled={busy || updatingNetwork}
								placeholder="vmbr1"
								required
							/>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for={`edit-vlantag-${item.id}`} class="font-mono text-[10px] tracking-wider text-foreground/70 uppercase">
								VLAN Tag (1–4094)
							</Field.FieldLabel>
							<Input
								id={`edit-vlantag-${item.id}`}
								name="vlanTag"
								type="number"
								min="1"
								max="4094"
								bind:value={editVlanTag}
								disabled={busy || updatingNetwork}
								class="font-mono text-xs"
								placeholder="ว่าง = ไม่ใส่ tag"
							/>
						</Field.Field>
					</Field.FieldGroup>

					<div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
						<span class="text-muted-foreground">Presets:</span>
						{#each NETWORK_PRESETS as preset}
							{@const active =
								editBridge.trim().toLowerCase() === preset.bridge &&
								String(editVlanTag).trim() === preset.vlanTag}
							<button
								type="button"
								disabled={busy || updatingNetwork}
								onclick={() => {
									editBridge = preset.bridge;
									editVlanTag = preset.vlanTag;
								}}
								class={cn(
									"cursor-pointer rounded-md border px-2 py-0.5 text-left transition-colors disabled:pointer-events-none disabled:opacity-50",
									active
										? "border-primary bg-primary/15 font-medium text-foreground"
										: "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
								)}
							>
								<span class="text-foreground">{preset.bridge}</span> · VLAN {preset.vlanTag} — {preset.label}
							</button>
						{/each}
					</div>

					{#if editNet0Current}
						<div class="rounded bg-muted px-2.5 py-1.5 font-mono text-[11px] break-all text-muted-foreground">
							Current net0: <span class="text-foreground">{editNet0Current}</span>
						</div>
					{/if}

					{#if networkError}
						<p class="font-mono text-[11px] text-destructive">{networkError}</p>
					{:else if networkSuccess}
						<p class="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{networkSuccess}</p>
					{/if}

					<div class="flex justify-end gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							class="font-mono"
							disabled={loadingNetwork || updatingNetwork}
							onclick={() => onRefreshNetwork(String(item.node), Number(item.vmid), item.type)}
						>
							<RotateCcw data-icon="inline-start" /> Refresh
						</Button>
						<Button type="submit" size="sm" class="w-fit font-mono" disabled={busy || updatingNetwork}>
							{updatingNetwork ? "Applying…" : "Apply to Proxmox"}
						</Button>
					</div>
				</form>
			</section>
		{/if}

		<Separator class="my-4" />
		<section class="flex flex-col gap-2">
			<h3 class="flex items-center gap-1.5 font-mono text-xs font-bold text-destructive uppercase"><Trash2 class="h-3.5 w-3.5" /> Delete VM / CT</h3>
			<p class="text-xs text-muted-foreground">ลบ VM/CT และดิสก์บน Proxmox แล้วเก็บรายการนี้เป็นประวัติ พร้อมวันที่ลบ หากเครื่องกำลังทำงาน ระบบจะหยุดเครื่องก่อนลบ</p>
			<form
				method="POST"
				action="?/delete"
				use:enhance={() => {
					deleting = true;
					return async ({ result, update }) => {
						try {
							if (result.type === "success") {
								toast.success("ลบ VM/CT และเก็บประวัติเรียบร้อยแล้ว");
							} else if (result.type === "failure") {
								toast.error(extractErrorMessage(result.data, "ไม่สามารถลบเครื่องได้"));
							} else if (result.type === "error") {
								toast.error("ไม่สามารถลบเครื่องได้");
							}
							await update();
						} finally {
							deleting = false;
						}
					};
				}}
				class="flex flex-col gap-3 rounded-lg border border-destructive/20 p-4"
			>
				<input type="hidden" name="id" value={item.id} />
				<Field.Field>
					<Field.FieldLabel for={`delete-confirm-${item.id}`} class="text-xs">พิมพ์ {item.hostname} เพื่อยืนยัน</Field.FieldLabel>
					<Input id={`delete-confirm-${item.id}`} name="confirm_hostname" bind:value={deleteConfirmation} autocomplete="off" required disabled={busy || deleting} class="font-mono text-xs" />
				</Field.Field>
				<Button type="submit" variant="destructive" size="sm" class="w-fit font-mono" disabled={busy || deleting || deleteConfirmation.trim() !== item.hostname}>
					<Trash2 data-icon="inline-start" /> {deleting ? "Deleting…" : "Delete VM / CT"}
				</Button>
			</form>
		</section>
	</div>
</details>
