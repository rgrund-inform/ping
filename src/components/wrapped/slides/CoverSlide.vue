<script setup lang="ts">
import { computed } from 'vue'
import type { SlideOf } from '../slideTypes'
import { fitFontSize } from '../fitText'

const props = defineProps<{ slide: SlideOf<'cover'> }>()

const titleSize = computed(() =>
  fitFontSize(props.slide.title, { width: 84, maxLines: 3, min: 2.4, max: 6.5 }),
)
</script>

<template>
  <div class="w-layout cover">
    <h1 class="w-display w-rise cover__title" :style="{ fontSize: titleSize, '--i': 1 }">
      {{ slide.title }}
    </h1>
    <p v-if="slide.subtitle" class="w-rise cover__subtitle" :style="{ '--i': 2 }">
      {{ slide.subtitle }}
    </p>
    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': 3 }">{{ slide.text }}</p>

    <p class="w-rise cover__hint" :style="{ '--i': 6 }">
      <span class="cover__pulse">Tap to continue <i class="pi pi-arrow-right" aria-hidden="true" /></span>
    </p>
  </div>
</template>

<style scoped>
/* Poster layout: everything sits in the lower half, the ball flies above. */
.cover {
  justify-content: flex-end;
}

.cover__title {
  /* Keeps a very long title from pushing the rest off the slide. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
  /* Room for descenders, which the tight line-height would clip. */
  padding-bottom: 0.08em;
}

.cover__subtitle {
  margin: 0;
  font-size: clamp(1.35rem, 7cqw, 2rem);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--w-accent);
  text-wrap: balance;
  overflow-wrap: anywhere;
}

.cover__hint {
  margin: clamp(1rem, 6cqh, 3.5rem) 0 0;
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.cover__pulse {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  animation: cover-pulse 2.2s ease-in-out 1.2s infinite;
}
.cover__pulse .pi {
  font-size: 0.8em;
}

@keyframes cover-pulse {
  50% {
    opacity: 0.45;
    transform: translateX(0.25rem);
  }
}
</style>
