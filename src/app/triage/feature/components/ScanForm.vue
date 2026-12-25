<script setup lang="ts">
import { ref } from 'vue';

defineProps<{ disabled: boolean }>();
const emit = defineEmits<{ scan: [filter: string, limit: number] }>();

// Gmail lets Winnow read about 240 new messages a minute (see gmail-quota.constants.ts).
// The estimates are for a first scan; cached messages cost nothing.
const LIMITS = [200, 500, 1000];

const filter = ref('');
const limit = ref(200);
</script>

<template>
  <form
    id="scan-form"
    class="panel-card flex flex-col gap-3"
    @submit.prevent="emit('scan', filter, limit)"
  >
    <div>
      <h2 class="section-title">Scan your inbox</h2>
      <p class="muted mt-1 text-xs">Review your messages grouped by sender.</p>
    </div>

    <div class="grid gap-2.5">
      <label class="grid gap-1 text-xs font-semibold">
        Messages to scan
        <select v-model.number="limit" class="field-control" :disabled>
          <option v-for="n in LIMITS" :key="n" :value="n">
            {{ n.toLocaleString() }} messages · about {{ Math.ceil(n / 240) }} min
          </option>
        </select>
      </label>
      <label class="grid gap-1 text-xs font-semibold">
        <span>Gmail filter <span class="muted font-normal">(optional)</span></span>
        <input
          v-model="filter"
          type="search"
          class="field-control"
          placeholder="e.g. older_than:1y"
          :disabled
        />
      </label>
      <button type="submit" class="btn btn-primary min-h-9" :disabled>Scan inbox</button>
    </div>

    <div class="muted grid gap-1.5 text-xs">
      <p>Starts with your newest inbox mail. Starred messages are skipped.</p>
      <details>
        <summary class="text-action w-fit">About scan times</summary>
        <p class="mt-1">
          Estimates are for a first scan. Rescans are faster when the messages are cached locally.
        </p>
      </details>
    </div>
  </form>
</template>
