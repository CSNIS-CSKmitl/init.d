<script lang="ts">
	import { onMount } from "svelte";
	import { enhance } from "$app/forms";
	import { toast } from "$lib/toast";
	import { extractErrorInfo, extractErrorMessage } from "$lib/error";
	import type { InstanceMetricPoint, InstanceMetrics, LeaseInstance } from "$lib/types";
	import { appendLiveMetricPoint, liveMetricPoint, METRICS_POLL_MS } from "$lib/instance-metrics";
	import { passionGroupName } from "$lib/types";
	import * as Dialog from "$lib/components/ui/dialog";
	import { Badge } from "$lib/components/ui/badge";
	import { Button } from "$lib/components/ui/button";
	import OwnerManager from "./OwnerManager.svelte";
	import InstancePowerToolbar, { type PowerAction } from "./InstancePowerToolbar.svelte";
	import InstanceMetricsGrid from "./InstanceMetricsGrid.svelte";
	import { X, Copy } from "@lucide/svelte";

	let {
		item,
		userId,
		form,
		onClose,
		onConsole,
		onSsh,
	}: {
		item: LeaseInstance;
		userId: string;
		form?: { id?: string; ownerError?: string; ownerEmails?: string } | null;
		onClose: () => void;
		onConsole: (item: LeaseInstance) => void;
		onSsh: (item: LeaseInstance) => void;
	} = $props();

	let metrics = $state<InstanceMetrics | null>(null);
	let loading = $state(true);
	let refreshing = $state(false);
	let refreshVersion = 0;
	let refreshController: AbortController | null = null;
	let mounted = false;
	let previousSample: InstanceMetrics | null = null;
	let livePoints = $state<InstanceMetricPoint[]>([]);
	let historyPoints = $state<InstanceMetricPoint[]>([]);
	let historyTimeframe = $state<string | null>(null);
	let historyUpdatedAt = 0;
	let chartError = $state<string | undefined>();
	let lastUpdated = $state<number | null>(null);
	let livePaused = $state(false);
	let loadError = $state<string | null>(null);
	let actionError = $state<string | null>(null);
	let actionLoading = $state<PowerAction | null>(null);
	let timeframe = $state<"live" | "hour" | "day" | "week" | "month" | "year">("live");
	let liveIp = $state("");

	let paused = $derived(metrics?.qmpstatus === "paused");
	let running = $derived(metrics?.status === "running");
	let vm = $derived(item.type === "vm");
	let ready = $derived(item.status === "completed" && !!item.vmid);
	let latest = $derived(livePoints.at(-1) ?? null);
	let chartPoints = $derived(
		timeframe === "live" ? livePoints : historyTimeframe === timeframe ? historyPoints : [],
	);
	let updatedLabel = $derived(
		lastUpdated === null ? "—" : new Date(lastUpdated).toLocaleTimeString("th-TH"),
	);

	function bytes(value: number | null | undefined) {
		if (value === null || value === undefined) return "—";
		if (value < 1024) return `${Math.round(value)} B`;
		const units = ["KiB", "MiB", "GiB", "TiB"];
		let amount = value;
		let index = -1;
		do {
			amount /= 1024;
			index++;
		} while (amount >= 1024 && index < units.length - 1);
		return `${amount.toFixed(amount < 10 ? 2 : 1)} ${units[index]}`;
	}

	function uptime(seconds: number | null | undefined) {
		if (seconds === null || seconds === undefined) return "—";
		const days = Math.floor(seconds / 86400);
		const hours = Math.floor((seconds % 86400) / 3600);
		const minutes = Math.floor((seconds % 3600) / 60);
		return days ? `${days} วัน ${hours} ชม.` : `${hours} ชม. ${minutes} นาที`;
	}

	async function refresh(force = false) {
		if (!mounted || !ready || document.hidden || (refreshing && !force)) return;
		refreshController?.abort();
		const controller = new AbortController();
		refreshController = controller;
		const version = ++refreshVersion;
		const selectedTimeframe = timeframe;
		const fetchHistory =
			selectedTimeframe !== "live" &&
			(force || historyTimeframe !== selectedTimeframe || Date.now() - historyUpdatedAt >= 30_000);
		const requestTimeframe = fetchHistory ? selectedTimeframe : "live";
		refreshing = true;
		const timeout = window.setTimeout(
			() => controller.abort(new Error("โหลดสถานะเครื่องนานเกินไป กำลังลองใหม่")),
			10_000,
		);
		try {
			const response = await fetch(
				`/api/instance-metrics?instanceId=${encodeURIComponent(item.id)}&timeframe=${requestTimeframe}`,
				{ signal: controller.signal, cache: "no-store" },
			);
			const data = await response.json().catch(() => null);
			if (!response.ok) throw new Error(extractErrorMessage(data, "โหลดสถานะเครื่องไม่สำเร็จ"));
			if (!mounted || version !== refreshVersion) return;
			const sample = data as InstanceMetrics;
			livePoints = appendLiveMetricPoint(livePoints, liveMetricPoint(sample, previousSample));
			previousSample = sample;
			metrics = sample;
			lastUpdated = Date.now();
			loadError = null;
			if (fetchHistory) {
				historyPoints = sample.points;
				historyTimeframe = selectedTimeframe;
				historyUpdatedAt = Date.now();
				chartError = sample.chartError;
			}
		} catch (e) {
			if (mounted && version === refreshVersion)
				loadError = e instanceof Error ? e.message : "โหลดสถานะเครื่องไม่สำเร็จ";
		} finally {
			window.clearTimeout(timeout);
			if (version === refreshVersion) {
				loading = false;
				refreshing = false;
				refreshController = null;
			}
		}
	}

	async function refreshIp() {
		if (!mounted || !ready || document.hidden) return;
		try {
			const response = await fetch(`/api/instance-ip?instanceId=${encodeURIComponent(item.id)}`, {
				cache: "no-store",
			});
			const data = await response.json();
			if (response.ok && typeof data.ip === "string" && data.ip) liveIp = data.ip;
		} catch {
			// Keep the last known address when Proxmox or the guest agent is unavailable.
		}
	}

	onMount(() => {
		mounted = true;
		liveIp = item.IP ?? "";
		livePaused = document.hidden;
		if (ready) {
			void refresh();
			void refreshIp();
		} else loading = false;
		const timer = window.setInterval(() => {
			void refresh();
		}, METRICS_POLL_MS);
		function visibilityChanged() {
			livePaused = document.hidden;
			if (document.hidden) {
				refreshVersion++;
				refreshController?.abort();
				refreshController = null;
				refreshing = false;
				previousSample = null;
			} else void refresh(true);
		}
		document.addEventListener("visibilitychange", visibilityChanged);
		return () => {
			mounted = false;
			refreshVersion++;
			refreshController?.abort();
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", visibilityChanged);
		};
	});

	async function pollTask(upid: string) {
		for (let attempt = 0; attempt < 60; attempt++) {
			await new Promise((resolve) => setTimeout(resolve, 2000));
			const response = await fetch(
				`/api/instance-power/task?instanceId=${encodeURIComponent(item.id)}&upid=${encodeURIComponent(upid)}`,
			);
			const data = await response.json().catch(() => null);
			if (!response.ok) {
				const info = extractErrorInfo(data, "ตรวจงานใน Proxmox ไม่สำเร็จ");
				throw new Error(info.requestId ? `${info.message} (${info.requestId})` : info.message);
			}
			if (data.status === "stopped") {
				if (data.exitstatus !== "OK") throw new Error(`Proxmox: ${data.exitstatus || "คำสั่งล้มเหลว"}`);
				return;
			}
		}
		throw new Error("คำสั่งใช้เวลานานเกินไป กรุณารีเฟรชสถานะก่อนลองอีกครั้ง");
	}

	async function copyText(value: string, label: string) {
		try {
			await navigator.clipboard.writeText(value);
			toast.success(`คัดลอก ${label} แล้ว`);
		} catch {
			toast.error(`ไม่สามารถคัดลอก ${label} ได้`);
		}
	}

	async function power(action: PowerAction) {
		const prompts: Partial<Record<PowerAction, string>> = {
			shutdown: "ปิดเครื่องอย่างปลอดภัย? งานที่กำลังทำอาจหยุดลง",
			reboot: "รีบูตเครื่อง? การเชื่อมต่อจะถูกตัดชั่วคราว",
			stop: "บังคับหยุดเครื่องทันที? ข้อมูลที่ยังไม่บันทึกอาจสูญหาย",
			reset: "บังคับรีเซ็ต VM ทันที? ข้อมูลที่ยังไม่บันทึกอาจสูญหาย",
			suspend: "พักการทำงานของ VM?",
			hibernate: "Hibernate VM ลงดิสก์? ต้องมีพื้นที่เก็บสถานะเพียงพอและการเชื่อมต่อจะถูกตัด",
		};
		if (prompts[action] && !window.confirm(prompts[action])) return;
		actionLoading = action;
		actionError = null;
		try {
			const response = await fetch("/api/instance-power", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ instanceId: item.id, action }),
			});
			const data = await response.json().catch(() => null);
			if (!response.ok) {
				const info = extractErrorInfo(data, "ส่งคำสั่งไม่สำเร็จ");
				throw new Error(info.requestId ? `${info.message} (${info.requestId})` : info.message);
			}
			if (data.upid) await pollTask(data.upid);
			toast.success(`ดำเนินการ ${action} สำเร็จ`);
		} catch (e) {
			actionError = e instanceof Error ? e.message : "ส่งคำสั่งไม่สำเร็จ";
			toast.error(actionError);
		} finally {
			actionLoading = null;
			await refresh(true);
		}
	}

	let ports = $derived(
		(item.ports ?? "")
			.split(",")
			.map((part) => part.trim())
			.filter(Boolean),
	);
