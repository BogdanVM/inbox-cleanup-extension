<script setup lang="ts">
import type { Label } from '@/app/mailbox/data-access';
import type { Action } from '../../data-access/types/triage.types';

const props = defineProps<{
  labels: readonly Label[];
  disabled: boolean;
  primaryArchive?: boolean;
}>();
const emit = defineEmits<{ act: [action: Action] }>();

function moveTo(event: Event) {
  const select = event.target as HTMLSelectElement;
  const label = props.labels.find((candidate) => candidate.id === select.value);
  select.value = '';
  if (label) emit('act', { type: 'label', label });
}
</script>

<template>
  <div class="flex flex-wrap gap-1.5">
    <button
      type="button"
      class="btn"
      :class="{ 'btn-primary': primaryArchive }"
      :disabled
      @click="emit('act', { type: 'archive' })"
    >
      Archive
    </button>
    <button
      type="button"
      class="btn"
      title="Leave as is and take off this list"
      :disabled
      @click="emit('act', { type: 'keep' })"
    >
      Keep
    </button>
    <select
      class="btn max-w-32"
      aria-label="Move to label"
      :disabled="disabled || labels.length === 0"
      @change="moveTo"
    >
      <option value="" selected disabled hidden>Move to…</option>
      <option v-for="label in labels" :key="label.id" :value="label.id">{{ label.name }}</option>
    </select>
    <button type="button" class="btn btn-danger" :disabled @click="emit('act', { type: 'trash' })">
      Trash
    </button>
  </div>
</template>
