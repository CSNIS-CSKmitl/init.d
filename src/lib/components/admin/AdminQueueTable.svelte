<script lang="ts">
  import { tick } from "svelte";
  import { toast } from "#lib/toast";
  import { extractErrorInfo } from "#lib/error";
  import type { LeaseInstance } from "#lib/types";
  import { passionGroupName, creatorEmail, creatorName } from "#lib/types";
  import { leaseBadgeStatus } from "#lib/leaseStatus";
  import AdminLeaseDetail from "./AdminLeaseDetail.svelte";
  import AdminQueueFilters from "./AdminQueueFilters.svelte";
  import AdminQueueRow from "./AdminQueueRow.svelte";
  import AdminConsoleDialog from "./AdminConsoleDialog.svelte";
  import { InstanceDashboard } from "#lib/components/status";
  import * as Table from "#lib/components/ui/table";
  import * as Dialog from "#lib/components/ui/dialog";
  import * as Empty from "#lib/components/ui/empty";
  import { Button } from "#lib/components/ui/button";
  import { X, Inbox } from "@lucide/svelte";
  import {
    matchesStatusFilter,
    type AdminStatusFilter,
    type AdminTypeFilter,
  } from "#lib/admin-stats";

  // ---------------------------------------------------------------------
  // Console / SSH — a genuine full-takeover terminal session, so this one
  // stays a real modal Dialog (you can't usefully triage other rows while
  // SSH'd into a box anyway). Everything else in this file is NOT modal —
  // see the detail pane below.
  // ---------------------------------------------------------------------
  let consoleTarget = $state<LeaseInstance | null>(null);
  let consoleWsUrl = $state<string | null>(null);
  let consoleTicket = $state<string | null>(null);
  let consoleUser = $state<string | null>(null);
  let consoleType = $state<"terminal" | "vnc" | null>(null);
  let consolePassword = $state<string | null>(null);
  let consoleLoading = $state<boolean>(false);
  let consoleError = $state<string | null>(null);
  let terminalType = $state<"console" | "ssh" | null>(null);

  async function openConsole(item: LeaseInstance) {
    terminalType = "console";
    consoleTarget = item;
    consoleWsUrl = null;
    consoleTicket = null;
    consoleType = null;
    consolePassword = null;
    consoleLoading = true;
    consoleError = null;

    try {
      const res = await fetch("/api/console", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceId: item.id }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const info = extractErrorInfo(data, "Failed to fetch console ticket.");
        throw new Error(info.requestId ? `${info.message} (${info.requestId})` : info.message);
      }
      if (!data?.success || !data?.wsUrl) {
        throw new Error(extractErrorInfo(data, "Invalid ticket response from server.").message);
      }
      consoleWsUrl = data.wsUrl;
      consoleTicket = data.ticket;
      consoleUser = data.user;
      consoleType = data.consoleType;
      consolePassword = data.vncPassword ?? null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      consoleError = msg;
      toast.error(msg);
    } finally {
      consoleLoading = false;
    }
  }

  async function openDetailConsole(item: LeaseInstance) {
    openIds = new Set();
    await tick();
    await openConsole(item);
  }

  async function openDetailSsh(item: LeaseInstance) {
    openIds = new Set();
    await tick();
    openSsh(item);
  }

  function closeConsole() {
    consoleTarget = null;
    consoleWsUrl = null;
    consoleTicket = null;
    consoleUser = null;
    consoleType = null;
    consolePassword = null;
    consoleLoading = false;
    consoleError = null;
    terminalType = null;
  }

  function openSsh(item: LeaseInstance) {
    consoleTarget = item;
    terminalType = "ssh";
  }

  type Props = {
    items: LeaseInstance[];
    form: { error?: string; id?: string; recordId?: string } | null;
    provisioning?: boolean;
    loading?: boolean;
    progressMap?: Record<string, { status: string; error?: string }>;
    userId: string;
    filterTab?: AdminStatusFilter;
    typeFilter?: AdminTypeFilter;
  };

  let {
    items = [],
    form,
    provisioning = false,
    loading = false,
    progressMap = {},
    userId,
    filterTab = $bindable<AdminStatusFilter>("all"),
    typeFilter = $bindable<AdminTypeFilter>("all"),
  }: Props = $props();

  // ---------------------------------------------------------------------
  // Open one request at a time so the queue stays visible while reviewing it.
  // ---------------------------------------------------------------------
  let openIds = $state<Set<string>>(new Set());
  function toggleDetail(id: string) {
    openIds = openIds.has(id) ? new Set() : new Set([id]);
  }
  const activeItem = $derived.by(() => items.find((item) => openIds.has(item.id)) ?? null);
  let dashboardTarget = $state<LeaseInstance | null>(null);

  async function openDashboard(item: LeaseInstance) {
    openIds = new Set();
    await tick();
    dashboardTarget = item;
  }

  // Search and status filters stay together so the queue is easy to scan.
  let searchQuery = $state("");
  const normalizedSearch = $derived(searchQuery.trim().toLocaleLowerCase());

  function searchableText(item: LeaseInstance): string {
    return [
      item.id,
      item.hostname,
      item.dns_name,
      item.IP,
      item.vmid,
      item.node,
      item.purpose_notes,
      item.ports,
      item.expand?.email?.name,
      item.expand?.email?.email,
      creatorEmail(item),
      creatorName(item),
      passionGroupName(item),
    ]
      .filter((value) => value !== null && value !== undefined)
      .join(" ")
      .toLocaleLowerCase();
  }

  const filteredItems = $derived(
    items.filter((i) => {
      const matchesStatus = matchesStatusFilter(i, progressMap[i.id], filterTab);
      const matchesType = typeFilter === "all" || i.type === typeFilter;
      const matchesSearch = !normalizedSearch || searchableText(i).includes(normalizedSearch);
      return matchesStatus && matchesType && matchesSearch;
    }),
  );

  const filterCounts = $derived.by(() => {
    const c: Record<AdminStatusFilter, number> = {
      all: items.length,
      "need-action": 0,
      pending: 0,
      provisioning: 0,
      failed: 0,
      completed: 0,
      deleted: 0,
    };
    for (const i of items) {
      const status = leaseBadgeStatus(i, progressMap[i.id]);
      c[status]++;
      if (status === "pending" || status === "failed") c["need-action"]++;
    }
    return c;
  });
