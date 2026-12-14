<script lang="ts">
	import * as Field from "$lib/components/ui/field";
	import * as ToggleGroup from "$lib/components/ui/toggle-group";
	import { Input } from "$lib/components/ui/input";
	import { Lock, Globe } from "@lucide/svelte";

	let {
		network_type = $bindable<"local" | "public">("local"),
		dnsPrefix = $bindable(""),
		dns_name,
		dnsSuffix,
		ports = $bindable(""),
		errors,
	}: {
		network_type: "local" | "public";
		dnsPrefix: string;
		dns_name: string;
		dnsSuffix: string;
		ports: string;
		errors: Record<string, string>;
	} = $props();
</script>

<Field.FieldSet>
	<Field.FieldLegend
		variant="label"
		class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
	>
		Network Access
	</Field.FieldLegend>
	<ToggleGroup.Root
		type="single"
		variant="outline"
		value={network_type}
		onValueChange={(v) => {
			if (v) network_type = v as "local" | "public";
		}}
		class="max-w-xs"
	>
		<ToggleGroup.Item value="local" class="flex-1 font-mono text-xs">
			<Lock data-icon="inline-start" />
			Local IP
		</ToggleGroup.Item>
		<ToggleGroup.Item value="public" class="flex-1 font-mono text-xs">
			<Globe data-icon="inline-start" />
			Public IP
		</ToggleGroup.Item>
	</ToggleGroup.Root>
	<input type="hidden" name="network_type" value={network_type} />
</Field.FieldSet>

<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
	<Field.Field>
		<Field.FieldLabel
			for="dns_prefix"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			DNS Request
		</Field.FieldLabel>
		<div class="relative">
			<Input
				id="dns_prefix"
				type="text"
				bind:value={dnsPrefix}
				class="pr-24 font-mono"
				placeholder="api-gateway-prod"
			/>
			<span
				class="pointer-events-none absolute top-1/2 right-3 max-w-[calc(100%-1rem)] -translate-y-1/2 truncate font-mono text-xs text-muted-foreground"
			>
				{dnsSuffix}
			</span>
		</div>
		<!-- Composed DNS rides on a hidden field -->
		<input type="hidden" name="dns_name" value={dns_name} />
	</Field.Field>
	<Field.Field data-invalid={!!errors.ports}>
		<Field.FieldLabel
			for="ports"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			Custom Open Ports
		</Field.FieldLabel>
		<Input
			id="ports"
			type="text"
			name="ports"
			bind:value={ports}
			class="font-mono"
			placeholder="e.g. 8080, 3000"
			aria-invalid={!!errors.ports}
		/>
		{#if errors.ports}
			<Field.FieldError>{errors.ports}</Field.FieldError>
		{/if}
	</Field.Field>
</div>
