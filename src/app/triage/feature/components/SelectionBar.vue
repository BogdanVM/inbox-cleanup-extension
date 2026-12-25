<script setup lang="ts">
import { computed } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import ActionButtons from './ActionButtons.vue';

const store = useTriageStore();
const senderCount = computed(
  () =>
    store.groups.filter(({ items }) =>
      items.some(({ message }) => store.selectedIds.has(message.id)),
    ).length,
);
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <div role="status" class="grid">
        <strong>
          {{ store.selectedItems.length }}
          {{ store.selectedItems.length === 1 ? 'message' : 'messages' }} selected
        </strong>
        <span class="muted text-xs">
          From {{ senderCount }} {{ senderCount === 1 ? 'sender' : 'senders' }}
        </span>
      </div>
      <button type="button" class="text-action" @click="store.clearSelection">
        Clear selection
      </button>
    </div>
    <ActionButtons
      :labels="store.userLabels"
      :disabled="!!store.busy"
      primary-archive
      @act="(action) => store.applyAction(store.selectedItems, action)"
    />
  </div>
</template>
