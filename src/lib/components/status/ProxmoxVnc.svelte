<script lang="ts">
	import { onMount } from 'svelte';
	import type RFB from '@novnc/novnc';
	import { Button } from '$lib/components/ui/button';

	let { wsUrl, password, onRetry }: { wsUrl: string; password: string; onRetry: () => void } = $props();
	let screen: HTMLDivElement;
	let client: RFB | undefined;
	let connectionState = $state<'connecting' | 'connected' | 'disconnected'>('connecting');
	let error = $state<string | null>(null);

	onMount(() => {
		let disposed = false;
		void import('@novnc/novnc').then(({ default: RFBClient }) => {
			if (disposed) return;
			const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
			client = new RFBClient(screen, `${protocol}//${location.host}${wsUrl}`, {
				credentials: { password }
			});
			client.scaleViewport = true;
			client.clipViewport = true;
			client.addEventListener('connect', () => {
				connectionState = 'connected';
				error = null;
			});
			client.addEventListener('credentialsrequired', () => {
				client?.sendCredentials({ password });
			});
			client.addEventListener('securityfailure', (event) => {
				error = event.detail?.reason || 'VNC authentication failed.';
			});
			client.addEventListener('disconnect', (event) => {
				if (disposed) return;
				connectionState = 'disconnected';
				error ||= event.detail?.clean ? 'VNC session ended.' : 'VNC connection was lost.';
			});
		}).catch(() => {
			if (!disposed) {
				connectionState = 'disconnected';
				error = 'Could not load the VNC viewer.';
			}
		});
		return () => {
			disposed = true;
			client?.disconnect();
		};
	});
</script>

<div class="flex h-full w-full min-h-0 flex-col bg-background">
	<div class="flex shrink-0 items-center justify-between gap-3 border-b border-border px-3 py-2 font-mono text-xs text-muted-foreground">
		<span>VM graphical console · {connectionState}</span>
		{#if connectionState === 'connected'}
			<Button type="button" variant="outline" size="xs" onclick={() => client?.sendCtrlAltDel()}>
				Ctrl+Alt+Del
			</Button>
		{/if}
	</div>
	<div class="relative min-h-0 flex-1">
		<div bind:this={screen} class="h-full w-full overflow-hidden"></div>
		{#if connectionState !== 'connected'}
			<div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/85 p-6 text-center text-sm text-foreground">
				{#if connectionState === 'connecting' && !error}
					<div role="status" aria-label="กำลังเชื่อมต่อหน้าจอ VM" class="w-full max-w-md space-y-3 animate-pulse">
						<div class="mx-auto h-4 w-44 rounded bg-muted"></div>
						<div class="h-40 w-full rounded-lg border border-border bg-muted/50"></div>
					</div>
				{:else}
					<p>{error || 'VNC session ended.'}</p>
				{/if}
				{#if connectionState === 'disconnected'}
					<Button type="button" variant="outline" size="sm" onclick={onRetry}>Reconnect</Button>
				{/if}
			</div>
		{/if}
	</div>
</div>
