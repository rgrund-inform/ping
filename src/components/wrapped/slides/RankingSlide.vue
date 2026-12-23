<script setup lang="ts">
import type { SlideOf } from '../slideTypes'

defineProps<{ slide: SlideOf<'ranking'> }>()

/** `share` as a bar width; even a zero stays visible as a stub. */
function barWidth(share: number): string {
  const clamped = Math.min(Math.max(share, 0), 1)
  return `${Math.max(clamped * 100, 2)}%`
}
</script>

<template>
  <div class="w-layout">
    <h2 class="w-title w-rise">{{ slide.title }}</h2>

    <ol class="rank w-scroll" :class="{ 'rank--compact': slide.rows.length > 5 }" data-story-scroll>
      <li
        v-for="(row, i) in slide.rows"
        :key="i"
        class="rank__row w-rise"
        :class="{ 'rank__row--first': i === 0, 'rank__row--highlight': row.highlight }"
        :style="{ '--i': i + 1 }"
      >
        <span class="rank__pos">{{ i + 1 }}</span>
        <div class="rank__main">
          <div class="rank__line">
            <span class="rank__name">{{ row.name }}</span>
            <span class="rank__value">{{ row.value }}</span>
          </div>
          <div v-if="row.detail" class="rank__detail">{{ row.detail }}</div>
          <div class="rank__track">
            <div class="rank__fill" :style="{ width: barWidth(row.share) }" />
          </div>
        </div>
      </li>
    </ol>

    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': slide.rows.length + 1 }">
      {{ slide.text }}
    </p>
  </div>
</template>

<style scoped>
.rank {
  list-style: none;
  margin: 0 -0.6rem;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.rank__row {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.6rem;
  border-radius: 0.9rem;
}

.rank__pos {
  flex: none;
  width: 1.6rem;
  text-align: center;
  font-size: 1.25rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.rank__main {
  flex: 1;
  min-width: 0;
}

.rank__line {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  font-size: clamp(1rem, 4.8cqw, 1.2rem);
  font-weight: 700;
  line-height: 1.25;
}

.rank__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rank__value {
  flex: none;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rank__detail {
  font-size: 0.8rem;
  color: var(--w-fg-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rank__track {
  height: 0.4rem;
  margin-top: 0.35rem;
  border-radius: 999px;
  background: var(--w-surface);
  overflow: hidden;
}

.rank__fill {
  height: 100%;
  border-radius: inherit;
  background: color-mix(in srgb, var(--w-fg) 75%, transparent);
  transform-origin: left;
  animation: w-grow-x 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  /* Starts once the row itself has arrived. */
  animation-delay: calc(var(--i) * 90ms + 250ms);
}

/* The winner: bigger, and everything that carries a colour is the accent. */
.rank__row--first .rank__line {
  font-size: clamp(1.3rem, 6.6cqw, 1.7rem);
  font-weight: 900;
  letter-spacing: -0.02em;
}
.rank__row--first .rank__pos {
  font-size: 1.9rem;
  color: var(--w-accent);
  opacity: 1;
}
.rank__row--first .rank__fill {
  background: var(--w-accent);
}
.rank__row--first .rank__track {
  height: 0.55rem;
}

.rank__row--highlight {
  background: var(--w-surface-strong);
  box-shadow: inset 0 0 0 2px var(--w-accent);
}
.rank__row--highlight .rank__pos {
  opacity: 1;
}

/* More than five rows: tighter, so eight still fit a tall phone without scrolling. */
.rank--compact .rank__row {
  padding-block: 0.3rem;
}
.rank--compact .rank__track {
  margin-top: 0.25rem;
}
</style>
