<script setup lang="ts">
import { computed } from 'vue'
import type { Bar } from '@/lib/wrapped/types'
import type { SlideOf } from '../slideTypes'
import { fitFontSize } from '../fitText'

const props = defineProps<{ slide: SlideOf<'bars'> }>()

const max = computed(() => Math.max(...props.slide.bars.map((b) => b.value), 0))

/** Bar height as a share of the tallest bar, 0..1. */
function ratio(bar: Bar): number {
  return max.value > 0 ? Math.max(bar.value, 0) / max.value : 0
}

const headlineSize = computed(() =>
  fitFontSize(props.slide.headline ?? '', { width: 84, maxLines: 2, min: 1.6, max: 3.6 }),
)

const chartLabel = computed(() => props.slide.bars.map((b) => `${b.label}: ${b.value}`).join(', '))
</script>

<template>
  <div class="w-layout">
    <h2 class="w-title w-rise bars__title" :class="{ 'bars__title--small': slide.headline }">
      {{ slide.title }}
    </h2>
    <p v-if="slide.headline" class="w-display w-rise" :style="{ fontSize: headlineSize, '--i': 1 }">
      {{ slide.headline }}
    </p>

    <div
      class="bars w-rise"
      role="img"
      :aria-label="chartLabel"
      :style="{ '--n': slide.bars.length, '--i': 2 }"
    >
      <!--
        Each column splits its free height between a spacer and the bar by
        flex-grow, which needs no fixed chart height.
      -->
      <div
        v-for="(bar, i) in slide.bars"
        :key="i"
        class="bars__col"
        :class="{ 'bars__col--highlight': bar.highlight, 'bars__col--empty': bar.value <= 0 }"
        :style="{ '--b': i }"
      >
        <div :style="{ flexGrow: 1 - ratio(bar) }" />
        <span class="bars__value">{{ bar.value.toLocaleString() }}</span>
        <div class="bars__bar" :style="{ flexGrow: ratio(bar) }" />
        <span class="bars__label">{{ bar.label }}</span>
      </div>
    </div>

    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': 3 }">{{ slide.text }}</p>
  </div>
</template>

<style scoped>
/* With a headline the title is only the chart's caption. */
.bars__title--small {
  font-size: clamp(1rem, 4.6cqw, 1.2rem);
  font-weight: 700;
  letter-spacing: 0;
  color: var(--w-fg-soft);
}

.bars {
  flex: 1 1 0;
  min-height: 7rem;
  max-height: 42cqh;
  display: flex;
  justify-content: center;
  gap: clamp(2px, 1.5cqw, 0.6rem);
}

.bars__col {
  flex: 1 1 0;
  min-width: 0;
  max-width: 3.5rem;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: center;
  /* Sized by the number of bars, so twelve months still fit a 320 px phone. */
  font-size: clamp(0.5rem, calc(36cqw / var(--n)), 0.95rem);
  font-variant-numeric: tabular-nums;
}

.bars__value {
  font-weight: 800;
  line-height: 1.5;
  white-space: nowrap;
}

.bars__bar {
  flex-basis: 0;
  min-height: 3px;
  border-radius: clamp(3px, 1.2cqw, 8px) clamp(3px, 1.2cqw, 8px) 2px 2px;
  background: color-mix(in srgb, var(--w-fg) 38%, transparent);
  transform-origin: bottom;
  animation: w-grow-y 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: calc(350ms + var(--b) * 45ms);
}

.bars__label {
  margin-top: 0.4rem;
  font-size: 0.9em;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  color: var(--w-fg-soft);
}

.bars__col--highlight .bars__bar {
  background: var(--w-accent);
}
.bars__col--highlight .bars__label {
  font-weight: 800;
  color: var(--w-fg);
}

.bars__col--empty .bars__value {
  opacity: 0.55;
}
</style>
