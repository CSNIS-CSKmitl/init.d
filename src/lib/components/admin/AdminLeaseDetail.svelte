<script lang="ts">
	import type { LeaseInstance, InstanceType } from "$lib/types";
	import { enhance } from "$app/forms";
	import { extractErrorMessage } from "$lib/error";
	import { leaseBadgeStatus, leaseNeedsResolve } from "$lib/leaseStatus";
	import * as Field from "$lib/components/ui/field";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Separator } from "$lib/components/ui/separator";
	import { Rocket } from "@lucide/svelte";
	import { enhanceWithToast } from "./lease-detail-helpers";
	import AdminLeaseOverview from "./AdminLeaseOverview.svelte";
	import AdminLeaseReplySection from "./AdminLeaseReplySection.svelte";
	import AdminLeaseResolveSection from "./AdminLeaseResolveSection.svelte";
	import AdminLeaseEditSection from "./AdminLeaseEditSection.svelte";
	import AdminLeaseRemoteAccess from "./AdminLeaseRemoteAccess.svelte";

	// This component is instantiated once per open row (the parent renders
	// one of these per id in its `openIds` set), so every field below is a
	// separate reactive slot per lease — opening several requests at once no
	// longer means they fight over one shared set of form variables.
	let {
		item,
		form,
		provisioning = false,
		progressMap = {},
		onOpenConsole,
		onOpenSsh,
		onOpenDashboard,
	}: {
		item: LeaseInstance;
		form: {
			error?: string;
			id?: string;
			recordId?: string;
			networkUpdated?: boolean;
			bridge?: string;
			vlanTag?: string;
			net0?: string;
		} | null;
		provisioning?: boolean;
		progressMap?: Record<string, { status: string; error?: string }>;
		onOpenConsole: (item: LeaseInstance) => void;
		onOpenSsh: (item: LeaseInstance) => void;
		onOpenDashboard: (item: LeaseInstance) => void;
	} = $props();

	const badgeStatus = $derived(leaseBadgeStatus(item, progressMap[item.id]));
	const isFailed = $derived(badgeStatus === "failed");
	const isDeleted = $derived(badgeStatus === "deleted");
	const needsResolve = $derived(leaseNeedsResolve(item, progressMap[item.id]));
	const busy = $derived(badgeStatus === "provisioning");
	const provisionProgress = $derived(
		isDeleted
			? undefined
			: item.provision_state === "deleting"
				? { status: "Deleting...", error: undefined }
				: item.provision_state === "delete_failed"
					? { status: "Deletion failed", error: item.provision_error }
					: item.status === "completed"
						? undefined
						: (progressMap[item.id] ??
							(isFailed
								? { status: "Failed", error: item.provision_error }
								: busy
									? { status: item.provision_state === "deleting" ? "Deleting..." : "Provisioning..." }
									: undefined)),
	);

	let nodeBridges = $state<Array<{ iface: string; comment: string; cidr?: string }>>([]);
	let loadingNetwork = $state(false);
	let networkError = $state<string | null>(null);
	let networkSuccess = $state<string | null>(null);
	let editBridge = $state("vmbr1");
	let editVlanTag = $state("");
	let editNet0Current = $state("");
	let lastFetchedBridgeNode = "";
	let lastFetchedGuestKey = "";

	let provisionNode = $state("pve3");
	let provisionNetwork = $state("vmbr1");
	let provisionId = $state("");

	async function fetchNodeNetwork(
		nodeVal: string,
		vmidVal: number | null = null,
		guestType: InstanceType | undefined = undefined,
	) {
		const clean = nodeVal.trim().replace(/^pve/i, "");
		if (!clean) return;
		const key = vmidVal ? `${clean}:${vmidVal}:${guestType ?? ""}` : clean;
		if (loadingNetwork && (vmidVal ? lastFetchedGuestKey === key : lastFetchedBridgeNode === clean)) return;

		loadingNetwork = true;
		networkError = null;
		if (vmidVal) lastFetchedGuestKey = key;
		lastFetchedBridgeNode = clean;

		try {
			const params = new URLSearchParams({ node: clean });
			if (vmidVal && guestType) {
				params.set("vmid", String(vmidVal));
				params.set("type", guestType);
			}
			const res = await fetch(`/api/proxmox-network?${params.toString()}`);
			if (!res.ok) {
				const errData = await res.json().catch(() => ({}));
				networkError = extractErrorMessage(errData, `ไม่สามารถดึงข้อมูล network สำหรับ Node ${clean} ได้`);
				return;
			}
			const data = await res.json();
			if (Array.isArray(data.bridges) && data.bridges.length > 0) {
				nodeBridges = data.bridges
					.map((b: unknown) =>
						typeof b === "string"
							? { iface: b, comment: "" }
							: {
									iface: String((b as { iface?: unknown }).iface || ""),
									comment: String((b as { comment?: unknown }).comment || ""),
									cidr: (b as { cidr?: unknown }).cidr ? String((b as { cidr?: unknown }).cidr) : undefined,
								},
					)
					.filter((b: { iface: string }) => Boolean(b.iface));
			}
			if (data.current) {
				editNet0Current = data.current.net0 || "";
				if (data.current.bridge) editBridge = data.current.bridge;
				editVlanTag = data.current.vlanTag ?? "";
			}
		} catch (err) {
			console.error(`Failed to fetch network for node ${clean}`, err);
			networkError = `ไม่สามารถเชื่อมต่อเพื่อดึง network สำหรับ Node ${clean} ได้`;
		} finally {
			loadingNetwork = false;
		}
	}

	const bridgeOptions = $derived(
		(nodeBridges.length > 0
			? nodeBridges
			: [
					{ iface: "vmbr0", comment: "" },
					{ iface: "vmbr1", comment: "" },
				]
		).map((b) => ({
			value: b.iface,
			label: b.iface,
			badge: b.comment || b.cidr || "bridge",
		})),
	);

	$effect(() => {
		if (!isDeleted && item.vmid && item.node) {
			const clean = String(item.node).trim().replace(/^pve/i, "");
			const key = `${clean}:${item.vmid}:${item.type}`;
			if (clean && lastFetchedGuestKey !== key) {
				fetchNodeNetwork(clean, Number(item.vmid), item.type);
			}
		}
	});

	$effect(() => {
		if (form?.id === item.id && form?.networkUpdated) {
			if (form.bridge) editBridge = form.bridge;
			editVlanTag = form.vlanTag ?? "";
			if (form.net0) editNet0Current = form.net0;
			networkError = null;
			networkSuccess = `อัปเดต Proxmox สำเร็จ: ${form.net0}`;
		} else if (form?.recordId === item.id && form?.error) {
			networkSuccess = null;
		}
	});

	// Thai short month names with the Christian year (e.g. "23 มิ.ย. 2026")
	const TH_MONTHS = [
		"ม.ค.",
		"ก.พ.",
		"มี.ค.",
		"เม.ย.",
		"พ.ค.",
		"มิ.ย.",
		"ก.ค.",
		"ส.ค.",
		"ก.ย.",
		"ต.ค.",
		"พ.ย.",
		"ธ.ค.",
	];
	const fmt = (iso: string) => {
		const d = new Date(iso);
		return `${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
	};
	const deletedAt = (iso: string) =>
		new Date(iso).toLocaleString("th-TH-u-ca-gregory", {
			timeZone: "Asia/Bangkok",
			year: "numeric",
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
</script>

<div class="flex flex-col gap-6 px-6 py-5">
	<AdminLeaseOverview
		{item}
		{form}
		{isDeleted}
		{isFailed}
		{provisionProgress}
		{fmt}
		{deletedAt}
	/>

	<Separator />

	<AdminLeaseReplySection {item} {fmt} />

	<Separator />

	{#if needsResolve}
		<AdminLeaseResolveSection
			{item}
			{isFailed}
			progressError={progressMap[item.id]?.error}
			{bridgeOptions}
			{loadingNetwork}
			onNodeNetworkNeeded={(clean) => {
				if (lastFetchedBridgeNode !== clean) {
					fetchNodeNetwork(clean);
				}
			}}
		/>

		<Separator />
	{/if}

	{#if provisioning && !isDeleted}
		<section class="flex flex-col gap-2">
			<h3 class="flex items-center gap-1.5 font-mono text-xs font-bold text-foreground uppercase">
				<Rocket class="h-3.5 w-3.5" /> Provision
			</h3>
			<form
				method="POST"
				action="?/create"
				use:enhance={enhanceWithToast("เริ่ม Provision แล้ว", "ไม่สามารถสร้างเครื่องได้")}
				class="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4"
			>
				<input type="hidden" name="recordId" value={item.id} />
				<Field.FieldGroup class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<Field.Field>
						<Field.FieldLabel for={`provision-node-${item.id}`} class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">node</Field.FieldLabel>
						<Input id={`provision-node-${item.id}`} name="node" bind:value={provisionNode} required class="font-mono text-xs" placeholder="pve3" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`provision-network-${item.id}`} class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">network</Field.FieldLabel>
						<Input id={`provision-network-${item.id}`} name="network" bind:value={provisionNetwork} required class="font-mono text-xs" placeholder="vmbr1" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`provision-id-${item.id}`} class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">id</Field.FieldLabel>
						<Input id={`provision-id-${item.id}`} name="id" type="number" min="1" bind:value={provisionId} required class="font-mono text-xs" placeholder="101" />
					</Field.Field>
				</Field.FieldGroup>
				<div class="flex justify-end">
					<Button type="submit" size="sm" class="w-fit font-mono">Create</Button>
				</div>
			</form>
		</section>

		<Separator />
	{/if}

	{#if !isDeleted}
		<AdminLeaseEditSection
			{item}
			{busy}
			{bridgeOptions}
			{loadingNetwork}
			bind:editBridge
			bind:editVlanTag
			{editNet0Current}
			bind:networkError
			bind:networkSuccess
			onRefreshNetwork={(node, vmid, type) => fetchNodeNetwork(node, vmid, type)}
		/>
	{/if}

	{#if item.status === "completed" && !busy && item.vmid}
		<Separator />
		<AdminLeaseRemoteAccess {item} {onOpenDashboard} {onOpenConsole} {onOpenSsh} />
	{/if}
</div>
