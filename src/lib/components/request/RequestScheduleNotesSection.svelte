<script lang="ts">
	import * as Field from "#lib/components/ui/field";
	import { Input } from "#lib/components/ui/input";
	import { Textarea } from "#lib/components/ui/textarea";
	import { Separator } from "#lib/components/ui/separator";

	let {
		start_date = $bindable(""),
		end_date = $bindable(""),
		purpose_notes = $bindable(""),
		errors,
	}: {
		start_date: string;
		end_date: string;
		purpose_notes: string;
		errors: Record<string, string>;
	} = $props();
</script>

<div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
	<Field.Field data-invalid={!!errors.start_date}>
		<Field.FieldLabel
			for="start_date"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			Start Date <span class="text-muted-foreground">(วันเริ่มใช้)</span>
		</Field.FieldLabel>
		<Input
			id="start_date"
			type="date"
			name="start_date"
			bind:value={start_date}
			class="font-mono"
			aria-invalid={!!errors.start_date}
			required
		/>
		{#if errors.start_date}
			<Field.FieldError>{errors.start_date}</Field.FieldError>
		{/if}
	</Field.Field>
	<Field.Field data-invalid={!!errors.end_date}>
		<Field.FieldLabel
			for="end_date"
			class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
		>
			End Date <span class="text-muted-foreground">(วันสิ้นสุด)</span>
		</Field.FieldLabel>
		<Input
			id="end_date"
			type="date"
			name="end_date"
			bind:value={end_date}
			class="font-mono font-bold text-primary"
			aria-invalid={!!errors.end_date}
			required
		/>
		{#if errors.end_date}
			<Field.FieldError>{errors.end_date}</Field.FieldError>
		{/if}
	</Field.Field>
</div>

<Separator />

<Field.Field data-invalid={!!errors.purpose_notes}>
	<Field.FieldLabel
		for="purpose_notes"
		class="font-mono text-xs tracking-wider text-foreground/70 uppercase"
	>
		Purpose / Notes <span class="text-muted-foreground">(อธิบายวัตถุประสงค์เพิ่มเติม)</span>
	</Field.FieldLabel>
	<Textarea
		id="purpose_notes"
		name="purpose_notes"
		bind:value={purpose_notes}
		rows={3}
		class="font-mono text-foreground/70"
		placeholder="ระบุเหตุผลในการขอใช้เครื่อง เช่น ใช้เป็น API Gateway สเปคสำหรับโปรเจกต์ AuthWeb คอนฟิก VLAN 10..."
		aria-invalid={!!errors.purpose_notes}
		required
	></Textarea>
	{#if errors.purpose_notes}
		<Field.FieldError>{errors.purpose_notes}</Field.FieldError>
	{/if}
</Field.Field>
