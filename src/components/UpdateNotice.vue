<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { watchForUpdate } from '@/lib/appUpdate'

// True while a newer version is being installed. The service worker reloads the
// page as soon as that version has taken over (public/sw-update.js); without a
// word, that reload comes out of nowhere.
const updating = ref(false)

onMounted(async () => {
  if (!('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return
    watchForUpdate(registration, (value) => {
      updating.value = value
    })
  } catch {
    // Nothing to watch. Updates still arrive, just unannounced.
  }
})
</script>

<template>
  <!--
    Sits under the header, in the page flow, so the header stays usable. On a
    scrolled page it sticks to the top edge. The full-screen Wrapped story
    covers it.
  -->
  <div v-if="updating" class="update-notice" role="status">
    <span>Updating Ping. The page reloads in a moment.</span>
    <span class="update-notice__track" aria-hidden="true">
      <span class="update-notice__bar" />
    </span>
  </div>
</template>

<style scoped>
.update-notice {
  position: sticky;
  top: 0;
  /* Above the page while stuck, below the story (50) and PrimeVue's overlays. */
  z-index: 10;
  flex: none;
  overflow: hidden;
  padding: 0.5625rem 1rem 0.6875rem;
  background: var(--p-primary-50);
  color: var(--p-primary-700);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.3;
}

.app-theme-dark .update-notice {
  /* A dark teal that is opaque, so a scrolled page does not show through. */
  background: color-mix(in srgb, var(--p-primary-700) 60%, var(--p-content-background));
  color: var(--p-primary-50);
}

.update-notice__track {
  position: absolute;
  inset: auto 0 0 0;
  height: 2px;
  background: color-mix(in srgb, var(--p-primary-400) 25%, transparent);
}

.update-notice__bar {
  display: block;
  width: 30%;
  height: 100%;
  background: var(--p-primary-400);
  animation: update-notice-slide 1.4s ease-in-out infinite;
}

@keyframes update-notice-slide {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(340%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .update-notice__bar {
    width: 100%;
    animation: none;
  }
}
</style>
