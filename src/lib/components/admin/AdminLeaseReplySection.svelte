<script lang="ts">
	import type { LeaseInstance } from "#lib/types";
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button";
	import { Textarea } from "#lib/components/ui/textarea";
	import { MessageSquareText } from "@lucide/svelte";
	import { enhanceWithToast } from "./lease-detail-helpers";

	let {
		item,
		fmt,
	}: {
		item: LeaseInstance;
		fmt: (iso: string) => string;
	} = $props();

	let replyDraft = $state(untrack(() => item.admin_reply ?? ""));
	let prevItemId = $state(untrack(() => item.id));
	$effect(() => {
		if (item.id !== prevItemId) {
			prevItemId = item.id;
			replyDraft = item.admin_reply ?? "";
		}
	});
</script>

<details open class="group rounded-lg border border-border bg-card">
	<summary class="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
		<span class="flex items-center gap-2"><MessageSquareText class="h-4 w-4 text-muted-foreground" /> ข้อความถึงผู้ขอ</span>
	</summary>
	<div class="border-t border-border px-4 py-4">
		<section class="flex flex-col gap-2">
			<div class="flex items-center justify-between">
				<h3 class="flex items-center gap-1.5 font-mono text-xs font-bold text-foreground uppercase">
					<MessageSquareText class="h-3.5 w-3.5" /> Message to requester
				</h3>
				{#if item.admin_reply_at}
					<span class="font-mono text-[10px] text-muted-foreground">sent {fmt(item.admin_reply_at)}</span>
				{/if}
			</div>
			<form
				method="POST"
				action="?/reply"
				use:enhance={enhanceWithToast("ส่งข้อความถึงผู้ขอแล้ว", "ไม่สามารถบันทึกข้อความได้")}
				class="flex flex-col gap-2"
			>
				<input type="hidden" name="id" value={item.id} />
				<Textarea
					name="reply"
					bind:value={replyDraft}
					rows={3}
					maxlength={4096}
					placeholder="พิมพ์ข้อความถึงผู้ขอ เช่น กำลังเตรียม VM อยู่ คาดว่าพร้อมใช้ภายใน 1 ชม."
					class="font-mono text-xs"
				/>
				<div class="flex justify-end gap-1.5">
					<Button type="submit" size="sm" disabled={replyDraft.trim().length === 0} class="font-mono">
						{item.admin_reply ? "Update" : "Send"}
					</Button>
				</div>
			</form>
			{#if item.admin_reply}
				<form
					method="POST"
					action="?/reply"
					use:enhance={enhanceWithToast("ลบข้อความตอบกลับแล้ว", "ไม่สามารถลบข้อความได้")}
					class="flex justify-end"
				>
					<input type="hidden" name="id" value={item.id} />
					<input type="hidden" name="clear" value="1" />
					<Button type="submit" variant="outline" size="xs" class="border-destructive/20 font-mono text-destructive hover:bg-destructive/10">
						Clear reply
					</Button>
				</form>
			{/if}
		</section>
	</div>
</details>
