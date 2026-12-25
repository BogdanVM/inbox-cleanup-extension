<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useTriageStore } from '../../data-access/store/triage.store';
import BusyStatus from './BusyStatus.vue';
import ScanForm from './ScanForm.vue';
import SelectionBar from './SelectionBar.vue';
import SenderGroupCard from './SenderGroupCard.vue';
import SuggestionSummary from './SuggestionSummary.vue';
import UndoBar from './UndoBar.vue';

const store = useTriageStore();
const isBusy = computed(() => store.busy !== undefined);
const showScanOptions = ref(false);
const scanToggle = ref<HTMLButtonElement>();

async function scan(filter: string, limit: number) {
  await store.scan(filter, limit);
  if (!store.error) {
    showScanOptions.value = false;
    if (document.activeElement === document.body) scanToggle.value?.focus();
  }
}

onMounted(store.start);
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="panel-header">
      <div class="flex min-w-0 items-center gap-2">
        <span class="brand-mark" aria-hidden="true"></span>
        <div class="min-w-0">
          <h1 class="leading-tight font-bold">Winnow</h1>
          <p v-if="store.account" class="muted truncate text-xs" :title="store.account.email">
            {{ store.account.email }}
          </p>
        </div>
      </div>
      <slot name="header-actions" />
    </header>

    <main class="flex flex-1 flex-col gap-3 p-3">
      <div v-if="store.error" role="alert" class="panel-alert">
        <p class="min-w-0 wrap-break-word">{{ store.error }}</p>
        <button type="button" class="text-action shrink-0" @click="store.dismissError">
          Dismiss
        </button>
      </div>

      <template v-if="store.status === 'starting'">
        <BusyStatus v-if="store.busy" :busy="store.busy" />
        <button v-else type="button" class="btn self-start" @click="store.start">Try again</button>
      </template>

      <section v-else-if="store.status === 'disconnected'" class="panel-card flex flex-col gap-3">
        <h2 class="section-title">Review your inbox</h2>
        <p class="muted">
          Connect Gmail to group your inbox by sender and review suggestions for what to clean up.
        </p>
        <button
          type="button"
          class="btn btn-primary self-start"
          :disabled="isBusy"
          @click="store.connect"
        >
          Connect Gmail
        </button>
        <BusyStatus v-if="store.busy" :busy="store.busy" />
      </section>

      <template v-else>
        <div v-if="store.hasScanned" class="review-heading">
          <div class="flex flex-col gap-0.5">
            <h2 class="section-title">Review inbox</h2>
            <p class="muted text-xs">
              {{ store.groups.length }} {{ store.groups.length === 1 ? 'sender' : 'senders' }} ·
              {{ store.items.length }} {{ store.items.length === 1 ? 'message' : 'messages' }}
            </p>
          </div>
          <button
            ref="scanToggle"
            type="button"
            class="text-action"
            aria-controls="scan-form"
            :aria-expanded="showScanOptions"
            @click="showScanOptions = !showScanOptions"
          >
            {{ showScanOptions ? 'Hide scan options' : 'New scan' }}
          </button>
        </div>

        <ScanForm v-show="!store.hasScanned || showScanOptions" :disabled="isBusy" @scan="scan" />

        <template v-if="store.hasScanned">
          <SuggestionSummary />

          <section aria-labelledby="sender-list-heading" class="flex flex-col gap-1.5">
            <h2 id="sender-list-heading" class="font-bold">Senders</h2>
            <SenderGroupCard v-for="group in store.groups" :key="group.key" :group="group" />
            <p v-if="store.groups.length === 0" class="muted">Nothing left from this scan.</p>
          </section>
        </template>
      </template>
    </main>

    <footer
      v-if="store.status === 'ready' && (isBusy || store.selectedIds.size > 0 || store.lastUndo)"
      class="panel-footer"
    >
      <BusyStatus v-if="store.busy" :busy="store.busy" />
      <SelectionBar v-else-if="store.selectedIds.size > 0" />
      <UndoBar v-else-if="store.lastUndo" :entry="store.lastUndo" />
    </footer>
  </div>
</template>
