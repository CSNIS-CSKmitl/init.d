<script lang="ts">
	import type { ActionData, PageData } from "./$types";
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import { toast } from "$lib/toast";
	import { extractErrorMessage } from "$lib/error";
	import {
		PresetCombobox,
		RequestSidebarPreview,
		RequestIdentitySection,
		RequestHardwareSection,
		RequestNetworkSection,
		RequestScheduleNotesSection,
	} from "$lib/components/request";
	import * as Field from "$lib/components/ui/field";
	import { Separator } from "$lib/components/ui/separator";

	let { data, form }: { data: PageData; form: ActionData } = $props();

	// Suffix shown next to the DNS prefix input. The full DNS is built
	// client-side and sent via a hidden input so the form payload still
	// matches the server's `dns_name` schema field.
	const DNS_SUFFIX = ".cskmitl.com";

	// Today / +30 days, in YYYY-MM-DD (the wire format <input type="date">
	// expects). Computed once so the form has sensible defaults instead
	// of starting empty.
	const today = new Date().toISOString().slice(0, 10);
	const inThirtyDays = new Date(Date.now() + 30 * 86_400_000)
		.toISOString()
		.slice(0, 10);

	// Live form state. Mirrors the rendered inputs so the preview pane
	// can re-derive on every keystroke. Initial values are seeded from the
	// server-side defaults. We use `untrack` because the form fields are
	// intentionally a one-time copy of `data.defaults`; the user's typing
	// should not be invalidated by reactive prop churn.
	let passion_group = $state<string>(
		untrack(() => (data.editRecord?.passion_group as string) ?? ""),
	);
	let type = $state<"vm" | "container">(
		untrack(() => data.editRecord?.type ?? data.defaults.type),
	);
	let hostname = $state(untrack(() => data.editRecord?.hostname ?? ""));
	let os_template = $state(
		untrack(() => data.editRecord?.os_template ?? "ubuntu-24.04"),
	);
	let cpu = $state(
		untrack(() => data.editRecord?.specs?.cpu ?? data.defaults.cpu),
	);
	let ram = $state(
		untrack(() => data.editRecord?.specs?.ram ?? data.defaults.ram),
	);
	let disk = $state(
		untrack(() => data.editRecord?.specs?.disk ?? data.defaults.disk),
	);
	let network_type = $state<"local" | "public">(
		untrack(
			() => data.editRecord?.network_type ?? data.defaults.network_type,
		),
	);
	let dnsPrefix = $state(
		untrack(() => {
			if (data.editRecord?.dns_name) {
				if (data.editRecord.dns_name.endsWith(DNS_SUFFIX)) {
					return data.editRecord.dns_name.slice(
						0,
						-DNS_SUFFIX.length,
					);
				}
				return data.editRecord.dns_name;
			}
			return "";
		}),
	);
	let ports = $state(untrack(() => data.editRecord?.ports ?? ""));
	let purpose_notes = $state(
		untrack(() => data.editRecord?.purpose_notes ?? ""),
	);
	let start_date = $state(
		untrack(() => {
			if (data.editRecord?.start_date) {
				return new Date(data.editRecord.start_date)
					.toISOString()
					.slice(0, 10);
			}
			return today;
		}),
	);
	let end_date = $state(
		untrack(() => {
			if (data.editRecord?.end_date) {
				return new Date(data.editRecord.end_date)
					.toISOString()
					.slice(0, 10);
			}
			return inThirtyDays;
		}),
	);
	let quantity = $state(
		untrack(() => data.editRecord?.quantity ?? data.defaults.quantity),
	);
	let ownerEmails = $state(
		untrack(
			() =>
				form?.values?.owner_emails ??
				data.editRecord?.owner_emails?.join(", ") ??
				"",
		),
	);

	let selectedPreset = $state("");
	let submitting = $state(false);

	// Apply a preset's defaults to the form. Slug is the key — `''` means
	// the user picked the blank option and we deliberately leave the
	// current values alone (no destructive clear).
	function applyPreset(slug: string) {
		selectedPreset = slug;
		if (!slug) return;

		const preset = data.presets.find((p) => p.slug === slug);
		if (!preset) return;

		// Fill the fields the preset defines. The user can still tweak
		// CPU/RAM/Disk/Network before submitting — the preset is just a
		// sensible starting point.
		hostname = preset.slug;
		type = preset.type;
		os_template = preset.os_template;
		cpu = preset.default_cpu;
		ram = preset.default_ram;
		disk = preset.default_disk;
		network_type = preset.default_network;
		if (preset.default_ports) ports = preset.default_ports;
		// Only pre-fill notes if the user hasn't already typed something.
		if (preset.description && !purpose_notes)
			purpose_notes = preset.description;
	}

	function handlePresetSelect(slug: string) {
		applyPreset(slug);
	}

	function handlePresetClear() {
		selectedPreset = "";
	}

	// Compose the full DNS for the hidden form field. If the user clears
	// the prefix, we send an empty string — the server treats empty DNS
	// as "no DNS requested".
	const dns_name = $derived(
		dnsPrefix.trim() ? `${dnsPrefix.trim()}${DNS_SUFFIX}` : "",
	);

	// If the server returned previous values (validation error), restore them.
	$effect(() => {
		const v = form?.values;
		if (!v) return;
		if (v.passion_group) passion_group = v.passion_group;
		if (v.type) type = v.type;
		if (v.hostname) hostname = v.hostname;
		if (v.os_template) os_template = v.os_template;
		if (v.specs?.cpu) cpu = v.specs.cpu;
		if (v.specs?.ram) ram = v.specs.ram;
		if (v.specs?.disk) disk = v.specs.disk;
		if (v.network_type) network_type = v.network_type;
		if (v.dns_name) {
			// Strip the suffix to restore just the editable prefix.
			if (v.dns_name.endsWith(DNS_SUFFIX)) {
				dnsPrefix = v.dns_name.slice(0, -DNS_SUFFIX.length);
			} else {
				dnsPrefix = v.dns_name;
			}
		}
		if (v.ports) ports = v.ports;
		if (v.purpose_notes) purpose_notes = v.purpose_notes;
		if (v.start_date) start_date = v.start_date;
		if (v.end_date) end_date = v.end_date;
		if (v.quantity) quantity = v.quantity;
	});

	// Derived values for the preview pane.
	const portsList = $derived(
		ports
			.split(",")
			.map((p) => p.trim())
			.filter(Boolean),
	);
	const errors = $derived<Record<string, string>>(form?.errors ?? {});

	const leaseDays = $derived.by(() => {
		if (!start_date || !end_date) return null;
		const ms =
			new Date(end_date).getTime() - new Date(start_date).getTime();
		return Math.max(0, Math.ceil(ms / 86_400_000));
	});

	const passionGroupName = $derived(
		data.passionGroups.find((g) => g.id === passion_group)?.name ?? "—",
	);
