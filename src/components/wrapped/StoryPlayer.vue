<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Slide, SlideAction } from '@/lib/wrapped/types'
import WrappedSlide from './WrappedSlide.vue'
import './wrapped.css'

/**
 * Full-screen, tap-through story. Shows one slide at a time; the parent owns
 * the slides and the current index (`v-model`). There is no auto-advance.
 */
const props = defineProps<{
  slides: Slide[]
  /** Index of the current slide. */
  modelValue: number
  /** Something is open on top of the story (a dialog): its keys are not for the story. */
  paused?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [index: number]
  close: []
  pick: [playerId: string]
  action: [id: SlideAction['id']]
  /** The user advanced past the last slide. */
  end: []
}>()

/** Share of the slide's width, from the left, that goes back on tap. */
const PREVIOUS_ZONE = 0.35
/** A touch must travel this far (px), mostly sideways, to count as a swipe. */
const SWIPE_MIN_DISTANCE = 40
/** Elements that handle their own clicks and key presses. */
const INTERACTIVE = 'button, a, input, select, textarea'

const root = ref<HTMLElement | null>(null)
const card = ref<HTMLElement | null>(null)

const index = computed(() => Math.min(Math.max(props.modelValue, 0), props.slides.length - 1))
const current = computed<Slide | undefined>(() => props.slides[index.value])

// ---- navigation ----

/** Drives the direction of the slide transition. */
const direction = ref<'forward' | 'back'>('forward')
watch(
  () => props.modelValue,
  (to, from) => (direction.value = to >= from ? 'forward' : 'back'),
)

function next() {
  if (index.value >= props.slides.length - 1) emit('end')
  else emit('update:modelValue', index.value + 1)
}

function previous() {
  if (index.value > 0) emit('update:modelValue', index.value - 1)
}

/** True when the tap belongs to something inside the slide, not to navigation. */
function isHandledBySlide(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest(INTERACTIVE)) return true
  // A list only claims taps while it actually scrolls.
  const scroller = target.closest('[data-story-scroll]')
  return scroller !== null && scroller.scrollHeight > scroller.clientHeight + 1
}

function onTap(event: MouseEvent) {
  // Some browsers still send a click after a swipe.
  if (performance.now() - lastSwipeAt < 400) return
  if (isHandledBySlide(event.target) || !card.value) return
  const rect = card.value.getBoundingClientRect()
  const position = (event.clientX - rect.left) / rect.width
  if (position < PREVIOUS_ZONE) previous()
  else next()
}

// ---- swipe ----

let touchStart: { x: number; y: number } | null = null
let lastSwipeAt = -Infinity

function onTouchStart(event: TouchEvent) {
  const touch = event.touches.length === 1 ? event.touches[0] : null
  touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null
}

function onTouchEnd(event: TouchEvent) {
  const start = touchStart
  const touch = event.changedTouches[0]
  touchStart = null
  if (!start || !touch) return
  const dx = touch.clientX - start.x
  const dy = touch.clientY - start.y
  // Mostly vertical movement is scrolling inside a slide.
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return
  lastSwipeAt = performance.now()
  if (dx < 0) next()
  else previous()
}

// ---- keyboard ----

function onKeydown(event: KeyboardEvent) {
  if (props.paused) return
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  // Only controls of the story count; a focused button of the page behind must not fire.
  const onControl =
    event.target instanceof Element &&
    root.value?.contains(event.target) === true &&
    event.target.closest(INTERACTIVE) !== null
  switch (event.key) {
    case 'ArrowRight':
      next()
      break
    case 'ArrowLeft':
      previous()
      break
    case ' ':
    case 'Enter':
      // A focused button keeps its own Enter/Space.
      if (onControl) return
      next()
      break
    case 'Escape':
      emit('close')
      break
    default:
      return
  }
  event.preventDefault()
}

// ---- page scroll lock ----

let unlockScroll: (() => void) | null = null

/** Stops the page behind the story from scrolling; returns the undo. */
function lockPageScroll(): () => void {
  const elements = [document.documentElement, document.body]
  const before = elements.map((el) => el.style.overflow)
  for (const el of elements) el.style.overflow = 'hidden'
  return () => elements.forEach((el, i) => (el.style.overflow = before[i]))
}

onMounted(() => {
  unlockScroll = lockPageScroll()
  window.addEventListener('keydown', onKeydown)
  root.value?.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  unlockScroll?.()
})
</script>

