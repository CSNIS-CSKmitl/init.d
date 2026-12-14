<script lang="ts">
	import { page } from "$app/state";
	import { extractErrorInfo } from "$lib/error";
	import { toast } from "$lib/toast";
	import { Button } from "$lib/components/ui/button";
	import * as Card from "$lib/components/ui/card";
	import { Badge } from "$lib/components/ui/badge";
	import { AlertTriangle, ArrowLeft, Copy, Home, RotateCcw } from "@lucide/svelte";

	const status = $derived(page.status || 500);
	const errorInfo = $derived(
		extractErrorInfo(
			page.error,
			status === 404
				? "ไม่พบหน้าที่ต้องการ หรือทรัพยากรนี้อาจถูกย้ายไปแล้ว"
				: "เกิดข้อผิดพลาดในการประมวลผลคำขอ กรุณาลองใหม่อีกครั้ง",
		),
	);
	const errorCode = $derived(
		errorInfo.code ?? (status === 404 ? "NOT_FOUND" : status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR"),
	);
	const heading = $derived(
		status === 404
			? "Page not found"
			: status === 403
				? "Access denied"
				: status === 401
					? "Authentication required"
					: "Something went wrong",
	);

	async function copyRequestId() {
		if (!errorInfo.requestId) return;
		try {
			await navigator.clipboard.writeText(errorInfo.requestId);
			toast.success("คัดลอก Request ID แล้ว");
		} catch (err) {
			console.warn("[+error.svelte] Failed to copy requestId:", err);
			toast.error("ไม่สามารถคัดลอก Request ID ได้");
		}
	}

	function goBack() {
		if (typeof window !== "undefined" && window.history.length > 1) {
			window.history.back();
		} else if (typeof window !== "undefined") {
			window.location.assign("/");
		}
	}

	function retry() {
		if (typeof window !== "undefined") {
			window.location.reload();
		}
	}
</script>

<svelte:head>
	<title>{status} — {heading} · init.d</title>
</svelte:head>

<div class="mx-auto flex max-w-xl flex-col py-12 sm:py-16">
	<header class="mb-6">
		<p class="font-mono text-xs uppercase tracking-[0.2em] text-primary">
			// error {status}
		</p>
		<h1 class="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
			{heading}
		</h1>
	</header>

	<Card.Root class="border-border bg-card shadow-sm">
		<Card.Header class="flex flex-row items-start justify-between gap-4 border-b border-border/70 pb-4">
			<div class="flex items-center gap-3">
				<div class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
					<AlertTriangle class="size-5" aria-hidden="true" />
				</div>
				<div>
					<div class="font-mono text-xs uppercase tracking-wider text-muted-foreground">
						HTTP {status}
					</div>
					<div class="mt-0.5 font-mono text-sm font-semibold text-foreground">
						{errorCode}
					</div>
				</div>
			</div>
			<Badge variant="outline" class="border-destructive/30 bg-destructive/10 font-mono text-[11px] text-destructive">
				{status}
			</Badge>
		</Card.Header>

		<Card.Content class="space-y-4 pt-5">
			<p class="text-sm leading-relaxed text-foreground/90">
				{errorInfo.message}
			</p>

			{#if errorInfo.requestId}
				<div class="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2">
					<div class="min-w-0">
						<span class="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
							Request ID
						</span>
						<code class="block truncate font-mono text-xs text-foreground">
							{errorInfo.requestId}
						</code>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onclick={copyRequestId}
						class="h-7 shrink-0 gap-1.5 px-2 font-mono text-xs"
					>
						<Copy class="size-3.5" aria-hidden="true" />
						<span>Copy</span>
					</Button>
				</div>
			{/if}
		</Card.Content>

		<Card.Footer class="flex flex-wrap items-center gap-2.5 border-t border-border/70 pt-4">
			<Button href="/" size="sm" class="font-mono text-xs">
				<Home class="size-3.5" aria-hidden="true" />
				<span>Home</span>
			</Button>
			<Button type="button" variant="outline" size="sm" onclick={goBack} class="font-mono text-xs">
				<ArrowLeft class="size-3.5" aria-hidden="true" />
				<span>Back</span>
			</Button>
			<Button type="button" variant="outline" size="sm" onclick={retry} class="font-mono text-xs">
				<RotateCcw class="size-3.5" aria-hidden="true" />
				<span>Retry</span>
			</Button>
		</Card.Footer>
	</Card.Root>
</div>
