<script lang="ts">
	import type { LeaseInstance } from "#lib/types";
	import { passionGroupName, creatorEmail, creatorName } from "#lib/types";
	import { toast } from "#lib/toast";
	import { extractErrorMessage } from "#lib/error";
	import { cn } from "#lib/utils";
	import * as Alert from "#lib/components/ui/alert";
	import {
		Cpu,
		MemoryStick,
		HardDrive,
		Calendar,
		Globe,
		Lock,
		Trash2,
		FileText,
		Copy,
	} from "@lucide/svelte";

	let {
		item,
		form,
		isDeleted,
		isFailed,
		provisionProgress,
		fmt,
		deletedAt,
	}: {
		item: LeaseInstance;
		form: {
			error?: string;
			id?: string;
			recordId?: string;
		} | null;
		isDeleted: boolean;
		isFailed: boolean;
		provisionProgress?: { status: string; error?: string };
		fmt: (iso: string) => string;
		deletedAt: (iso: string) => string;
	} = $props();

	const portsFor = (s: string | undefined) =>
		(s ?? "")
			.split(",")
			.map((p) => p.trim())
			.filter(Boolean);

	const actor = (field: string) => {
		const value = (item as unknown as Record<string, unknown>)[field] as string | undefined;
		const expanded = (item as unknown as { expand?: Record<string, { name?: string; email?: string }> }).expand?.[field];
		return expanded?.name || expanded?.email || value || "—";
	};

	async function copyIp(ip: string) {
		try {
			await navigator.clipboard.writeText(ip);
			toast.success("คัดลอก IP Address แล้ว");
		} catch (err) {
			console.warn("[AdminLeaseOverview] Failed to copy IP:", err);
			toast.error("ไม่สามารถคัดลอก IP Address ได้");
		}
	}
</script>