<template>
  <div
    v-if="current"
    ref="root"
    class="story"
    :data-wrapped-theme="current.theme"
    role="dialog"
    aria-modal="true"
    aria-label="Story"
    tabindex="-1"
  >
    <!-- Wide screens only: the room around the card, tinted by the slide's theme. -->
    <Transition name="story-fade">
      <div :key="current.theme" class="story__backdrop" :data-wrapped-theme="current.theme" />
    </Transition>

    <div class="story__stage">
      <div
        ref="card"
        class="story__card"
        @click="onTap"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
        @touchcancel.passive="touchStart = null"
      >
        <div class="story__slides" aria-live="polite">
          <!-- Keyed by slide id, so every slide mounts fresh and replays its entrance. -->
          <Transition :name="`story-${direction}`">
            <WrappedSlide
              :key="current.id"
              class="story__slide"
              :slide="current"
              @pick="(playerId) => emit('pick', playerId)"
              @action="(id) => emit('action', id)"
            />
          </Transition>
        </div>

        <div class="story__chrome">
          <div
            class="story__progress"
            role="progressbar"
            aria-valuemin="1"
            :aria-valuemax="slides.length"
            :aria-valuenow="index + 1"
            :aria-label="`Slide ${index + 1} of ${slides.length}`"
          >
            <span
              v-for="(slide, i) in slides"
              :key="slide.id"
              class="story__segment"
              :class="{ 'story__segment--done': i <= index }"
            />
          </div>
          <button type="button" class="story__close" aria-label="Close" @click.stop="emit('close')">
            <i class="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Pointer devices get visible buttons; touch devices tap and swipe. -->
      <button
        type="button"
        class="story__nav story__nav--previous"
        aria-label="Previous slide"
        :disabled="index === 0"
        @click="previous"
      >
        <i class="pi pi-chevron-left" aria-hidden="true" />
      </button>
      <button type="button" class="story__nav story__nav--next" aria-label="Next slide" @click="next">
        <i class="pi pi-chevron-right" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.story {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  background: #05070b;
  color: var(--w-fg);
  outline: none;
  overscroll-behavior: contain;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.story__backdrop {
  display: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(rgb(5 7 11 / 0.66), rgb(5 7 11 / 0.84)), var(--w-bg);
}

/* Phones: the slide is the screen. */
.story__stage {
  position: relative;
  width: 100%;
  height: 100dvh;
}

.story__card {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* Vertical scrolling inside a slide stays native; sideways movement is ours. */
  touch-action: pan-y;
  cursor: pointer;
  /* Read by WrappedSlide: room for the progress bar and the close button. */
  --w-top-inset: calc(env(safe-area-inset-top, 0px) + 1.1rem);
  --w-bottom-inset: env(safe-area-inset-bottom, 0px);
  --w-top-row: 2.5rem;
}

.story__slides {
  position: absolute;
  inset: 0;
}

.story__slide {
  position: absolute;
  inset: 0;
}

/* ---- progress + close ---- */

.story__chrome {
  position: absolute;
  inset: 0 0 auto;
  padding: calc(env(safe-area-inset-top, 0px) + 0.625rem) 0.75rem 0;
  /* Only the close button takes clicks; the rest falls through to the slide. */
  pointer-events: none;
}

.story__progress {
  display: flex;
  gap: 3px;
}

.story__segment {
  flex: 1;
  height: 3px;
  border-radius: 999px;
  background: var(--w-fg-faint);
  transition: background-color 0.25s ease;
}
.story__segment--done {
  background: var(--w-fg);
}

.story__close {
  pointer-events: auto;
  position: absolute;
  top: calc(env(safe-area-inset-top, 0px) + 1.1rem);
  right: 0.5rem;
  width: 2.5rem;
  height: 2.5rem;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--w-fg);
  font-size: 1.05rem;
  cursor: pointer;
}
.story__close:hover {
  background: var(--w-surface);
}

/* ---- previous / next buttons ---- */

.story__nav {
  display: none;
  position: absolute;
  top: 50%;
  width: 2.5rem;
  height: 2.5rem;
  translate: 0 -50%;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.28);
  color: #fff;
  /* On top of the slide they stay faint until pointed at. */
  opacity: 0.65;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    opacity 0.15s ease;
}
.story__nav:hover,
.story__nav:focus-visible {
  background: rgb(0 0 0 / 0.5);
  opacity: 1;
}
.story__nav:disabled {
  opacity: 0;
  pointer-events: none;
}
.story__nav--previous {
  left: 0.5rem;
}
.story__nav--next {
  right: 0.5rem;
}

/* Only beside the card: on a narrow window they would sit on top of the content. */
@media (hover: hover) and (pointer: fine) and (min-width: 40rem) and (min-height: 30rem) {
  .story__nav {
    display: grid;
  }
}

.story__close:focus-visible,
.story__nav:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

/* ---- wide screens: a portrait card in the middle ---- */

@media (min-width: 40rem) and (min-height: 30rem) {
  .story__backdrop {
    display: block;
  }

  .story__stage {
    width: 28rem;
    height: min(100dvh - 2rem, 52rem);
  }

  .story__card {
    border-radius: 1.75rem;
    box-shadow: 0 30px 80px rgb(0 0 0 / 0.55);
  }

  /* Beside the card instead of on top of it. */
  .story__nav {
    background: rgb(255 255 255 / 0.12);
    opacity: 1;
  }
  .story__nav:hover,
  .story__nav:focus-visible {
    background: rgb(255 255 255 / 0.24);
  }
  .story__nav--previous {
    left: -3.5rem;
  }
  .story__nav--next {
    right: -3.5rem;
  }
}

/* ---- slide change: fade + a short slide in the direction of travel ---- */

.story-forward-enter-active,
.story-forward-leave-active,
.story-back-enter-active,
.story-back-leave-active {
  transition:
    opacity 0.28s ease,
    transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.story-forward-leave-active,
.story-back-leave-active {
  pointer-events: none;
}
.story-forward-enter-from,
.story-back-leave-to {
  opacity: 0;
  transform: translateX(1.5rem);
}
.story-forward-leave-to,
.story-back-enter-from {
  opacity: 0;
  transform: translateX(-1.5rem);
}

.story-fade-enter-active,
.story-fade-leave-active {
  transition: opacity 0.4s ease;
}
.story-fade-enter-from,
.story-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .story-forward-enter-active,
  .story-forward-leave-active,
  .story-back-enter-active,
  .story-back-leave-active,
  .story-fade-enter-active,
  .story-fade-leave-active,
  .story__segment {
    transition: none;
  }
}
</style>
