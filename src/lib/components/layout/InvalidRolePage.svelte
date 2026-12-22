<script lang="ts">
	import { LogOut, ShieldAlert } from '@lucide/svelte';

	let {
		email = '',
		roles = [],
		logoutAction = '/logout',
	}: {
		email?: string;
		roles?: string[];
		logoutAction?: string;
	} = $props();

	let displayRoles = $derived(
		Array.from(
			new Set(
				(Array.isArray(roles) ? roles : [])
					.map((r) => String(r || '').trim())
					.filter((r) => r && !/^0{10,}\d+$/.test(r)),
			),
		),
	);
</script>

<main class="grid min-h-[calc(100dvh-5rem)] place-items-center px-5 py-16">
	<section
		class="w-full max-w-lg rounded-2xl border border-destructive/30 bg-card p-8 text-center text-card-foreground shadow-sm"
		role="alert"
	>
		<div
			class="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive"
		>
			<ShieldAlert size={28} strokeWidth={1.75} />
		</div>

		<h1 class="mt-5 text-2xl font-bold tracking-tight text-foreground">
			Role ไม่ถูกต้อง
		</h1>

		<p class="mt-3 text-sm leading-relaxed text-muted-foreground">
			บัญชีของคุณมีเฉพาะบทบาทเสริม (<span class="font-mono text-foreground">admin</span>,
			<span class="font-mono text-foreground">head</span>,
			<span class="font-mono text-foreground">csnis_member</span>,
			<span class="font-mono text-foreground">reporter</span>,
			<span class="font-mono text-foreground">head_csnis</span>)
			โดยไม่มีบทบาทหลัก (เช่น <span class="font-mono text-foreground">students</span>,
			<span class="font-mono text-foreground">teachers</span>,
			<span class="font-mono text-foreground">staff</span>,
			<span class="font-mono text-foreground">guests</span>) จึงไม่สามารถเข้าใช้งานระบบได้
		</p>

		<div class="mt-6 rounded-xl border border-border bg-muted/50 px-4 py-3 text-left text-xs">
			{#if email}
				<p class="text-muted-foreground">
					บัญชี: <span class="font-mono font-semibold text-foreground">{email}</span>
				</p>
			{/if}
			<div class="mt-2 flex flex-wrap items-center gap-1.5">
				<span class="text-muted-foreground">Role ปัจจุบัน:</span>
				{#if displayRoles.length > 0}
					{#each displayRoles as role}
						<span
							class="inline-flex items-center rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-destructive"
						>
							{role}
						</span>
					{/each}
				{:else}
					<span class="font-mono text-muted-foreground">-</span>
				{/if}
			</div>
		</div>

		<p class="mt-4 text-xs text-muted-foreground">
			กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มบทบาทหลัก (Base Role) ให้กับบัญชีของคุณ
		</p>

		<form method="POST" action={logoutAction} class="mt-6 flex justify-center">
			<button
				type="submit"
				class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-input bg-background px-5 text-sm font-semibold text-foreground transition hover:bg-muted"
			>
				<LogOut size={16} /> ออกจากระบบ
			</button>
		</form>
	</section>
</main>
