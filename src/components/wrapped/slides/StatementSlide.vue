<script setup lang="ts">
import { computed } from 'vue'
import type { SlideOf } from '../slideTypes'
import { fitFontSize } from '../fitText'

const props = defineProps<{ slide: SlideOf<'statement'> }>()

const bigSize = computed(() => fitFontSize(props.slide.big, { width: 84, maxLines: 3, min: 2, max: 7 }))
</script>

<template>
  <div class="w-layout">
    <h2 class="w-rise statement__title">{{ slide.title }}</h2>
    <p class="w-display w-rise statement__big" :style="{ fontSize: bigSize, '--i': 1 }">
      {{ slide.big }}
    </p>
    <span class="w-rise statement__rule" :style="{ '--i': 2 }" aria-hidden="true" />
    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': 3 }">{{ slide.text }}</p>
  </div>
</template>

<style scoped>
.statement__title {
  margin: 0;
  font-size: clamp(1.1rem, 5.4cqw, 1.5rem);
  font-weight: 700;
  line-height: 1.2;
  color: var(--w-fg-soft);
  text-wrap: balance;
  overflow-wrap: anywhere;
}

.statement__big {
  /* The size is fitted to three lines; this is the guard if the estimate is off. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  /* Room for descenders, which the tight line-height would clip. */
  padding-bottom: 0.08em;
}

.statement__rule {
  width: 3.5rem;
  height: 0.45rem;
  border-radius: 999px;
  background: var(--w-accent);
}
</style>
