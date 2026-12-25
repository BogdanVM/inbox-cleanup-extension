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
  <div role="status" class="muted flex flex-col gap-1 text-xs">
    <p>
      {{ busy.label
      }}{{ busy.progress ? ` ${busy.progress.loaded} of ${busy.progress.total}` : '…' }}
    </p>
    <div v-if="busy.progress" class="progress-track h-1 overflow-hidden rounded">
      <div class="progress-fill h-full transition-[width]" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