</script>

<Dialog.Root
	open={true}
	onOpenChange={(open) => {
		if (!open) onClose();
	}}
>
	<Dialog.Content
		showCloseButton={false}
		class="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] gap-5 overflow-x-hidden overflow-y-auto p-4 sm:max-h-[92vh] sm:w-[min(96vw,1120px)] sm:max-w-[1120px] sm:p-6"
	>
		<Dialog.Header class="relative pr-10">
			<div class="flex flex-wrap items-start justify-between gap-3 pr-8">
				<div>
					<Dialog.Title class="font-mono text-xl break-all">{item.hostname}</Dialog.Title>
					<Dialog.Description class="mt-1">
						{vm ? "Virtual Machine" : "Container"}{ready
							? ` · VMID ${item.vmid} · ${metrics?.node ?? item.node ?? "—"}`
							: item.status === "deleted"
								? " · ลบแล้ว"
								: " · รอดำเนินการ"}
					</Dialog.Description>
				</div>
				<Button variant="ghost" size="icon-sm" class="absolute top-0 right-0" onclick={onClose} aria-label="ปิดรายละเอียด">
					<X />
				</Button>
				<Badge variant={running ? "default" : "secondary"}>
					{ready ? (loading ? "กำลังโหลด" : paused ? "paused" : metrics?.status ?? "unknown") : item.status}
				</Badge>
			</div>
		</Dialog.Header>

		<InstancePowerToolbar
			{ready}
			{vm}
			{running}
			{paused}
			{metrics}
			{refreshing}
			{actionLoading}
			{actionError}
			{loadError}
			onConsole={() => onConsole(item)}
			onSsh={() => onSsh(item)}
			onPower={power}
			onRefresh={() => refresh(true)}
		/>

		<InstanceMetricsGrid
			{loading}
			{metrics}
			{vm}
			specCpu={item.specs.cpu}
			{latest}
			{chartPoints}
			bind:timeframe
			{livePaused}
			{loadError}
			{updatedLabel}
			{chartError}
			{bytes}
			{uptime}
			onTimeframeChange={() => refresh(true)}
		/>

		<section class="space-y-4 border-t border-border pt-4" aria-label="รายละเอียดคำขอ">
			<h3 class="text-sm font-semibold">รายละเอียดคำขอ</h3>
			{#if item.status === "deleted"}
				<p class="rounded-lg border border-border bg-muted/40 p-3 text-sm">
					เครื่องนี้ถูกลบแล้ว เก็บรายการไว้เป็นประวัติ{item.datedelete
						? ` · วันที่ลบ ${new Date(item.datedelete).toLocaleString("th-TH-u-ca-gregory", {
								timeZone: "Asia/Bangkok",
								year: "numeric",
								month: "short",
								day: "numeric",
								hour: "2-digit",
								minute: "2-digit",
								second: "2-digit",
							})} (เวลาไทย)`
						: ""}
				</p>
			{/if}
			{#if item.admin_reply}
				<div class="rounded-lg border border-border bg-muted/40 p-3">
					<p class="text-xs font-semibold text-primary">ข้อความจากแอดมิน</p>
					<p class="mt-1 text-sm whitespace-pre-wrap">{item.admin_reply}</p>
				</div>
			{/if}
			<div class="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
				<div>
					<p class="text-xs text-muted-foreground">Network</p>
					<div class="flex flex-wrap items-center gap-1.5">
						<span>{item.network_type} · {item.dns_name || "ไม่มี DNS"}</span>
						{#if item.dns_name}
							<button
								type="button"
								onclick={() => copyText(item.dns_name!, "DNS")}
								class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
								aria-label="คัดลอก DNS"
							>
								<Copy class="size-3" />
							</button>
						{/if}
					</div>
					{#if liveIp}
						<div class="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
							<span class="font-mono">IP {liveIp}</span>
							<button
								type="button"
								onclick={() => copyText(liveIp, "IP Address")}
								class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
								aria-label="คัดลอก IP Address"
							>
								<Copy class="size-3" />
							</button>
						</div>
					{/if}
				</div>
				<div>
					<p class="text-xs text-muted-foreground">Open ports</p>
					<p>{ports.join(", ") || "—"}</p>
				</div>
				<div>
					<p class="text-xs text-muted-foreground">Group</p>
					<p>{passionGroupName(item)}</p>
				</div>
			</div>
			<div>
				<p class="text-xs text-muted-foreground">Purpose notes</p>
				<p class="mt-1 text-sm whitespace-pre-wrap">{item.purpose_notes || "—"}</p>
			</div>
			<OwnerManager {item} {userId} {form} />
			{#if item.status === "pending"}
				<div class="flex flex-wrap gap-2">
					<Button href={`/request?edit=${item.id}`} variant="outline" size="sm">แก้คำขอ</Button>
					<form
						method="POST"
						action="?/cancel"
						use:enhance={({ cancel }) => {
							if (!window.confirm("ยกเลิกคำขอนี้?")) {
								cancel();
								return;
							}
							return async ({ result, update }) => {
								if (result.type === "success") {
									toast.success("ยกเลิกคำขอเรียบร้อยแล้ว");
									onClose();
								} else if (result.type === "failure") {
									toast.error(extractErrorMessage(result.data, "ไม่สามารถยกเลิกคำขอได้"));
								} else if (result.type === "error") {
									toast.error("ไม่สามารถยกเลิกคำขอได้");
								}
								await update();
							};
						}}
					>
						<input type="hidden" name="id" value={item.id} />
						<Button type="submit" variant="outline" size="sm" class="text-destructive">ยกเลิกคำขอ</Button>
					</form>
				</div>
			{/if}
		</section>
	</Dialog.Content>
</Dialog.Root>
