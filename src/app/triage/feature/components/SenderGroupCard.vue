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
const suggestedCount = computed(() =>
  suggestionCounts.value.reduce((total, { count }) => total + count, 0),
);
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
  <article class="sender-card" :class="{ 'sender-card-selected': selectedCount > 0 }">
    <div class="flex items-center">
      <label class="grid min-h-12 shrink-0 cursor-pointer place-items-center px-2.5">
        <input
          type="checkbox"
          class="size-4"
          :checked="allSelected"
          :indeterminate="selectedCount > 0 && !allSelected"
          :aria-label="`Select all from ${name}`"
          @change="store.setSelected(ids, !allSelected)"
        />
      </label>
      <button
        type="button"
        class="sender-toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <span class="grid min-w-0 flex-1">
          <strong class="sender-name truncate" :title="name">{{ name }}</strong>
          <span v-if="selectedCount > 0" class="muted text-xs">
            {{ selectedCount }} of {{ group.items.length }} selected
          </span>
          <span v-else-if="group.unreadCount || group.isMailingList" class="muted truncate text-xs">
            <template v-if="group.unreadCount">{{ group.unreadCount }} unread</template>
            <template v-if="group.unreadCount && group.isMailingList"> · </template>
            <template v-if="group.isMailingList">Mailing list</template>
          </span>
        </span>
        <span class="muted shrink-0 text-xs tabular-nums">
          {{ group.items.length }} {{ group.items.length === 1 ? 'message' : 'messages' }}
        </span>
      </button>
    </div>

    <div v-if="expanded" class="sender-detail flex flex-col gap-2 border-t p-3">
      <p v-if="group.sender.email" class="muted wrap-break-word text-xs">
        {{ group.sender.email }}
      </p>

      <div v-if="suggestedCount" class="review-heading items-start text-xs">
        <div class="grid min-w-0 gap-1">
          <strong>{{ formatActionCounts(suggestionCounts) }}</strong>
          <ul class="muted grid gap-0.5">
            <li v-for="reason in reasons" :key="reason">{{ reason }}</li>
          </ul>
        </div>
        <button
          type="button"
          class="text-action"
          :disabled="!!store.busy"
          @click="store.applySuggestions(group.items)"
        >
          Apply {{ suggestedCount }} {{ suggestedCount === 1 ? 'suggestion' : 'suggestions' }}
        </button>
      </div>

      <div class="grid gap-1">
        <p class="muted text-xs font-semibold">
          {{
            group.items.length === 1
              ? 'Actions for this message'
              : `Actions for all ${group.items.length} messages`
          }}
        </p>
        <ActionButtons
          :labels="store.userLabels"
          :disabled="!!store.busy"
          @act="(action) => store.applyAction(group.items, action)"
        />
      </div>

      <ul :aria-label="`Messages from ${name}`">
        <li
          v-for="item in group.items"
          :key="item.message.id"
          class="message-row flex items-start gap-2 border-t py-2"
        >
          <input
            type="checkbox"
            class="mt-0.5 size-4 shrink-0"
            :checked="store.selectedIds.has(item.message.id)"
            :aria-label="`Select: ${item.message.subject || 'no subject'}`"
            @change="toggleMessage(item.message.id, $event)"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between gap-2">
              <p class="truncate" :class="{ 'font-semibold': item.message.isUnread }">
                {{ item.message.subject || '(no subject)' }}
              </p>
              <time class="muted shrink-0 text-xs">
                {{ formatShortDate(item.message.receivedAt) }}
              </time>
            </div>
            <p class="muted truncate text-xs">{{ item.message.snippet }}</p>
            <p v-if="item.suggestion" class="mt-1 text-xs" :title="item.suggestion.reason">
              <span class="suggestion-chip" :data-action="item.suggestion.action.type">
                Suggested: {{ actionLabel(item.suggestion.action) }}
              </span>
            </p>
          </div>
        </li>
      </ul>

      <button
        v-if="canLoadBacklog"
        type="button"
        class="text-action self-start"
        title="Loads everything this sender has in your inbox, beyond this scan (up to 1,000)"
        :disabled="!!store.busy"
        @click="store.loadSenderBacklog(group)"
      >
        Load all from sender
      </button>
    </div>
  </article>
</template>
