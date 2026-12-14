<div role="status" aria-label="กำลังโหลดสถิติ" class="flex flex-col gap-3">
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
		{#each Array(6) as _, idx (idx)}
			<div class="animate-pulse space-y-2 rounded-lg border border-border bg-card px-4 py-3">
				<div class="h-3 w-20 rounded bg-muted"></div>
				<div class="h-7 w-12 rounded bg-muted"></div>
			</div>
		{/each}
	</div>
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
		{#each Array(5) as _, idx (idx)}
			<div class="animate-pulse space-y-2 rounded-lg border border-border bg-card px-4 py-3">
				<div class="h-3 w-24 rounded bg-muted"></div>
				<div class="h-6 w-20 rounded bg-muted"></div>
			</div>
		{/each}
	</div>
	<div class="h-44 animate-pulse space-y-3 rounded-lg border border-border bg-card p-4">
		<div class="h-3.5 w-32 rounded bg-muted"></div>
		<div class="h-28 w-full rounded bg-muted/60"></div>
	</div>
</div>
