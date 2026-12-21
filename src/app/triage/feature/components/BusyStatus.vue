<script setup lang="ts">
import { computed } from 'vue';
import type { BusyState } from '../../data-access/store/triage.store';

const props = defineProps<{ busy: BusyState }>();

const percent = computed(() => {
  const progress = props.busy.progress;
  return progress && progress.total > 0 ? (100 * progress.loaded) / progress.total : 0;
});
</script>

<template>
  <div role="status" class="flex flex-col gap-1 text-xs text-gray-600">
    <p>
      {{ busy.label
      }}{{ busy.progress ? ` ${busy.progress.loaded} of ${busy.progress.total}` : '…' }}
    </p>
    <div v-if="busy.progress" class="h-1 overflow-hidden rounded bg-gray-200">
      <div class="h-full bg-gray-900 transition-[width]" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
