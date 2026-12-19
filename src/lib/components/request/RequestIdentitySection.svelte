<script lang="ts">
	import * as Field from "#lib/components/ui/field";
	import * as Select from "#lib/components/ui/select";
	import * as ToggleGroup from "#lib/components/ui/toggle-group";
	import { Input } from "#lib/components/ui/input";
	import { Textarea } from "#lib/components/ui/textarea";

	let {
		email,
		passionGroups,
		passion_group = $bindable(""),
		ownerEmails = $bindable(""),
		type = $bindable<"vm" | "container">("vm"),
		errors,
	}: {
		email: string;
		passionGroups: Array<{ id: string; name: string }>;
		passion_group: string;
		ownerEmails: string;
		type: "vm" | "container";
		errors: Record<string, string>;
	} = $props();

	const passionGroupLabel = $derived(
		passionGroups.find((g) => g.id === passion_group)?.name ?? "— pick a group —",
	);
</script>

<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
	<Field.Field>
		<Field.FieldLabel
			for="creator-email"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			Creator
		</Field.FieldLabel>
		<Input
			id="creator-email"
			type="email"
			value={email}
			disabled
			class="font-mono"
		/>
	</Field.Field>
	<Field.Field data-invalid={!!errors.passion_group}>
		<Field.FieldLabel
			for="passion_group"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			Passion Group
		</Field.FieldLabel>
		<Select.Root
			type="single"
			bind:value={passion_group}
			name="passion_group"
			required
		>
			<Select.Trigger
				id="passion_group"
				class="w-full font-mono"
				aria-invalid={!!errors.passion_group}
			>
				{passionGroupLabel}
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each passionGroups as group (group.id)}
						<Select.Item value={group.id} label={group.name}>
							{group.name}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
		{#if errors.passion_group}
			<Field.FieldError>{errors.passion_group}</Field.FieldError>
		{/if}
	</Field.Field>
</div>

<Field.Field data-invalid={!!errors.owner_emails}>
	<Field.FieldLabel for="owner_emails">Co-owner emails (optional)</Field.FieldLabel>
	<Textarea
		id="owner_emails"
		name="owner_emails"
		bind:value={ownerEmails}
		rows={2}
		placeholder="name@example.com, teammate@example.com"
		aria-invalid={!!errors.owner_emails}
	/>
	<Field.FieldDescription>
		Separate emails with commas. You can change co-owners later on the status page.
	</Field.FieldDescription>
	{#if errors.owner_emails}
		<Field.FieldError>{errors.owner_emails}</Field.FieldError>
	{/if}
</Field.Field>

<Field.FieldSet>
	<Field.FieldLegend
		variant="label"
		class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
	>
		Environment Type
	</Field.FieldLegend>
	<ToggleGroup.Root
		type="single"
		variant="outline"
		value={type}
		onValueChange={(v) => {
			if (v) type = v as "vm" | "container";
		}}
		class="max-w-xs"
	>
		<ToggleGroup.Item value="vm" class="flex-1 font-mono text-xs">
			Virtual Machine
		</ToggleGroup.Item>
		<ToggleGroup.Item value="container" class="flex-1 font-mono text-xs">
			Container
		</ToggleGroup.Item>
	</ToggleGroup.Root>
	<!-- Buttons don't submit values, so the toggle state rides on a hidden input. -->
	<input type="hidden" name="type" value={type} />
</Field.FieldSet>