</script>

<form
	method="POST"
	use:enhance={() => {
		submitting = true;
		return async ({ result, update }) => {
			try {
				if (result.type === "redirect") {
					toast.success(
						data.editRecord
							? "บันทึกการแก้ไขคำขอเรียบร้อยแล้ว"
							: "ส่งคำขอใช้งานเซิร์ฟเวอร์เรียบร้อยแล้ว",
					);
				} else if (result.type === "failure") {
					const errs = (result.data as { errors?: Record<string, string> } | undefined)?.errors;
					toast.error(
						errs?.global ||
							extractErrorMessage(result.data, "กรุณาตรวจสอบข้อมูลในแบบฟอร์มให้ครบถ้วน"),
					);
				} else if (result.type === "error") {
					toast.error("เกิดข้อผิดพลาดในการส่งคำขอ กรุณาลองใหม่");
				}
				await update();
			} finally {
				submitting = false;
			}
		};
	}}
	class="mx-auto grid max-w-6xl grid-cols-1 gap-12 lg:grid-cols-3 lg:gap-16 xl:max-w-7xl 2xl:max-w-[1600px] 2xl:gap-20"
>
	<!-- LEFT: form fields (~70%) -------------------------------------------- -->
	<div class="flex flex-col gap-10 lg:col-span-2">
		<!-- Header -->
		{#if data.editRecord}
			<input type="hidden" name="id" value={data.editRecord.id} />
		{/if}
		<div class="flex flex-col gap-2">
			<h1 class="font-mono text-xl font-medium tracking-tight text-foreground">
				{data.editRecord
					? "// EDIT_INSTANCE_REQUEST"
					: "// PROVISION_NEW_INSTANCE"}
			</h1>
			<p class="text-sm text-foreground/70">
				ระบุข้อมูลสเปคระบบ ช่วงเวลา และวัตถุประสงค์เพื่อบันทึกคำขอลง
				PocketBase
			</p>
		</div>

		<!-- Quick Preset (optional) -->
		<PresetCombobox
			presets={data.presets}
			bind:selectedPreset
			onSelect={handlePresetSelect}
			onClear={handlePresetClear}
		/>

		<Field.FieldGroup class="gap-10">
			<RequestIdentitySection
				email={data.email}
				passionGroups={data.passionGroups}
				bind:passion_group
				bind:ownerEmails
				bind:type
				{errors}
			/>

			<Separator />

			<RequestHardwareSection
				bind:hostname
				bind:os_template
				bind:cpu
				bind:ram
				bind:disk
				{errors}
			/>

			<Separator />

			<RequestNetworkSection
				bind:network_type
				bind:dnsPrefix
				{dns_name}
				dnsSuffix={DNS_SUFFIX}
				bind:ports
				{errors}
			/>

			<Separator />

			<RequestScheduleNotesSection
				bind:start_date
				bind:end_date
				bind:purpose_notes
				{errors}
			/>
		</Field.FieldGroup>
	</div>

	<!-- RIGHT: Live Summary Sidebar (~30%) -->
	<RequestSidebarPreview
		{hostname}
		{type}
		{os_template}
		{passionGroupName}
		{cpu}
		{ram}
		{disk}
		{network_type}
		{dns_name}
		{portsList}
		{start_date}
		{end_date}
		{leaseDays}
		isEdit={!!data.editRecord}
		{submitting}
	/>
</form>
