<script setup lang="ts">
import { computed } from 'vue'
import type { SlideOf } from '../slideTypes'
import { estimateEm, fitFontSize } from '../fitText'

const props = defineProps<{ slide: SlideOf<'versus'> }>()

/** Both scores share one size, set by the wider of the two. */
const scoreSize = computed(() => {
  const { left, right } = props.slide
  const wider = estimateEm(left.score) >= estimateEm(right.score) ? left.score : right.score
  return fitFontSize(wider, { width: 33, min: 2, max: 7 })
})

/** Likewise for the names: the longer one decides, so the two sides match. */
const nameSize = computed(() => {
  const { left, right } = props.slide
  const longer = estimateEm(left.name) >= estimateEm(right.name) ? left.name : right.name
  return fitFontSize(longer, { width: 36, maxLines: 3, min: 0.9, max: 1.5 })
})
</script>

<template>
  <div class="w-layout">
    <h2 class="w-title w-rise">{{ slide.title }}</h2>

    <div class="versus" :style="{ '--name-size': nameSize }">
      <div class="versus__side w-rise" :style="{ '--i': 1 }">
        <span class="versus__name">{{ slide.left.name }}</span>
        <span class="w-display versus__score" :style="{ fontSize: scoreSize }">{{ slide.left.score }}</span>
      </div>

      <span class="versus__vs w-rise" :style="{ '--i': 2 }" aria-label="versus">vs</span>

      <div class="versus__side versus__side--right w-rise" :style="{ '--i': 3 }">
        <span class="versus__name">{{ slide.right.name }}</span>
        <span class="w-display versus__score" :style="{ fontSize: scoreSize }">{{ slide.right.score }}</span>
      </div>
    </div>

    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': 4 }">{{ slide.text }}</p>
  </div>
</template>

<style scoped>
.versus {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: clamp(0.4rem, 2.5cqw, 0.9rem);
  padding-block: clamp(0.5rem, 3cqh, 2rem);
}

.versus__side {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}
.versus__side--right {
  text-align: right;
}

.versus__name {
  font-size: var(--name-size);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
  /* A long name wraps, then is cut after three lines. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

.versus__score {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.versus__vs {
  align-self: end;
  display: grid;
  place-items: center;
  width: 2.4rem;
  aspect-ratio: 1;
  /* Sits on the middle of the score line. */
  margin-bottom: 0.4rem;
  border-radius: 50%;
  background: var(--w-accent);
  color: var(--w-on-accent);
  font-size: 0.85rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
</style>
