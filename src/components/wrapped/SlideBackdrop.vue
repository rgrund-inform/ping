<script setup lang="ts">
import { computed } from 'vue'

/**
 * Decorative background of a slide: two blurred blobs, a ring and a bouncing
 * table-tennis ball with its dashed trail. Colours come from the slide theme.
 */
const props = defineProps<{
  /** Picks one of the arrangements, so neighbouring slides differ. */
  seed: string
  /** Fades the ball out of the way on slides that are full of content. */
  quiet?: boolean
  /** Keeps the ball in the upper part, for layouts that sit at the bottom. */
  ballOnTop?: boolean
}>()

const VARIANTS = 4

const variant = computed(() => {
  let hash = 0
  for (const ch of props.seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash % VARIANTS
})

/** Variants 1 and 2 put the ball at the bottom. */
const ballAtBottom = computed(() => !props.ballOnTop && (variant.value === 1 || variant.value === 2))
</script>

<template>
  <div
    class="bg"
    :class="{ 'bg--quiet': quiet, 'bg--ball-bottom': ballAtBottom }"
    :data-variant="variant"
    aria-hidden="true"
  >
    <span class="bg__blob bg__blob--a" />
    <span class="bg__blob bg__blob--b" />
    <span class="bg__ring" />
    <!-- A ball that has just bounced off the table. -->
    <svg class="bg__ball" viewBox="0 0 200 120" fill="none">
      <path class="bg__trail" d="M6 34 Q52 -8 82 100 Q120 2 164 54" />
      <path class="bg__table" d="M44 104 H124" />
      <circle class="bg__dot" cx="170" cy="60" r="11" />
    </svg>
  </div>
</template>

<style scoped>
.bg {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.bg__blob {
  position: absolute;
  width: 85cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  filter: blur(56px);
  opacity: 0.55;
  will-change: transform;
}
.bg__blob--a {
  background: var(--w-blob-a);
  top: -28cqw;
  right: -34cqw;
  animation: bg-drift-a 17s ease-in-out infinite alternate;
}
.bg__blob--b {
  background: var(--w-blob-b);
  bottom: -30cqw;
  left: -36cqw;
  animation: bg-drift-b 21s ease-in-out infinite alternate;
}

.bg__ring {
  position: absolute;
  width: 70cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 2px solid var(--w-fg-faint);
  opacity: 0.6;
  right: -30cqw;
  bottom: 9cqh;
  animation: bg-float 13s ease-in-out infinite alternate;
}

.bg__ball {
  position: absolute;
  /* The height cap keeps it small on a landscape phone. */
  width: min(46cqw, 34cqh);
  right: 5cqw;
  top: 9cqh;
  overflow: visible;
  opacity: 0.9;
  animation: bg-float 9s ease-in-out infinite alternate;
}
.bg__trail,
.bg__table {
  stroke: var(--w-fg);
  stroke-width: 2.5;
  stroke-linecap: round;
  opacity: 0.4;
}
.bg__trail {
  stroke-dasharray: 1 9;
}
.bg__dot {
  fill: var(--w-accent);
}
.bg--quiet .bg__ball {
  opacity: 0.22;
}
/* High enough to clear a two-line note. */
.bg--ball-bottom .bg__ball {
  top: auto;
  bottom: 10cqh;
}

/* Arrangements. Variant 0 is the default above. */
.bg[data-variant='1'] .bg__blob--a {
  right: auto;
  left: -34cqw;
}
.bg[data-variant='1'] .bg__blob--b {
  left: auto;
  right: -36cqw;
}
.bg[data-variant='1'] .bg__ring {
  right: auto;
  left: -34cqw;
  bottom: auto;
  top: 16cqh;
}

.bg[data-variant='2'] .bg__ring {
  width: 96cqw;
  right: -48cqw;
  bottom: -20cqw;
}
.bg[data-variant='2'] .bg__ball {
  right: auto;
  left: 5cqw;
  scale: -1 1;
}

.bg[data-variant='3'] .bg__blob--a {
  top: 24cqh;
}
.bg[data-variant='3'] .bg__ring {
  width: 50cqw;
  right: auto;
  left: -18cqw;
  bottom: -14cqw;
}

@keyframes bg-drift-a {
  to {
    transform: translate(-14cqw, 10cqh) scale(1.15);
  }
}
@keyframes bg-drift-b {
  to {
    transform: translate(16cqw, -8cqh) scale(0.9);
  }
}
@keyframes bg-float {
  from {
    transform: translateY(-1.2cqh) rotate(-2deg);
  }
  to {
    transform: translateY(1.2cqh) rotate(2deg);
  }
}
</style>
