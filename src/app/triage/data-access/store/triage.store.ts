import { computed, inject, reactive, ref, shallowRef, type InjectionKey } from 'vue';
import {
  MailboxNotConnectedError,
  type Account,
  type Label,
  type ListProgress,
  type Mailbox,
  type MessageId,
} from '@/app/mailbox/data-access';
import type { TriageService } from '../services/triage.service';
import type { Action, Decision, ReviewItem, SenderGroup, UndoEntry } from '../types/triage.types';
import { hasSuggestion } from '../utils/action-grouping.utils';
import { groupBySender, senderDisplayName } from '../utils/sender-grouping.utils';

export type SessionStatus = 'starting' | 'disconnected' | 'ready';

export interface BusyState {
  label: string;
  progress?: ListProgress;
}

export interface TriageStoreDeps {
  mailbox: Mailbox;
  triage: TriageService;
}

/**
 * State of the review screen. One operation runs at a time; `busy` says which.
 * Message lists live in shallow refs: thousands of messages don't need deep reactivity,
 * and plain objects can go straight into IndexedDB.
 */
export function createTriageStore({ mailbox, triage }: TriageStoreDeps) {
  const status = ref<SessionStatus>('starting');
  const account = shallowRef<Account>();
  const labels = shallowRef<Label[]>([]);
  const items = shallowRef<ReviewItem[]>([]);
  const hasScanned = ref(false);
  /** Keys of senders whose whole inbox backlog is loaded. */
  const completeSenders = shallowRef(new Set<string>());
  const selectedIds = shallowRef(new Set<MessageId>());
  const lastUndo = shallowRef<UndoEntry>();
  const busy = shallowRef<BusyState>();
  const error = ref<string>();

  /** Items each batch took off the list, so undo can put them back. Lives as long as the panel. */
  const removedByBatch = new Map<string, ReviewItem[]>();

  const groups = computed(() => groupBySender(items.value));
  const userLabels = computed(() =>
    labels.value
      .filter((label) => label.type === 'user')
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  );
  const suggestedItems = computed(() => items.value.filter(hasSuggestion));
  const selectedItems = computed(() =>
    items.value.filter((item) => selectedIds.value.has(item.message.id)),
  );

  async function perform(label: string, task: () => Promise<void>): Promise<void> {
    if (busy.value) return;
    busy.value = { label };
    error.value = undefined;
    try {
      await task();
    } catch (caught) {
      if (caught instanceof MailboxNotConnectedError) status.value = 'disconnected';
      error.value = caught instanceof Error ? caught.message : String(caught);
    } finally {
      busy.value = undefined;
    }
  }

  function reportProgress(label: string) {
    return (progress: ListProgress) => {
      busy.value = { label, progress };
    };
  }

  async function loadSession(): Promise<void> {
    try {
      account.value = await mailbox.getAccount();
    } catch (caught) {
      if (!(caught instanceof MailboxNotConnectedError)) throw caught;
      status.value = 'disconnected';
      return;
    }
    [labels.value, lastUndo.value] = await Promise.all([mailbox.listLabels(), triage.latestUndo()]);
    status.value = 'ready';
  }

  function start(): Promise<void> {
    return perform('Loading', loadSession);
  }

  function connect(): Promise<void> {
    return perform('Waiting for Google', async () => {
      await mailbox.connect();
      await loadSession();
    });
  }

  function scan(filter: string, limit: number): Promise<void> {
    return perform('Scanning', async () => {
      items.value = await triage.scanInbox({
        filter,
        limit,
        onProgress: reportProgress('Scanning'),
      });
      hasScanned.value = true;
      selectedIds.value = new Set();
      completeSenders.value = new Set();
      removedByBatch.clear();
    });
  }

  function loadSenderBacklog(group: SenderGroup): Promise<void> {
    const label = `Loading all from ${senderDisplayName(group.sender)}`;
    return perform(label, async () => {
      const backlog = await triage.scanSender(group.sender, reportProgress(label));
      const known = new Set(items.value.map((item) => item.message.id));
      items.value = [...items.value, ...backlog.filter((item) => !known.has(item.message.id))];
      completeSenders.value = new Set(completeSenders.value).add(group.key);
    });
  }

  function applyAction(targets: readonly ReviewItem[], action: Action): Promise<void> {
    return applyDecisions(
      targets.map(({ message, suggestion }) => ({ message, action, suggestion })),
    );
  }

  function applySuggestions(targets: readonly ReviewItem[]): Promise<void> {
    return applyDecisions(
      targets
        .filter(hasSuggestion)
        .map(({ message, suggestion }) => ({ message, action: suggestion.action, suggestion })),
    );
  }

  async function applyDecisions(decisions: Decision[]): Promise<void> {
    if (decisions.length === 0) return;
    await perform('Applying', async () => {
      try {
        const entry = await triage.applyDecisions(decisions);
        const ids = new Set(decisions.map((decision) => decision.message.id));
        removedByBatch.set(
          entry.id,
          items.value.filter((item) => ids.has(item.message.id)),
        );
        items.value = items.value.filter((item) => !ids.has(item.message.id));
        setSelected([...ids], false);
      } finally {
        // Also after a failure: the batch may have gone through in part, and undo reverts it.
        lastUndo.value = await triage.latestUndo();
      }
    });
  }

  function undo(): Promise<void> {
    return perform('Undoing', async () => {
      const entry = await triage.undoLast();
      const restored = entry && removedByBatch.get(entry.id);
      if (restored) {
        removedByBatch.delete(entry.id);
        items.value = [...items.value, ...restored];
      }
      lastUndo.value = await triage.latestUndo();
    });
  }

  function setSelected(ids: readonly MessageId[], selected: boolean): void {
    const next = new Set(selectedIds.value);
    for (const id of ids) {
      if (selected) next.add(id);
      else next.delete(id);
    }
    selectedIds.value = next;
  }

  function clearSelection(): void {
    selectedIds.value = new Set();
  }

  function dismissError(): void {
    error.value = undefined;
  }

  return reactive({
    status,
    account,
    labels,
    userLabels,
    items,
    groups,
    suggestedItems,
    selectedIds,
    selectedItems,
    completeSenders,
    hasScanned,
    lastUndo,
    busy,
    error,
    start,
    connect,
    scan,
    loadSenderBacklog,
    applyAction,
    applySuggestions,
    undo,
    setSelected,
    clearSelection,
    dismissError,
  });
}

export type TriageStore = ReturnType<typeof createTriageStore>;

export const TriageStoreKey: InjectionKey<TriageStore> = Symbol('TriageStore');

export function useTriageStore(): TriageStore {
  const store = inject(TriageStoreKey);
  if (!store) throw new Error('TriageStore was not provided. See app/core/plugins.');
  return store;
}
