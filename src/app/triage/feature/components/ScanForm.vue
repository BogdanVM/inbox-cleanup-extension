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
  <form class="flex flex-col gap-1.5" @submit.prevent="emit('scan', filter, limit)">
    <div class="flex gap-1.5">
      <input
        v-model="filter"
        type="search"
        class="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1"
        placeholder="Filter, e.g. older_than:1y"
        aria-label="Gmail search filter"
        :disabled
      />
      <select v-model.number="limit" class="btn" aria-label="Messages to scan" :disabled>
        <option v-for="n in LIMITS" :key="n" :value="n">
          {{ n }} (~{{ Math.ceil(n / 240) }} min)
        </option>
      </select>
      <button type="submit" class="btn btn-primary" :disabled>Scan</button>
    </div>
    <p class="text-xs text-gray-500">
      Scans the newest messages in your inbox. Starred mail is always skipped. Gmail limits how fast
      Winnow may read new messages (about 240 a minute); ones it has seen before come from a local
      cache, so rescans are quick.
    </p>
  </form>
</template>
