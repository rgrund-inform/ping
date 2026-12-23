<script setup lang="ts">
import { computed } from 'vue'
import type { SlideAction } from '@/lib/wrapped/types'
import type { SlideOf } from '../slideTypes'
import { fitFontSize } from '../fitText'

const props = defineProps<{ slide: SlideOf<'summary'> }>()

const emit = defineEmits<{ action: [id: SlideAction['id']] }>()

const titleSize = computed(() =>
  fitFontSize(props.slide.title, { width: 72, maxLines: 2, min: 1.6, max: 3.2 }),
)

/** Values are mostly short numbers, but can be a name. */
function valueSize(value: string): string {
  return fitFontSize(value, { width: 33, maxLines: 2, min: 0.95, max: 1.6 })
}
</script>

<template>
  <div class="w-layout summary w-scroll" data-story-scroll>
    <!-- The share card: the part of the slide that is meant to be screenshotted. -->
    <article class="summary__card w-rise">
      <header class="summary__head">
        <span class="summary__ball" aria-hidden="true" />
        <span v-if="slide.badge" class="summary__badge">{{ slide.badge }}</span>
      </header>

      <h2 class="w-display summary__title" :style="{ fontSize: titleSize }">{{ slide.title }}</h2>
      <p v-if="slide.subtitle" class="summary__subtitle">{{ slide.subtitle }}</p>

      <dl class="summary__stats">
        <div v-for="(stat, i) in slide.stats" :key="i" class="summary__stat">
          <dt>{{ stat.label }}</dt>
          <dd :style="{ fontSize: valueSize(stat.value) }">{{ stat.value }}</dd>
        </div>
      </dl>
    </article>

    <div
      v-if="slide.actions.length"
      class="summary__actions w-rise"
      :class="{ 'summary__actions--odd': slide.actions.length % 2 === 1 }"
      :style="{ '--i': 3 }"
    >
      <button
        v-for="(action, i) in slide.actions"
        :key="action.id"
        type="button"
        class="w-btn"
        :class="{ 'w-btn--primary': i === 0 }"
        @click="emit('action', action.id)"
      >
        <i :class="action.icon" aria-hidden="true" />
        <span>{{ action.label }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Spacing follows the slide's height, so eight stats and the actions fit a 320 × 568 phone. */
.summary {
  gap: clamp(0.5rem, 1.8cqh, 1.25rem);
  /* `safe` keeps the top reachable when the card is taller than a small phone. */
  justify-content: safe center;
}

.summary__card {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: clamp(0.3rem, 1.2cqh, 0.9rem);
  padding: clamp(0.85rem, 5cqw, 1.5rem);
  border-radius: 1.5rem;
  background: var(--w-panel);
  box-shadow:
    inset 0 0 0 1px var(--w-fg-faint),
    0 18px 40px rgb(0 0 0 / 0.18);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}

.summary__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 1.75rem;
}

.summary__ball {
  flex: none;
  width: 1.4rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--w-accent);
}

.summary__badge {
  min-width: 0;
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  background: var(--w-accent);
  color: var(--w-on-accent);
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary__title {
  line-height: 1;
  padding-bottom: 0.06em;
}

.summary__subtitle {
  margin: 0;
  font-size: clamp(0.95rem, 4.4cqw, 1.15rem);
  font-weight: 600;
  line-height: 1.25;
  color: var(--w-fg-soft);
  overflow-wrap: anywhere;
}

.summary__stats {
  margin: 0.25rem 0 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(0.4rem, 1.5cqh, 1rem) 1rem;
}

/* Value above its label, while the markup keeps dt before dd. */
.summary__stat {
  display: flex;
  flex-direction: column-reverse;
  gap: 0.1rem;
  min-width: 0;
}
.summary__stat dt {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--w-fg-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.summary__stat dd {
  margin: 0;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  /* The size is fitted to two lines; this is the guard if the estimate is off. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.summary__actions {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
/* An odd number of actions: the primary one takes the full row. */
.summary__actions--odd > :first-child {
  grid-column: 1 / -1;
}
</style>
