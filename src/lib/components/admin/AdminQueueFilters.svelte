<script lang="ts">
	import * as Tabs from "#lib/components/ui/tabs";
	import type { AdminStatusFilter, AdminTypeFilter } from "#lib/admin-stats";

	let {
		searchQuery = $bindable(""),
		filterTab = $bindable<AdminStatusFilter>("all"),
		typeFilter,
		filteredCount,
		totalCount,
		filterCounts,
	}: {
		searchQuery: string;
		filterTab: AdminStatusFilter;
		typeFilter: AdminTypeFilter;
		filteredCount: number;
		totalCount: number;
		filterCounts: Record<AdminStatusFilter, number>;
	} = $props();

	const hasActiveFilter = $derived(
		Boolean(searchQuery.trim()) || typeFilter !== "all" || filterTab !== "all",
	);
</script>

<div class="mb-3 flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
	<label class="relative block min-w-0 flex-1 sm:max-w-md">
		<span class="sr-only">ค้นหารายการคำขอ</span>
		<input
			type="search"
			bind:value={searchQuery}
			placeholder="ค้นหา hostname, อีเมล, VMID หรือ IP"
			class="h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary"
			autocomplete="off"
		/>
	</label>
	{#if hasActiveFilter}
		<span class="font-mono text-[11px] text-muted-foreground">
			พบ {filteredCount} จาก {totalCount} รายการ
		</span>
	{/if}
</div>

<Tabs.Root bind:value={filterTab} class="mb-3 gap-3">
	<Tabs.List class="flex-wrap font-mono text-xs">
		<Tabs.Trigger value="all">ทั้งหมด ({filterCounts.all})</Tabs.Trigger>
		<Tabs.Trigger value="need-action">ต้องดำเนินการ ({filterCounts["need-action"]})</Tabs.Trigger>
		<Tabs.Trigger value="pending">รอดำเนินการ ({filterCounts.pending})</Tabs.Trigger>
		<Tabs.Trigger value="provisioning">กำลังทำงาน ({filterCounts.provisioning})</Tabs.Trigger>
		<Tabs.Trigger value="failed">ผิดพลาด ({filterCounts.failed})</Tabs.Trigger>
		<Tabs.Trigger value="completed">เสร็จแล้ว ({filterCounts.completed})</Tabs.Trigger>
		<Tabs.Trigger value="deleted">ประวัติที่ลบ ({filterCounts.deleted})</Tabs.Trigger>
	</Tabs.List>
</Tabs.Root>
