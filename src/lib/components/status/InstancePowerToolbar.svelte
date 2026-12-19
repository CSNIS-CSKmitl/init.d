<script lang="ts">
	import type { InstanceMetrics } from "#lib/types";
	import { Button } from "#lib/components/ui/button";
	import { Spinner } from "#lib/components/ui/spinner";
	import {
		RefreshCw,
		Terminal,
		Power,
		RotateCw,
		Pause,
		Play,
		Square,
		Monitor,
	} from "@lucide/svelte";

	export type PowerAction =
		| "start"
		| "shutdown"
		| "reboot"
		| "stop"
		| "reset"
		| "suspend"
		| "resume"
		| "hibernate";

	let {
		ready,
		vm,
		running,
		paused,
		metrics,
		refreshing,
		actionLoading,
		actionError,
		loadError,
		onConsole,
		onSsh,
		onPower,
		onRefresh,
	}: {
		ready: boolean;
		vm: boolean;
		running: boolean;
		paused: boolean;
		metrics: InstanceMetrics | null;
		refreshing: boolean;
		actionLoading: PowerAction | null;
		actionError: string | null;
		loadError: string | null;
		onConsole: () => void;
		onSsh: () => void;
		onPower: (action: PowerAction) => void;
		onRefresh: () => void;
	} = $props();
</script>

{#if ready}
	<div class="flex flex-wrap gap-2 border-b border-border pb-4">
		<Button size="sm" onclick={onConsole} disabled={!!metrics && (!running || paused)}>
			<Monitor class="size-4" /> Console
		</Button>
		<Button size="sm" variant="outline" onclick={onSsh} disabled={!!metrics && (!running || paused)}>
			<Terminal class="size-4" /> SSH
		</Button>
		<div class="mx-1 hidden w-px bg-border sm:block"></div>
		{#if metrics}
			{#if metrics.status === "stopped"}
				<Button size="sm" variant="outline" onclick={() => onPower("start")} disabled={!!actionLoading}>
					<Power class="size-4" /> Start
				</Button>
			{:else if paused}
				<Button size="sm" variant="outline" onclick={() => onPower("resume")} disabled={!!actionLoading}>
					<Play class="size-4" /> Resume
				</Button>
			{:else if running}
				<Button size="sm" variant="outline" onclick={() => onPower("shutdown")} disabled={!!actionLoading}>
					<Power class="size-4" /> Shutdown
				</Button>
				<Button size="sm" variant="outline" onclick={() => onPower("reboot")} disabled={!!actionLoading}>
					<RotateCw class="size-4" /> Reboot
				</Button>
				{#if vm}
					<Button size="sm" variant="outline" onclick={() => onPower("suspend")} disabled={!!actionLoading}>
						<Pause class="size-4" /> Pause
					</Button>
					<Button size="sm" variant="outline" onclick={() => onPower("hibernate")} disabled={!!actionLoading}>
						<Pause class="size-4" /> Hibernate
					</Button>
				{/if}
				<Button size="sm" variant="outline" onclick={() => onPower("stop")} disabled={!!actionLoading} class="text-destructive">
					<Square class="size-4" /> Force Stop
				</Button>
				{#if vm}
					<Button size="sm" variant="outline" onclick={() => onPower("reset")} disabled={!!actionLoading} class="text-destructive">
						<RotateCw class="size-4" /> Reset
					</Button>
				{/if}
			{/if}
		{/if}
		<Button size="sm" variant="ghost" onclick={onRefresh} disabled={refreshing || !!actionLoading} aria-label="รีเฟรชสถานะ">
			<RefreshCw class={refreshing ? "size-4 animate-spin" : "size-4"} />
		</Button>
	</div>
{/if}

{#if actionLoading}
	<p class="flex items-center gap-2 text-xs text-primary" role="status">
		<Spinner class="size-4" /> กำลังทำคำสั่ง {actionLoading}…
	</p>
{/if}
{#if actionError}<p class="text-sm text-destructive" role="alert">{actionError}</p>{/if}
{#if loadError}<p class="text-sm text-destructive" role="alert">{loadError}</p>{/if}
