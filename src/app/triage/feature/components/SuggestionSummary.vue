<script setup lang="ts">
import { computed } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import { actionKey, countSuggestedActions } from '../../data-access/utils/action-grouping.utils';
import { actionLabel } from '../utils/action-display.utils';

const store = useTriageStore();
const counts = computed(() => countSuggestedActions(store.suggestedItems));
const reasons = computed(() => [
  ...new Set(store.suggestedItems.map((item) => item.suggestion.reason)),
]);
</script>

<template>
  <section
    v-if="store.suggestedItems.length"
    aria-labelledby="suggestions-heading"
    class="panel-card suggestions-card flex flex-col gap-2"
  >
    <h2 id="suggestions-heading" class="font-bold">
      {{ store.suggestedItems.length }}
      {{
        store.suggestedItems.length === 1
          ? 'message with a suggestion'
          : 'messages with suggestions'
      }}
    </h2>
    <ul class="flex flex-wrap gap-1.5">
      <li
        v-for="{ action, count } in counts"
        :key="actionKey(action)"
        class="suggestion-chip"
        :data-action="action.type"
      >
        {{ actionLabel(action) }} {{ count }}
      </li>
    </ul>
    <button
      type="button"
      class="btn btn-primary"
      :disabled="!!store.busy"
      @click="store.applySuggestions(store.suggestedItems)"
    >
      Apply {{ store.suggestedItems.length }}
      {{ store.suggestedItems.length === 1 ? 'suggestion' : 'suggestions' }}
    </button>
    <details class="text-xs">
      <summary class="text-action w-fit">Why these suggestions?</summary>
      <ul class="muted mt-1 grid list-disc gap-0.5 pl-4">
        <li v-for="reason in reasons" :key="reason">{{ reason }}</li>
      </ul>
    </details>
  </section>
</template>
