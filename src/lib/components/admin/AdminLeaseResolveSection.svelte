<script lang="ts">
	import type { LeaseInstance } from "$lib/types";
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import { extractErrorMessage } from "$lib/error";
	import { cn } from "$lib/utils";
	import * as Field from "$lib/components/ui/field";
	import * as ToggleGroup from "$lib/components/ui/toggle-group";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { TypeableDropdown } from "$lib/components/ui/combobox";
	import { Settings2, RotateCcw, Loader2 } from "@lucide/svelte";
	import { NETWORK_PRESETS, enhanceWithToast } from "./lease-detail-helpers";

	let {
		item,
		isFailed,
		progressError,
		bridgeOptions,
		loadingNetwork,
		onNodeNetworkNeeded,
	}: {
		item: LeaseInstance;
		isFailed: boolean;
		progressError?: string;
		bridgeOptions: Array<{ value: string; label: string; badge: string }>;
		loadingNetwork: boolean;
		onNodeNetworkNeeded: (cleanNode: string) => void;
	} = $props();

	let resolveMode = $state<"manual" | "auto">(untrack(() => (isFailed ? "auto" : "manual")));
	let resolveVmid = $state(untrack(() => (item.vmid ? String(item.vmid) : "")));
	let resolveNode = $state(untrack(() => (item.node ? String(item.node) : "")));
	let resolveStorageType = $state("");
	let resolveStorage = $state("");
	let resolveBridge = $state("vmbr1");
	let resolveVlanTag = $state("15");

	let loadingNodes = $state(false);
	let loadingStorage = $state(false);
	let storageError = $state<string | null>(null);
	let clusterNodes = $state<Array<{ node: string; nodeNumber: string; status: string }>>([]);
	let nodeStorageData = $state<{
		node: string;
		nodeNumber: string;
		types: string[];
		storages: Array<{ storage: string; type: string; availFormatted: string }>;
	} | null>(null);

	let lastFetchedNode = "";

	async function fetchClusterNodes() {
		if (loadingNodes) return;
		loadingNodes = true;
		try {
			const res = await fetch("/api/proxmox-storage?action=nodes");
			if (res.ok) {
				const data = await res.json();
				if (Array.isArray(data.nodes)) {
					clusterNodes = data.nodes;
				}
			}
		} catch (err) {
			console.error("Failed to load Proxmox cluster nodes", err);
		} finally {
			loadingNodes = false;
		}
	}

	async function fetchNodeStorage(nodeVal: string) {
		const clean = nodeVal.trim().replace(/^pve/i, "");
		if (!clean) {
			nodeStorageData = null;
			storageError = null;
			lastFetchedNode = "";
			return;
		}
		if (loadingStorage && lastFetchedNode === clean) return;
		loadingStorage = true;
		storageError = null;
		lastFetchedNode = clean;

		try {
			const res = await fetch(`/api/proxmox-storage?node=${clean}`);
			if (!res.ok) {
				const errData = await res.json().catch(() => ({}));
				storageError = extractErrorMessage(errData, `ไม่สามารถดึงข้อมูล storage สำหรับ Node ${clean} ได้`);
				return;
			}
			const data = await res.json();
			nodeStorageData = data;

			const types: string[] = data.types || [];
			// Only validate if resolveStorage is currently set; DO NOT auto-fill if empty
			if (resolveStorage) {
				const found = (data.storages || []).find(
					(s: { storage: string; type: string }) => s.storage.toLowerCase() === resolveStorage.trim().toLowerCase(),
				);
				if (found) {
					if (!resolveStorageType || !types.includes(resolveStorageType)) {
						resolveStorageType = found.type;
					}
				} else {
					resolveStorage = "";
				}
			}
			if (resolveStorageType && !types.includes(resolveStorageType)) {
				resolveStorageType = "";
			}
		} catch (err) {
			console.error(`Failed to fetch storage for node ${clean}`, err);
			storageError = `ไม่สามารถเชื่อมต่อเพื่อดึง storage สำหรับ Node ${clean} ได้`;
		} finally {
			loadingStorage = false;
		}
	}

	function handleNodeChange(nodeVal: string) {
		const clean = nodeVal.trim().replace(/^pve/i, "");
		const prevClean = resolveNode.trim().replace(/^pve/i, "");
		if (clean !== prevClean) {
			resolveStorageType = "";
			resolveStorage = "";
		}
		resolveNode = nodeVal;
		if (clean) {
			fetchNodeStorage(clean);
		} else {
			nodeStorageData = null;
			storageError = null;
			lastFetchedNode = "";
			resolveStorageType = "";
			resolveStorage = "";
		}
	}

	function handleStorageTypeChange(typeVal: string) {
		resolveStorageType = typeVal;
		if (nodeStorageData?.storages && resolveStorage) {
			const matching = nodeStorageData.storages.filter(
				(s) => !typeVal.trim() || s.type.toLowerCase() === typeVal.trim().toLowerCase(),
			);
			if (!matching.some((s) => s.storage.toLowerCase() === resolveStorage.trim().toLowerCase())) {
				resolveStorage = "";
			}
		}
	}

	function handleStorageChange(storageVal: string) {
		resolveStorage = storageVal;
		if (nodeStorageData?.storages && storageVal.trim()) {
			const found = nodeStorageData.storages.find(
				(s) => s.storage.toLowerCase() === storageVal.trim().toLowerCase(),
			);
			if (found && (!resolveStorageType || resolveStorageType !== found.type)) {
				resolveStorageType = found.type;
			}
		}
	}

	const nodeOptions = $derived(
		clusterNodes.length > 0
			? clusterNodes.map((n) => ({
					value: n.nodeNumber,
					label: `${n.nodeNumber} (${n.node})`,
					badge: n.status,
				}))
			: [1, 2, 3, 4, 5, 6, 7, 8].map((num) => ({
					value: String(num),
					label: `${num} (pve${num})`,
					badge: "online",
				})),
	);

	const storageTypeOptions = $derived(
		nodeStorageData?.types
			? nodeStorageData.types.map((t) => {
					const count =
						nodeStorageData?.storages.filter((s) => s.type.toLowerCase() === t.toLowerCase()).length ?? 0;
					return {
						value: t,
						label: t,
						badge: `${count} storage`,
					};
				})
			: [],
	);

	const storageNameOptions = $derived(
		nodeStorageData?.storages
			? nodeStorageData.storages
					.filter((s) => !resolveStorageType.trim() || s.type.toLowerCase() === resolveStorageType.trim().toLowerCase())
					.map((s) => ({
						value: s.storage,
						label: s.storage,
						badge: `${s.type} · ${s.availFormatted}`,
					}))
			: [],
	);

	$effect(() => {
		if (resolveMode === "auto") {
			if (clusterNodes.length === 0 && !loadingNodes) {
				fetchClusterNodes();
			}
			const clean = resolveNode.trim().replace(/^pve/i, "");
			if (clean && (!nodeStorageData || nodeStorageData.nodeNumber !== clean)) {
				fetchNodeStorage(clean);
			}
			if (clean) {
				onNodeNetworkNeeded(clean);
			}
		}
	});

	let prevItemId = $state(untrack(() => item.id));
	let prevItemNode = $state(untrack(() => (item.node ? String(item.node) : "")));
	$effect(() => {
		if (item.id !== prevItemId) {
			prevItemId = item.id;
			prevItemNode = item.node ? String(item.node) : "";
			resolveStorageType = "";
			resolveStorage = "";
			nodeStorageData = null;
			lastFetchedNode = "";
			storageError = null;
			resolveNode = prevItemNode;
		} else {
			const itemNodeStr = item.node ? String(item.node) : "";
			if (itemNodeStr !== prevItemNode) {
				prevItemNode = itemNodeStr;
				resolveNode = itemNodeStr;
				resolveStorageType = "";
				resolveStorage = "";
			}
		}
		resolveVmid = item.vmid ? String(item.vmid) : "";
	});
