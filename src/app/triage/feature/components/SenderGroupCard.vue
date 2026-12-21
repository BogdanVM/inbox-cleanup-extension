<script setup lang="ts">
import { computed, ref } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import type { SenderGroup } from '../../data-access/types/triage.types';
import { countSuggestedActions } from '../../data-access/utils/action-grouping.utils';
import { senderDisplayName } from '../../data-access/utils/sender-grouping.utils';
import { actionLabel, formatActionCounts } from '../utils/action-display.utils';
import { formatShortDate } from '../utils/date-formatting.utils';
import ActionButtons from './ActionButtons.vue';

const props = defineProps<{ group: SenderGroup }>();
const store = useTriageStore();
const expanded = ref(false);

const name = computed(() => senderDisplayName(props.group.sender));
const ids = computed(() => props.group.items.map((item) => item.message.id));
const selectedCount = computed(() => ids.value.filter((id) => store.selectedIds.has(id)).length);
const allSelected = computed(() => selectedCount.value === ids.value.length);

const suggestionCounts = computed(() => countSuggestedActions(props.group.items));
const reasons = computed(() => [
  ...new Set(props.group.items.flatMap((item) => item.suggestion?.reason ?? [])),
]);
const canLoadBacklog = computed(
  () => props.group.sender.email !== '' && !store.completeSenders.has(props.group.key),
);

function toggleMessage(id: string, event: Event) {
  store.setSelected([id], (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <article class="flex flex-col gap-2 rounded border border-gray-200 p-3">
    <div class="flex items-start gap-2">
      <input
        type="checkbox"
        class="mt-1"
        :checked="allSelected"
        :indeterminate="selectedCount > 0 && !allSelected"
        :aria-label="`Select all from ${name}`"
        @change="store.setSelected(ids, !allSelected)"
      />
      <div class="min-w-0 flex-1">
        <div class="flex items-baseline justify-between gap-2">
          <h3 class="truncate font-medium">{{ name }}</h3>
          <span class="shrink-0 text-xs text-gray-500 tabular-nums">{{ group.items.length }}</span>
        </div>
        <p class="truncate text-xs text-gray-500">
          {{ group.sender.email
          }}<template v-if="group.unreadCount"> · {{ group.unreadCount }} unread</template
          ><template v-if="group.isMailingList"> · mailing list</template>
        </p>
      </div>
    </div>

    <div
      v-if="suggestionCounts.length"
      class="flex items-center justify-between gap-2 rounded bg-amber-50 px-2 py-1 text-xs"
    >
      <p class="min-w-0">
        <span class="font-medium">Suggested: {{ formatActionCounts(suggestionCounts) }}</span>
        <span class="text-gray-600"> · {{ reasons.join('; ') }}</span>
      </p>
      <button
        type="button"
        class="shrink-0 font-medium underline disabled:opacity-50"
        :disabled="!!store.busy"
        @click="store.applySuggestions(group.items)"
      >
        Apply
      </button>
    </div>

    <div class="flex items-center gap-2">
      <span class="shrink-0 text-xs text-gray-500">All {{ group.items.length }}:</span>
      <ActionButtons
        :labels="store.userLabels"
        :disabled="!!store.busy"
        @act="(action) => store.applyAction(group.items, action)"
      />
    </div>

    <div class="flex items-center justify-between gap-2 text-xs text-gray-600">
      <button
        type="button"
        class="hover:underline"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Hide' : 'Show' }} messages
      </button>
      <button
        v-if="canLoadBacklog"
        type="button"
        class="hover:underline disabled:opacity-50"
        title="Loads everything this sender has in your inbox, beyond this scan (up to 1,000)"
        :disabled="!!store.busy"
        @click="store.loadSenderBacklog(group)"
      >
        Load all from sender
      </button>
    </div>

    <ul v-if="expanded" class="divide-y divide-gray-100 border-t border-gray-100">
      <li v-for="item in group.items" :key="item.message.id" class="flex items-start gap-2 py-2">
        <input
          type="checkbox"
          class="mt-1"
          :checked="store.selectedIds.has(item.message.id)"
          :aria-label="`Select: ${item.message.subject || 'no subject'}`"
          @change="toggleMessage(item.message.id, $event)"
        />
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between gap-2">
            <p class="truncate" :class="{ 'font-semibold': item.message.isUnread }">
              {{ item.message.subject || '(no subject)' }}
            </p>
            <time class="shrink-0 text-xs text-gray-500">
              {{ formatShortDate(item.message.receivedAt) }}
            </time>
          </div>
          <p class="truncate text-xs text-gray-500">{{ item.message.snippet }}</p>
          <p v-if="item.suggestion" class="text-xs text-amber-800" :title="item.suggestion.reason">
            Suggested: {{ actionLabel(item.suggestion.action) }}
          </p>
        </div>
      </li>
    </ul>
  </article>
</template>