</script>

{#if loading}
  <div role="status" aria-label="กำลังโหลดรายการคำขอ" class="overflow-hidden rounded-xl border border-border bg-card p-4 space-y-3">
    {#each Array(5) as _, idx (idx)}
      <div class="flex items-center justify-between gap-4 rounded-lg border border-border/50 p-3 animate-pulse">
        <div class="h-5 w-20 rounded-full bg-muted"></div>
        <div class="flex-1 space-y-1.5">
          <div class="h-4 w-36 rounded bg-muted"></div>
          <div class="h-3 w-56 rounded bg-muted/70"></div>
        </div>
        <div class="hidden h-4 w-28 rounded bg-muted sm:block"></div>
        <div class="h-7 w-24 rounded bg-muted"></div>
      </div>
    {/each}
  </div>
{:else if items.length === 0}
  <Empty.Root class="border border-border bg-card">
    <Empty.Header>
      <Empty.Media variant="icon"><Inbox /></Empty.Media>
      <Empty.Title class="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        Queue is empty
      </Empty.Title>
    </Empty.Header>
  </Empty.Root>
{:else}
  <div>
    <AdminQueueFilters
      bind:searchQuery
      bind:filterTab
      {typeFilter}
      filteredCount={filteredItems.length}
      totalCount={items.length}
      {filterCounts}
    />

    {#if filteredItems.length === 0}
      <Empty.Root class="border border-dashed border-border bg-card">
        <Empty.Header>
          <Empty.Title class="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            ไม่พบรายการที่ตรงกับเงื่อนไข
          </Empty.Title>
        </Empty.Header>
      </Empty.Root>
    {:else}
      <div class="overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        <Table.Root class="text-left">
          <Table.Header>
            <Table.Row class="bg-muted font-mono text-xs uppercase tracking-wider text-muted-foreground hover:bg-muted">
              <Table.Head class="p-4 font-bold text-muted-foreground">สถานะ</Table.Head>
              <Table.Head class="p-4 font-bold text-muted-foreground">คำขอ</Table.Head>
              <Table.Head class="p-4 font-bold text-muted-foreground">ผู้ขอ</Table.Head>
              <Table.Head class="p-4 font-bold text-muted-foreground">ทรัพยากร</Table.Head>
              <Table.Head class="p-4 text-right font-bold text-muted-foreground"></Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each filteredItems as item (item.id)}
              <AdminQueueRow
                {item}
                badgeStatus={leaseBadgeStatus(item, progressMap[item.id])}
                isActive={openIds.has(item.id)}
                onToggle={toggleDetail}
              />
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
    {/if}
  </div>
{/if}

<Dialog.Root
  open={!!activeItem}
  onOpenChange={(open) => {
    if (!open) openIds = new Set();
  }}
>
  <Dialog.Content showCloseButton={false} class="!w-[calc(100vw-1rem)] !max-w-4xl max-h-[calc(100dvh-1rem)] overflow-x-hidden overflow-y-auto p-0 sm:!w-[calc(100vw-2rem)]">
    {#if activeItem}
      <Dialog.Header class="sticky top-0 z-10 border-b border-border bg-card px-5 py-4 pr-14">
        <div class="min-w-0">
          <Dialog.Title class="truncate text-base font-semibold text-foreground">แก้ไขคำขอ · {activeItem.hostname}</Dialog.Title>
          <Dialog.Description class="sr-only">รายละเอียดคำขอ {activeItem.hostname}</Dialog.Description>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" class="absolute top-3 right-4" onclick={() => (openIds = new Set())} aria-label="ปิดรายละเอียด">
          <X />
        </Button>
      </Dialog.Header>
      <AdminLeaseDetail
        item={activeItem}
        {form}
        {provisioning}
        {progressMap}
        onOpenConsole={openDetailConsole}
        onOpenSsh={openDetailSsh}
        onOpenDashboard={openDashboard}
      />
    {/if}
  </Dialog.Content>
</Dialog.Root>

{#if dashboardTarget}
  <InstanceDashboard
    item={dashboardTarget}
    {userId}
    form={null}
    onClose={() => (dashboardTarget = null)}
    onConsole={openConsole}
    onSsh={openSsh}
  />
{/if}

<AdminConsoleDialog
  {consoleTarget}
  {terminalType}
  {consoleLoading}
  {consoleError}
  {consoleWsUrl}
  {consoleType}
  {consolePassword}
  {consoleTicket}
  {consoleUser}
  onClose={closeConsole}
  onRetry={(item) => openConsole(item)}
/>
