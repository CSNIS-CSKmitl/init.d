<script lang="ts">
	import * as Field from "#lib/components/ui/field";
	import { Input } from "#lib/components/ui/input";

	let {
		hostname = $bindable(""),
		os_template = $bindable("ubuntu-24.04"),
		cpu = $bindable(2),
		ram = $bindable(4),
		disk = $bindable(20),
		errors,
	}: {
		hostname: string;
		os_template: string;
		cpu: number;
		ram: number;
		disk: number;
		errors: Record<string, string>;
	} = $props();
</script>

<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
	<Field.Field data-invalid={!!errors.hostname}>
		<Field.FieldLabel
			for="hostname"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			Hostname
		</Field.FieldLabel>
		<Input
			id="hostname"
			type="text"
			name="hostname"
			bind:value={hostname}
			class="font-mono"
			placeholder="web-01"
			pattern="[a-z0-9-]+"
			aria-invalid={!!errors.hostname}
			required
		/>
		{#if errors.hostname}
			<Field.FieldError>{errors.hostname}</Field.FieldError>
		{/if}
	</Field.Field>
	<Field.Field data-invalid={!!errors.os_template}>
		<Field.FieldLabel
			for="os_template"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			OS Template
		</Field.FieldLabel>
		<Input
			id="os_template"
			type="text"
			name="os_template"
			bind:value={os_template}
			class="font-mono"
			placeholder="e.g. ubuntu-24.04"
			aria-invalid={!!errors.os_template}
			required
		/>
		{#if errors.os_template}
			<Field.FieldError>{errors.os_template}</Field.FieldError>
		{/if}
	</Field.Field>
</div>

<Field.FieldGroup class="gap-5">
	<Field.Field>
		<div class="flex items-center justify-between gap-2">
			<Field.FieldLabel class="font-mono text-xs text-muted-foreground">
				CPU Cores
			</Field.FieldLabel>
			<div class="flex items-center gap-1.5">
				<Input
					type="number"
					min="1"
					max="32"
					bind:value={cpu}
					class="h-7 w-16 px-1.5 py-0.5 text-right font-mono text-xs font-bold text-primary"
				/>
				<span class="font-mono text-xs font-bold text-primary">Cores</span>
			</div>
		</div>
		<input
			type="range"
			name="cpu"
			min="1"
			max="16"
			bind:value={cpu}
			style="accent-color: var(--primary)"
			class="h-1.5 w-full cursor-pointer rounded-lg bg-muted"
			required
		/>
	</Field.Field>
	<Field.Field>
		<div class="flex items-center justify-between gap-2">
			<Field.FieldLabel class="font-mono text-xs text-muted-foreground">
				Memory (RAM)
			</Field.FieldLabel>
			<div class="flex items-center gap-1.5">
				<Input
					type="number"
					min="1"
					max="16"
					bind:value={ram}
					class="h-7 w-16 px-1.5 py-0.5 text-right font-mono text-xs font-bold text-primary"
				/>
				<span class="font-mono text-xs font-bold text-primary">GB</span>
			</div>
		</div>
		<input
			type="range"
			name="ram"
			min="1"
			max="24"
			bind:value={ram}
			style="accent-color: var(--primary)"
			class="h-1.5 w-full cursor-pointer rounded-lg bg-muted"
			required
		/>
	</Field.Field>
	<Field.Field>
		<div class="flex items-center justify-between gap-2">
			<Field.FieldLabel class="font-mono text-xs text-muted-foreground">
				Storage (Disk)
			</Field.FieldLabel>
			<div class="flex items-center gap-1.5">
				<Input
					type="number"
					min="1"
					max="16384"
					bind:value={disk}
					class="h-7 w-20 px-1.5 py-0.5 text-right font-mono text-xs font-bold text-primary"
				/>
				<span class="font-mono text-xs font-bold text-primary">GB</span>
			</div>
		</div>
		<input
			type="range"
			name="disk"
			min="1"
			max="1000"
			bind:value={disk}
			style="accent-color: var(--primary)"
			class="h-1.5 w-full cursor-pointer rounded-lg bg-muted"
			required
		/>
	</Field.Field>
</Field.FieldGroup>
