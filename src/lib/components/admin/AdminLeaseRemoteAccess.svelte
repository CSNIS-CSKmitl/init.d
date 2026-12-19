<script lang="ts">
	import type { LeaseInstance } from "#lib/types";
	import { Button } from "#lib/components/ui/button";
	import { MonitorPlay, SquareTerminal } from "@lucide/svelte";

	let {
		item,
		onOpenDashboard,
		onOpenConsole,
		onOpenSsh,
	}: {
		item: LeaseInstance;
		onOpenDashboard: (item: LeaseInstance) => void;
		onOpenConsole: (item: LeaseInstance) => void;
		onOpenSsh: (item: LeaseInstance) => void;
	} = $props();
</script>

<section class="flex flex-col gap-2">
	<h3 class="font-mono text-xs font-bold text-foreground uppercase">Remote access</h3>
	<div class="flex min-w-0 flex-col gap-2 sm:flex-row">
		<Button type="button" variant="outline" onclick={() => onOpenDashboard(item)} class="min-w-0 flex-1 justify-start font-mono">
			<MonitorPlay data-icon="inline-start" />
			<span class="truncate text-left">ดูสถานะเครื่อง</span>
		</Button>
		<Button type="button" onclick={() => onOpenConsole(item)} class="min-w-0 flex-1 justify-start font-mono">
			<MonitorPlay data-icon="inline-start" />
			<span class="min-w-0 truncate text-left">
				<span>Console</span>
			</span>
		</Button>
		<Button type="button" variant="outline" onclick={() => onOpenSsh(item)} class="min-w-0 flex-1 justify-start font-mono">
			<SquareTerminal data-icon="inline-start" />
			<span class="min-w-0 truncate text-left">
				<span>SSH</span>
			</span>
		</Button>
	</div>
</section>
