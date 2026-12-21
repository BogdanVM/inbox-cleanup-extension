<script setup lang="ts">
import { useTriageStore } from '../../data-access/store/triage.store';
import ActionButtons from './ActionButtons.vue';

const store = useTriageStore();
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between text-xs">
      <span class="font-medium">{{ store.selectedItems.length }} selected</span>
      <button type="button" class="text-gray-600 hover:underline" @click="store.clearSelection">
        Clear
      </button>
    </div>
    <ActionButtons
      :labels="store.userLabels"
      :disabled="!!store.busy"
      @act="(action) => store.applyAction(store.selectedItems, action)"
    />
  </div>
</template>
