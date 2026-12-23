<script setup lang="ts">
import { computed } from 'vue'
import type { BigNumber } from '@/lib/wrapped/types'
import type { SlideOf } from '../slideTypes'
import { estimateEm, fitFontSize } from '../fitText'
import CountUpNumber from './CountUpNumber.vue'

const props = defineProps<{ slide: SlideOf<'numbers'> }>()

/** One number is a hero, two are stacked, three or four become tiles. */
const layout = computed(() => {
  const n = props.slide.items.length
  if (n <= 1) return 'hero'
  return n === 2 ? 'stack' : 'tiles'
})

/** With three tiles the first one takes the full row. */
function isWide(index: number): boolean {
  return props.slide.items.length === 3 && index === 0
}

/** The number at rest, with the affixes at the half size they are rendered in. */
function restingText(item: BigNumber): string {
  const digits = item.value.toLocaleString(undefined, {
    minimumFractionDigits: item.decimals ?? 0,
    maximumFractionDigits: item.decimals ?? 0,
  })
  const affixes = `${item.prefix ?? ''}${item.suffix ?? ''}`
  return digits + affixes.slice(0, Math.ceil(affixes.length / 2))
}

/** The half-width tiles share one size, set by the widest number among them. */
const tileSize = computed(() => {
  let widest = ''
  props.slide.items.forEach((item, i) => {
    const text = restingText(item)
    if (!isWide(i) && estimateEm(text) > estimateEm(widest)) widest = text
  })
  return fitFontSize(widest, { width: 31, min: 1.5, max: 3.4 })
})

function numberSize(item: BigNumber, index: number): string {
  const text = restingText(item)
  if (layout.value === 'hero') return fitFontSize(text, { width: 84, min: 3, max: 10 })
  if (layout.value === 'stack') return fitFontSize(text, { width: 84, min: 2.6, max: 6 })
  return isWide(index) ? fitFontSize(text, { width: 72, min: 2.2, max: 4.5 }) : tileSize.value
}
</script>

<template>
  <div class="w-layout">
    <h2 v-if="slide.title" class="w-title w-rise">{{ slide.title }}</h2>

    <ul class="numbers" :class="`numbers--${layout}`">
      <li
        v-for="(item, i) in slide.items"
        :key="i"
        class="numbers__item w-rise"
        :class="{ 'numbers__item--wide': isWide(i) }"
        :style="{ '--i': i + 1 }"
      >
        <CountUpNumber class="w-display" :item="item" :style="{ fontSize: numberSize(item, i) }" />
        <span class="numbers__label">{{ item.label }}</span>
      </li>
    </ul>

    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': slide.items.length + 1 }">
      {{ slide.text }}
    </p>
  </div>
</template>

<style scoped>
.numbers {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: clamp(0.9rem, 3.4cqh, 2rem);
}

.numbers__item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}

.numbers__label {
  font-size: clamp(1.05rem, 5.4cqw, 1.5rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.numbers--hero .numbers__label {
  font-size: clamp(1.4rem, 7.5cqw, 2.1rem);
  font-weight: 800;
}

.numbers--tiles {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(0.5rem, 2.6cqw, 0.8rem);
}
.numbers--tiles .numbers__item {
  justify-content: flex-end;
  padding: clamp(0.8rem, 4.4cqw, 1.2rem);
  border-radius: 1.25rem;
  background: var(--w-surface);
}
.numbers--tiles .numbers__item--wide {
  grid-column: 1 / -1;
}
.numbers--tiles .numbers__label {
  font-size: clamp(0.85rem, 4cqw, 1.05rem);
  color: var(--w-fg-soft);
}
</style>
