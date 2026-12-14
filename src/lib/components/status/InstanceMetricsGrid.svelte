<script lang="ts">
	import type { InstanceMetricPoint, InstanceMetrics } from "$lib/types";
	import MetricChart from "./MetricChart.svelte";

	let {
		loading,
		metrics,
		vm,
		specCpu,
		latest,
		chartPoints,
		timeframe = $bindable<"live" | "hour" | "day" | "week" | "month" | "year">("live"),
		livePaused,
		loadError,
		updatedLabel,
		chartError,
		bytes,
		uptime,
		onTimeframeChange,
	}: {
		loading: boolean;
		metrics: InstanceMetrics | null;
		vm: boolean;
		specCpu: number;
		latest: InstanceMetricPoint | null;
		chartPoints: InstanceMetricPoint[];
		timeframe: "live" | "hour" | "day" | "week" | "month" | "year";
		livePaused: boolean;
		loadError: string | null;
		updatedLabel: string;
		chartError?: string;
		bytes: (value: number | null | undefined) => string;
		uptime: (seconds: number | null | undefined) => string;
		onTimeframeChange: () => void;
	} = $props();
</script>

{#if loading}
	<div class="space-y-4" role="status" aria-label="กำลังโหลดสถิติเครื่อง">
		<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
			{#each Array(4) as _, idx (idx)}
				<div class="animate-pulse space-y-2 rounded-lg border border-border bg-muted/30 p-3">
					<div class="h-3 w-16 rounded bg-muted"></div>
					<div class="h-6 w-24 rounded bg-muted"></div>
					<div class="h-3 w-20 rounded bg-muted"></div>
				</div>
			{/each}
		</div>
		<div class="grid gap-3 lg:grid-cols-2">
			{#each Array(2) as _, idx (idx)}
				<div class="h-44 animate-pulse space-y-3 rounded-lg border border-border bg-muted/20 p-4">
					<div class="h-3.5 w-28 rounded bg-muted"></div>
					<div class="h-28 w-full rounded bg-muted/70"></div>
				</div>
			{/each}
		</div>
	</div>
{:else if metrics}
	<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
		<div class="rounded-lg border border-border bg-muted/30 p-3">
			<p class="text-xs text-muted-foreground">CPU</p>
			<p class="mt-1 text-lg font-semibold">{metrics.current.cpu?.toFixed(1) ?? "—"}%</p>
			<p class="text-xs text-muted-foreground">{metrics.current.cpus ?? specCpu} vCPU</p>
		</div>
		<div class="rounded-lg border border-border bg-muted/30 p-3">
			<p class="text-xs text-muted-foreground">Memory</p>
			<p class="mt-1 text-lg font-semibold">{bytes(metrics.current.memory)}</p>
			<p class="text-xs text-muted-foreground">จาก {bytes(metrics.current.maxMemory)}</p>
		</div>
		<div class="rounded-lg border border-border bg-muted/30 p-3">
			<p class="text-xs text-muted-foreground">Network</p>
			<p class="mt-1 text-sm font-semibold">↓ {bytes(latest?.netIn)}/s</p>
			<p class="text-xs text-muted-foreground">↑ {bytes(latest?.netOut)}/s</p>
		</div>
		<div class="rounded-lg border border-border bg-muted/30 p-3">
			<p class="text-xs text-muted-foreground">Uptime / Disk</p>
			<p class="mt-1 text-sm font-semibold">{uptime(metrics.current.uptime)}</p>
			<p class="text-xs text-muted-foreground">
				{vm ? `Disk ${bytes(metrics.current.maxDisk)}` : `${bytes(metrics.current.disk)} / ${bytes(metrics.current.maxDisk)}`}
			</p>
		</div>
	</div>

	<div class="flex flex-wrap items-center justify-between gap-2">
		<p class="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
			<span class={loadError || livePaused ? "size-2 rounded-full bg-amber-400" : "size-2 rounded-full bg-emerald-400"}></span>
			{livePaused ? "หยุดชั่วคราว" : loadError ? "กำลังเชื่อมต่อใหม่" : "Live · อัปเดตทุก 2 วินาที"} · ล่าสุด {updatedLabel}
		</p>
		<label class="flex items-center gap-2 text-xs text-muted-foreground">
			ช่วงเวลา
			<select
				bind:value={timeframe}
				onchange={onTimeframeChange}
				class="rounded-md border border-border bg-background px-2 py-1.5 text-foreground"
			>
				<option value="live">สด (5 นาที)</option>
				<option value="hour">1 ชั่วโมง</option>
				<option value="day">1 วัน</option>
				<option value="week">1 สัปดาห์</option>
				<option value="month">1 เดือน</option>
				<option value="year">1 ปี</option>
			</select>
		</label>
	</div>

	{#if timeframe !== "live" && chartError}
		<p class="text-xs text-muted-foreground">{chartError}</p>
	{/if}

	<div class="grid gap-3 lg:grid-cols-2">
		<MetricChart
			title="CPU Usage"
			times={chartPoints.map((p) => p.time)}
			series={[{ label: "CPU", color: "#a3e635", values: chartPoints.map((p) => p.cpu) }]}
			maxValue={Math.min(100, Math.max(5, ...chartPoints.map((p) => (p.cpu ?? 0) * 1.2)))}
			formatValue={(value) => `${value.toFixed(0)}%`}
		/>
		<MetricChart
			title="Memory Usage"
			times={chartPoints.map((p) => p.time)}
			series={[{ label: "Used", color: "#38bdf8", values: chartPoints.map((p) => p.memory) }]}
			maxValue={metrics.current.maxMemory ?? undefined}
			formatValue={bytes}
		/>
		<MetricChart
			title="Network Traffic"
			times={chartPoints.map((p) => p.time)}
			series={[
				{ label: "Incoming", color: "#a3e635", values: chartPoints.map((p) => p.netIn) },
				{ label: "Outgoing", color: "#38bdf8", values: chartPoints.map((p) => p.netOut) },
			]}
			formatValue={(value) => `${bytes(value)}/s`}
		/>
	</div>
{/if}
