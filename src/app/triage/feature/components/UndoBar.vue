<script setup lang="ts">
import type { UndoEntry } from '../../data-access/types/triage.types';
import { useTriageStore } from '../../data-access/store/triage.store';

defineProps<{ entry: UndoEntry }>();
const store = useTriageStore();
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <p
      role="status"
      class="line-clamp-2 min-w-0 font-semibold wrap-break-word"
      :title="entry.summary"
    >
      {{ entry.summary }}
    </p>
    <button type="button" class="btn shrink-0" :disabled="!!store.busy" @click="store.undo">
      Undo
    </button>
  </div>
</template>