<section class="flex flex-col gap-3">
	<div class="grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Group</div>
			<div class="font-bold text-foreground">{passionGroupName(item)}</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Requester</div>
			<div class="font-bold text-foreground">{creatorName(item)}</div>
			<div class="font-mono text-[11px] text-muted-foreground">{creatorEmail(item)}</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Co-owners</div>
			<div class="break-all font-mono text-xs text-foreground">
				{(item.owner_emails ?? []).join(", ") || "—"}
			</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Type</div>
			<div class="font-bold text-foreground">{item.type === "vm" ? "Virtual Machine" : "Container"} · x{item.quantity}</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">OS Template</div>
			<div class="font-mono text-xs text-foreground">{item.os_template}</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Lease Window</div>
			<div class="flex items-center gap-1 font-mono text-xs text-foreground">
				<Calendar class="h-3 w-3 text-muted-foreground" />
				{fmt(item.start_date)} → {fmt(item.end_date)}
			</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Network</div>
			<div class="flex items-center gap-1 font-mono text-xs text-foreground">
				{#if item.network_type === "local"}<Lock class="h-3 w-3" />{:else}<Globe class="h-3 w-3" />{/if}
				{item.network_type === "local" ? "Local" : "Public"}
			</div>
		</div>
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">IP Address</div>
			<div class="flex items-center gap-1.5 break-all font-mono text-xs text-foreground">
				<span>{item.IP || "—"}</span>
				{#if item.IP}
					<button
						type="button"
						onclick={() => copyIp(item.IP!)}
						aria-label="คัดลอก IP Address"
						class="inline-flex items-center rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					>
						<Copy class="h-3 w-3" />
					</button>
				{/if}
			</div>
		</div>
		<div class="sm:col-span-2">
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Activity</div>
			<div class="text-xs text-foreground">
				เพิ่มโดย {actor("created_by")} · แก้ไขโดย {actor("updated_by")} · อนุมัติโดย {actor("approved_by")}{(item as { approved_at?: string }).approved_at ? ` · ${deletedAt((item as { approved_at?: string }).approved_at!)}` : ""}
			</div>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
		<span class="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 font-bold text-muted-foreground">
			<Cpu class="h-3 w-3" /> {item.specs.cpu}C
		</span>
		<span class="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 font-bold text-muted-foreground">
			<MemoryStick class="h-3 w-3" /> {item.specs.ram}GB
		</span>
		<span class="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 font-bold text-muted-foreground">
			<HardDrive class="h-3 w-3" /> {item.specs.disk}GB
		</span>
	</div>

	{#if item.dns_name}
		<div>
			<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">DNS</div>
			<div class="font-mono text-xs font-bold text-foreground underline">{item.dns_name}</div>
		</div>
	{/if}

	<div>
		<div class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Custom Ports</div>
		<div class="mt-1 flex flex-wrap gap-1">
			{#if portsFor(item.ports).length > 0}
				{#each portsFor(item.ports) as port}
					<span class="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-foreground">{port}</span>
				{/each}
			{:else}
				<span class="font-mono text-[11px] text-muted-foreground italic">None (default only)</span>
			{/if}
		</div>
	</div>

	<div>
		<div class="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
			<FileText class="h-3 w-3" /> Purpose / เหตุผลการขอ
		</div>
		<div class="mt-1 rounded-md border border-border bg-muted/40 p-2.5 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
			{item.purpose_notes || "—"}
		</div>
	</div>

	{#if isDeleted}
		<Alert.Root class="gap-1 border-border bg-muted p-3">
			<Alert.Title class="flex items-center gap-2"><Trash2 class="h-3.5 w-3.5" /> Deleted</Alert.Title>
			<Alert.Description class="text-xs">
				เก็บรายการนี้เป็นประวัติ · วันที่ลบ: {item.datedelete ? deletedAt(item.datedelete) : "ไม่พบวันที่ลบ"} (เวลาไทย)
				<span class="mt-1 block font-mono text-[11px]">VMID {item.deleted_vmid ?? "—"} · Node {item.deleted_node ?? "—"} · IP {item.deleted_ip ?? item.IP ?? "—"} · MAC {item.deleted_mac ?? "—"}</span>
			</Alert.Description>
		</Alert.Root>
	{:else if provisionProgress}
		<Alert.Root class={cn("gap-0 p-3", isFailed ? "border-destructive/20 bg-destructive/5 text-destructive" : "border-info/20 bg-info/5 text-info")}>
			<div class="flex items-center gap-2">
				<span class="relative flex h-2 w-2">
					{#if !isFailed && provisionProgress.status !== "Complete"}
						<span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-info opacity-75"></span>
					{/if}
					<span class={cn("relative inline-flex h-2 w-2 rounded-full", isFailed ? "bg-destructive" : "bg-info")}></span>
				</span>
				<Alert.Title class="text-[10px] font-bold tracking-wider uppercase">Provisioning Status:</Alert.Title>
			</div>
			<Alert.Description class="mt-1 font-medium text-foreground">{provisionProgress.status}</Alert.Description>
			{#if provisionProgress.error}
				<div class="mt-1.5 text-xs leading-normal font-bold text-destructive">Error: {provisionProgress.error}</div>
			{/if}
		</Alert.Root>
	{:else if item.status === "completed" && item.vmid}
		<Alert.Root class="gap-0 border-border bg-muted p-2.5 text-muted-foreground">
			<div class="flex items-center gap-2">
				<span class="inline-flex h-2 w-2 rounded-full bg-success/60"></span>
				<Alert.Title class="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">Provisioning Status:</Alert.Title>
			</div>
			<Alert.Description class="mt-1 font-medium text-foreground">
				Complete (Node: pve{item.node || ""}, VMID: {item.vmid})
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if form?.error && (form?.recordId === item.id || form?.id === item.id)}
		<Alert.Root variant="destructive" class="gap-1 p-3">
			<Alert.Description class="text-xs">{extractErrorMessage(form.error, "เกิดข้อผิดพลาด")}</Alert.Description>
		</Alert.Root>
	{/if}
</section>
