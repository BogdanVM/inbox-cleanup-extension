<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import BusyStatus from './BusyStatus.vue';
import ScanForm from './ScanForm.vue';
import SelectionBar from './SelectionBar.vue';
import SenderGroupCard from './SenderGroupCard.vue';
import SuggestionSummary from './SuggestionSummary.vue';
import UndoBar from './UndoBar.vue';

const store = useTriageStore();
const isBusy = computed(() => store.busy !== undefined);

onMounted(store.start);
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="border-b border-gray-200 px-4 py-3">
      <h1 class="text-base font-semibold">Winnow</h1>
      <p v-if="store.account" class="truncate text-xs text-gray-500">{{ store.account.email }}</p>
    </header>

    <main class="flex flex-1 flex-col gap-4 p-4">
      <div
        v-if="store.error"
        role="alert"
        class="flex items-start justify-between gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-red-800"
      >
        <p class="min-w-0 break-words">{{ store.error }}</p>
        <button type="button" class="shrink-0 text-xs underline" @click="store.dismissError">
          Dismiss
        </button>
      </div>

      <template v-if="store.status === 'starting'">
        <BusyStatus v-if="store.busy" :busy="store.busy" />
        <button v-else type="button" class="btn self-start" @click="store.start">Try again</button>
      </template>

      <section v-else-if="store.status === 'disconnected'" class="flex flex-col items-start gap-3">
        <p>Winnow needs access to your Gmail to suggest what to clean up.</p>
        <button type="button" class="btn btn-primary" :disabled="isBusy" @click="store.connect">
          Connect Gmail
        </button>
      </section>

      <template v-else>
        <ScanForm :disabled="isBusy" @scan="store.scan" />

        <p v-if="!store.hasScanned" class="text-gray-500">
          Scan your inbox to see which senders fill it.
        </p>
        <template v-else>
          <SuggestionSummary />

          <section class="flex flex-col gap-2">
            <h2 class="text-xs font-medium tracking-wide text-gray-500 uppercase">
              {{ store.groups.length }} senders · {{ store.items.length }} messages
            </h2>
            <SenderGroupCard v-for="group in store.groups" :key="group.key" :group="group" />
            <p v-if="store.groups.length === 0" class="text-gray-500">
              Nothing left from this scan.
            </p>
          </section>
        </template>
      </template>
    </main>

    <!-- Sticky, so progress and undo stay in view wherever the list is scrolled. -->
    <footer
      v-if="store.status === 'ready' && (isBusy || store.selectedIds.size > 0 || store.lastUndo)"
      class="sticky bottom-0 border-t border-gray-200 bg-white px-4 py-2 shadow-[0_-2px_6px_rgb(0_0_0/0.04)]"
    >
      <BusyStatus v-if="store.busy" :busy="store.busy" />
      <SelectionBar v-else-if="store.selectedIds.size > 0" />
      <UndoBar v-else-if="store.lastUndo" :entry="store.lastUndo" />
    </footer>
  </div>
</template>
