<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import ReviewView from '@/app/triage/feature/components/ReviewView.vue';

const themeKey = 'winnow.theme';
const darkMode = ref(true);

try {
  darkMode.value = localStorage.getItem(themeKey) !== 'light';
} catch {
  // The side panel still works with the default when storage is unavailable.
}

watchEffect(() => {
  const theme = darkMode.value ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;

  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    // The theme can still be changed for the current session.
  }
});
</script>

<template>
  <ReviewView>
    <template #header-actions>
      <label class="theme-switch">
        <span>Dark mode</span>
        <input v-model="darkMode" type="checkbox" role="switch" />
      </label>
    </template>
  </ReviewView>
</template>