</script>

<section class="flex flex-col gap-2">
	<h3 class={cn("flex items-center gap-1.5 font-mono text-xs font-bold uppercase", isFailed ? "text-destructive" : "text-foreground")}>
		<Settings2 class="h-3.5 w-3.5" /> {isFailed ? "Retry provisioning" : "Resolve"}
	</h3>
	{#if isFailed && progressError}
		<p class="text-xs leading-relaxed text-destructive">{progressError}</p>
	{/if}

	<form
		method="POST"
		action="?/resolve"
		use:enhance={enhanceWithToast(
			() => (resolveMode === "auto" ? "เริ่มสร้าง VM/CT บน Proxmox แล้ว" : "อนุมัติคำขอเรียบร้อยแล้ว"),
			"ไม่สามารถดำเนินการคำขอได้",
		)}
		class="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4"
	>
		<input type="hidden" name="id" value={item.id} />
		<input type="hidden" name="mode" value={resolveMode} />

		<ToggleGroup.Root
			type="single"
			value={resolveMode}
			onValueChange={(v) => {
				if (v) resolveMode = v as "manual" | "auto";
			}}
			size="sm"
			variant="outline"
			class="w-fit"
		>
			<ToggleGroup.Item value="manual" class="font-mono text-[10px] tracking-wider uppercase">Manual</ToggleGroup.Item>
			<ToggleGroup.Item value="auto" class="font-mono text-[10px] tracking-wider uppercase">Auto</ToggleGroup.Item>
		</ToggleGroup.Root>

		{#if resolveMode === "auto"}
			<div class="flex flex-col gap-3">
				<Field.FieldGroup class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<Field.Field>
						<Field.FieldLabel for={`resolve-vmid-${item.id}`} class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
							vmid
						</Field.FieldLabel>
						<Input
							id={`resolve-vmid-${item.id}`}
							name="vmid"
							type="number"
							min="1"
							bind:value={resolveVmid}
							required
							class="font-mono text-xs"
							placeholder="101"
						/>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel
							for={`resolve-node-${item.id}`}
							class="flex items-center justify-between font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
						>
							<span>node (เลข node)</span>
							{#if loadingNodes}
								<Loader2 class="h-3 w-3 animate-spin text-muted-foreground" />
							{/if}
						</Field.FieldLabel>
						<TypeableDropdown
							id={`resolve-node-${item.id}`}
							name="node"
							bind:value={resolveNode}
							options={nodeOptions}
							loading={loadingNodes}
							placeholder="e.g. 3"
							required
							onselect={(val) => handleNodeChange(val)}
							onchange={(val) => handleNodeChange(val)}
						/>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel
							for={`resolve-storage-type-${item.id}`}
							class="flex items-center justify-between font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
						>
							<span>storage type</span>
							{#if loadingStorage}
								<Loader2 class="h-3 w-3 animate-spin text-muted-foreground" />
							{/if}
						</Field.FieldLabel>
						<TypeableDropdown
							id={`resolve-storage-type-${item.id}`}
							bind:value={resolveStorageType}
							options={storageTypeOptions}
							loading={loadingStorage}
							disabled={!resolveNode.trim()}
							placeholder={resolveNode.trim() ? "เลือก/พิมพ์ Type..." : "ใส่เลข Node ก่อน"}
							onselect={(val) => handleStorageTypeChange(val)}
							onchange={(val) => handleStorageTypeChange(val)}
						/>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel
							for={`resolve-storage-${item.id}`}
							class="flex items-center justify-between font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
						>
							<span>storage name</span>
							{#if loadingStorage}
								<Loader2 class="h-3 w-3 animate-spin text-muted-foreground" />
							{/if}
						</Field.FieldLabel>
						<TypeableDropdown
							id={`resolve-storage-${item.id}`}
							name="storage"
							bind:value={resolveStorage}
							options={storageNameOptions}
							loading={loadingStorage}
							disabled={!resolveNode.trim()}
							placeholder={resolveNode.trim() ? "เลือก/พิมพ์ Storage..." : "ใส่เลข Node ก่อน"}
							required
							onselect={(val) => handleStorageChange(val)}
							onchange={(val) => handleStorageChange(val)}
						/>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel
							for={`resolve-bridge-${item.id}`}
							class="flex items-center justify-between font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
						>
							<span>bridge (vmbr)</span>
							{#if loadingNetwork}
								<Loader2 class="h-3 w-3 animate-spin text-muted-foreground" />
							{/if}
						</Field.FieldLabel>
						<TypeableDropdown
							id={`resolve-bridge-${item.id}`}
							name="bridge"
							bind:value={resolveBridge}
							options={bridgeOptions}
							loading={loadingNetwork}
							placeholder="vmbr1"
							required
						/>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel
							for={`resolve-vlantag-${item.id}`}
							class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
						>
							vlan tag
						</Field.FieldLabel>
						<Input
							id={`resolve-vlantag-${item.id}`}
							name="vlanTag"
							type="number"
							min="1"
							max="4094"
							bind:value={resolveVlanTag}
							class="font-mono text-xs"
							placeholder="15 (ว่าง = ไม่มี tag)"
						/>
					</Field.Field>
				</Field.FieldGroup>

				<div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
					<span class="text-muted-foreground">Presets:</span>
					{#each NETWORK_PRESETS as preset}
						{@const active =
							resolveBridge.trim().toLowerCase() === preset.bridge &&
							String(resolveVlanTag).trim() === preset.vlanTag}
						<button
							type="button"
							onclick={() => {
								resolveBridge = preset.bridge;
								resolveVlanTag = preset.vlanTag;
							}}
							class={cn(
								"cursor-pointer rounded-md border px-2 py-0.5 text-left transition-colors",
								active
									? "border-primary bg-primary/15 font-medium text-foreground"
									: "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
							)}
						>
							<span class="text-foreground">{preset.bridge}</span> · VLAN {preset.vlanTag} — {preset.label}
						</button>
					{/each}
				</div>

				{#if storageError}
					<p class="font-mono text-[11px] text-destructive">
						{storageError}
					</p>
				{:else if nodeStorageData && resolveNode}
					<div class="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
						<span class="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">Node {resolveNode.replace(/^pve/i, "")}</span>
						<span>·</span>
						<span>{nodeStorageData.types.length} Storage Type(s)</span>
						<span>·</span>
						<span>{storageNameOptions.length} Storage(s) available for {resolveStorageType || "all"}</span>
					</div>
				{/if}
			</div>
		{/if}

		<div class="flex justify-end">
			<Button type="submit" size="sm" variant={isFailed ? "destructive" : "default"} class="w-fit font-mono">
				{#if isFailed}<RotateCcw data-icon="inline-start" />{/if}
				{resolveMode === "manual" ? "Complete" : isFailed ? "Retry Provision" : "Provision"}
			</Button>
		</div>
	</form>
</section>
