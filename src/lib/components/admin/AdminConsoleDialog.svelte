<script lang="ts">
	import type { LeaseInstance } from "#lib/types";
	import {
		SshSessions,
		ProxmoxTerminal,
		ProxmoxVnc,
	} from "#lib/components/status";
	import * as Dialog from "#lib/components/ui/dialog";
	import { Button } from "#lib/components/ui/button";
	import { Terminal } from "@lucide/svelte";

	let {
		consoleTarget,
		terminalType,
		consoleLoading,
		consoleError,
		consoleWsUrl,
		consoleType,
		consolePassword,
		consoleTicket,
		consoleUser,
		onClose,
		onRetry,
	}: {
		consoleTarget: LeaseInstance | null;
		terminalType: "console" | "ssh" | null;
		consoleLoading: boolean;
		consoleError: string | null;
		consoleWsUrl: string | null;
		consoleType: "terminal" | "vnc" | null;
		consolePassword: string | null;
		consoleTicket: string | null;
		consoleUser: string | null;
		onClose: () => void;
		onRetry: (item: LeaseInstance) => void;
	} = $props();
</script>

<Dialog.Root
	open={Boolean(consoleTarget && terminalType)}
	onOpenChange={(o: boolean) => {
		if (!o) onClose();
	}}
>
	<Dialog.Content
		class="flex h-[calc(100dvh-1rem)] !w-[calc(100vw-1rem)] !max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:h-[92vh] sm:!w-[96vw] sm:!max-w-[96vw]"
	>
		<Dialog.Header class="flex-row items-center justify-between border-b border-border bg-muted px-4 py-3 sm:px-6">
			<div class="flex items-center gap-2.5">
				<Terminal class="h-4 w-4 animate-pulse text-primary" />
				<div class="min-w-0">
					<Dialog.Title class="truncate font-mono text-sm font-semibold text-foreground">
						{consoleTarget?.hostname}
						{terminalType === "ssh" ? "SSH Terminal" : "Console"}
					</Dialog.Title>
					<Dialog.Description class="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
						NODE: {consoleTarget?.node} · VMID: {consoleTarget?.vmid} · TYPE: {consoleTarget?.type}
					</Dialog.Description>
				</div>
			</div>
		</Dialog.Header>

		<div class="relative flex min-h-0 flex-1 items-center justify-center bg-background p-1">
			{#if terminalType === "ssh" && consoleTarget}
				<SshSessions
					instanceId={consoleTarget.id}
					defaultHost={consoleTarget.dns_name || consoleTarget.hostname}
					defaultIP={consoleTarget.IP}
					defaultUsername="root"
				/>
			{:else if consoleLoading}
				<div role="status" aria-label="กำลังเชื่อมต่อ Console" class="w-full max-w-2xl space-y-3 p-8 animate-pulse">
					<div class="h-4 w-48 rounded bg-muted"></div>
					<div class="h-3.5 w-full rounded bg-muted/70"></div>
					<div class="h-3.5 w-5/6 rounded bg-muted/60"></div>
					<div class="h-3.5 w-2/3 rounded bg-muted/50"></div>
				</div>
			{:else if consoleError}
				<div class="flex max-w-md flex-col gap-4 p-8 text-center">
					<p class="text-sm font-medium text-destructive">{consoleError}</p>
					<p class="font-mono text-xs leading-relaxed text-muted-foreground">
						Failed to establish connection to the Proxmox console. Please make
						sure the instance is running and the hypervisor is online.
					</p>
					<div class="flex justify-center gap-2 pt-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							onclick={() => onRetry(consoleTarget!)}
							class="font-mono"
						>
							Retry
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onclick={onClose}
							class="font-mono"
						>
							Close
						</Button>
					</div>
				</div>
			{:else if consoleWsUrl && consoleType === "vnc" && consolePassword}
				<ProxmoxVnc wsUrl={consoleWsUrl} password={consolePassword} onRetry={() => onRetry(consoleTarget!)} />
			{:else if consoleWsUrl && consoleType === "terminal" && consoleTicket && consoleUser}
				<ProxmoxTerminal
					wsUrl={consoleWsUrl}
					ticket={consoleTicket}
					user={consoleUser}
				/>
			{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>
