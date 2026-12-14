<script lang="ts">
	import type { LeaseInstance } from "$lib/types";
	import { passionGroupName, creatorEmail } from "$lib/types";
	import { cn } from "$lib/utils";
	import type { LeaseBadgeStatus } from "$lib/leaseStatus";
	import * as Table from "$lib/components/ui/table";
	import { Button } from "$lib/components/ui/button";
	import { Badge } from "$lib/components/ui/badge";
	import { MessageSquareText, ChevronRight, ChevronDown } from "@lucide/svelte";

	const statusMeta: Record<LeaseBadgeStatus, { label: string }> = {
		failed: { label: "ผิดพลาด" },
		provisioning: { label: "กำลังทำงาน" },
		pending: { label: "รอดำเนินการ" },
		completed: { label: "เสร็จแล้ว" },
		deleted: { label: "เก็บเป็นประวัติ" },
	};

	let {
		item,
		badgeStatus,
		isActive,
		onToggle,
	}: {
		item: LeaseInstance;
		badgeStatus: LeaseBadgeStatus;
		isActive: boolean;
		onToggle: (id: string) => void;
	} = $props();

	const meta = $derived(statusMeta[badgeStatus]);
	const hasReply = $derived(Boolean(item.admin_reply));
</script>

<Table.Row
	onclick={() => onToggle(item.id)}
	onkeydown={(event) => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			onToggle(item.id);
		}
	}}
	role="button"
	tabindex={0}
	class={cn(
		"cursor-pointer align-top transition-colors hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none focus-visible:ring-inset",
		isActive && "bg-primary/5 hover:bg-primary/10",
	)}
>
	<Table.Cell class="p-4 align-middle">
		<Badge
			variant="outline"
			class={cn(
				"gap-1 text-[10px] font-bold tracking-wider uppercase",
				badgeStatus === "failed" &&
					"border-destructive/20 bg-destructive/10 text-destructive",
				badgeStatus === "provisioning" &&
					"border-info/20 bg-info/10 text-info",
				badgeStatus === "pending" &&
					"border-warning/20 bg-warning/10 text-warning",
				badgeStatus === "completed" &&
					"border-success/20 bg-success/10 text-success",
				badgeStatus === "deleted" &&
					"border-border bg-muted text-muted-foreground",
			)}
		>
			<span
				class={cn(
					"h-1.5 w-1.5 rounded-full",
					badgeStatus === "failed" && "bg-destructive",
					badgeStatus === "provisioning" && "animate-pulse bg-info",
					badgeStatus === "pending" && "animate-pulse bg-warning",
					badgeStatus === "completed" && "bg-success",
					badgeStatus === "deleted" && "bg-muted-foreground",
				)}
			></span>
			{meta.label}
		</Badge>
	</Table.Cell>

	<Table.Cell class="max-w-xs p-4 align-middle">
		<div class="flex flex-col gap-1">
			<div class="flex items-center gap-1.5 font-mono text-sm font-semibold text-foreground">
				{item.hostname}
				{#if hasReply}
					<MessageSquareText class="h-3 w-3 shrink-0 text-primary" />
				{/if}
			</div>
			<div class="line-clamp-2 text-xs text-foreground/70">
				{item.purpose_notes}
			</div>
		</div>
	</Table.Cell>

	<Table.Cell class="p-4 align-middle">
		<div class="flex flex-col gap-0.5">
			<div class="flex text-xs font-bold text-foreground">
				<div class="mr-auto">
					{item.expand?.email?.name}
				</div>
				<div>{passionGroupName(item)}</div>
			</div>
			<div class="font-mono text-[11px] text-muted-foreground">
				{creatorEmail(item)}
			</div>
		</div>
	</Table.Cell>

	<Table.Cell class="p-4 align-middle">
		<div class="flex flex-wrap items-center gap-1 font-mono text-[10px]">
			<Badge variant="outline" class="font-bold text-muted-foreground uppercase">
				{item.type === "vm" ? "VM" : "CT"}
			</Badge>
			<span class="text-muted-foreground">
				{item.specs.cpu}C·{item.specs.ram}G·{item.specs.disk}G
			</span>
			{#if item.quantity > 1}
				<Badge variant="secondary">x{item.quantity}</Badge>
			{/if}
		</div>
	</Table.Cell>

	<Table.Cell class="p-4 text-right align-middle">
		<div
			class="flex items-center justify-end gap-1.5"
			role="presentation"
			onclick={(e) => e.stopPropagation()}
		>
			<Button
				type="button"
				variant={isActive ? "secondary" : "ghost"}
				size="sm"
				onclick={() => onToggle(item.id)}
				class="font-mono"
			>
				{isActive ? "ปิดรายละเอียด" : "ดูรายละเอียด"}
				{#if isActive}
					<ChevronDown data-icon="inline-end" />
				{:else}
					<ChevronRight data-icon="inline-end" />
				{/if}
			</Button>
		</div>
	</Table.Cell>
</Table.Row>
