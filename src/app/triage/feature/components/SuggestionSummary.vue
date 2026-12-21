<script setup lang="ts">
import { computed } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import { countSuggestedActions } from '../../data-access/utils/action-grouping.utils';
import { formatActionCounts } from '../utils/action-display.utils';

const store = useTriageStore();
const counts = computed(() => countSuggestedActions(store.suggestedItems));
</script>

<template>
  <section
    v-if="store.suggestedItems.length"
    class="flex items-center justify-between gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2"
  >
    <div class="min-w-0">
      <p class="font-medium">
        Rules suggest changes for {{ store.suggestedItems.length }} messages
      </p>
      <p class="text-xs text-gray-700">{{ formatActionCounts(counts) }}</p>
    </div>
    <button
      type="button"
      class="btn shrink-0"
      :disabled="!!store.busy"
      @click="store.applySuggestions(store.suggestedItems)"
    >
      Apply all
    </button>
  </section>
</template>
