<script lang="ts">
	import { ADMIN_TIME_RANGES, type AdminTimeRange } from "#lib/admin-stats";
	import { Badge } from "#lib/components/ui/badge";
	import { Button } from "#lib/components/ui/button";
	import { cn } from "#lib/utils";

	let {
		timeRange = $bindable<AdminTimeRange>("all"),
		isRealtime,
		formattedUpdatedAt,
		refreshing,
		loading,
		onRefresh,
	}: {
		timeRange: AdminTimeRange;
		isRealtime: boolean;
		formattedUpdatedAt: string;
		refreshing: boolean;
		loading: boolean;
		onRefresh?: () => void | Promise<void>;
	} = $props();
</script>

<div class="flex flex-col gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
	<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="ช่วงเวลาสถิติ">
		<span class="mr-1 font-mono text-[11px] text-muted-foreground">ช่วงเวลา:</span>
		{#each ADMIN_TIME_RANGES as range (range.value)}
			<button
				type="button"
				onclick={() => (timeRange = range.value)}
				aria-pressed={timeRange === range.value}
				class={cn(
					"rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors",
					timeRange === range.value
						? "bg-primary text-primary-foreground"
						: "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
				)}
			>
				{range.label}
			</button>
		{/each}
	</div>

	<div class="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
		<Badge variant="outline" class="gap-1.5 font-mono text-[11px]">
			<span
				class={cn(
					"h-1.5 w-1.5 rounded-full",
					isRealtime ? "animate-pulse bg-success" : "bg-warning",
				)}
			></span>
			{isRealtime ? "Realtime" : "Snapshot"}
		</Badge>
		<span class="text-[11px]">อัปเดตล่าสุด {formattedUpdatedAt}</span>
		{#if onRefresh}
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={refreshing || loading}
				onclick={() => onRefresh?.()}
				class="h-7 px-2.5 font-mono text-xs"
			>
				{refreshing ? "กำลังรีเฟรช..." : "รีเฟรช"}
			</Button>
		{/if}
	</div>
</div>
