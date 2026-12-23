<script setup lang="ts">
import { computed } from 'vue'
import type { Slide, SlideAction } from '@/lib/wrapped/types'
import SlideBackdrop from './SlideBackdrop.vue'
import CoverSlide from './slides/CoverSlide.vue'
import NumbersSlide from './slides/NumbersSlide.vue'
import RankingSlide from './slides/RankingSlide.vue'
import BarsSlide from './slides/BarsSlide.vue'
import VersusSlide from './slides/VersusSlide.vue'
import StatementSlide from './slides/StatementSlide.vue'
import PickerSlide from './slides/PickerSlide.vue'
import SummarySlide from './slides/SummarySlide.vue'
import './wrapped.css'

/**
 * Renders one slide: theme, background, kicker and note, and the layout for
 * its `kind`. Fills its parent, which must have a definite height.
 *
 * A host that overlays controls can reserve room with custom properties:
 * `--w-top-inset` / `--w-bottom-inset` (extra padding) and `--w-top-row`
 * (height of a control sitting right of the kicker).
 */
const props = defineProps<{ slide: Slide }>()

const emit = defineEmits<{
  pick: [playerId: string]
  action: [id: SlideAction['id']]
}>()

/** Layouts that fill the slide; the background keeps quiet behind them. */
const DENSE_KINDS: Slide['kind'][] = ['ranking', 'bars', 'picker', 'summary']

const dense = computed(() => DENSE_KINDS.includes(props.slide.kind))
</script>

<template>
  <section class="w-slide" :data-wrapped-theme="slide.theme" :data-kind="slide.kind">
    <SlideBackdrop :seed="slide.id" :quiet="dense" :ball-on-top="slide.kind === 'cover'" />

    <div class="frame">
      <header class="frame__top">
        <p v-if="slide.kicker" class="w-kicker w-rise">{{ slide.kicker }}</p>
      </header>

      <CoverSlide v-if="slide.kind === 'cover'" :slide="slide" />
      <NumbersSlide v-else-if="slide.kind === 'numbers'" :slide="slide" />
      <RankingSlide v-else-if="slide.kind === 'ranking'" :slide="slide" />
      <BarsSlide v-else-if="slide.kind === 'bars'" :slide="slide" />
      <VersusSlide v-else-if="slide.kind === 'versus'" :slide="slide" />
      <StatementSlide v-else-if="slide.kind === 'statement'" :slide="slide" />
      <PickerSlide
        v-else-if="slide.kind === 'picker'"
        :slide="slide"
        @pick="(playerId) => emit('pick', playerId)"
      />
      <SummarySlide
        v-else-if="slide.kind === 'summary'"
        :slide="slide"
        @action="(id) => emit('action', id)"
      />

      <p v-if="slide.note" class="w-note w-rise frame__note">{{ slide.note }}</p>
    </div>
  </section>
</template>

<style scoped>
.frame {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: clamp(0.5rem, 1.8cqh, 1rem);
  padding: calc(var(--w-top-inset, 0px) + 0.5rem) clamp(1.1rem, 6cqw, 1.75rem)
    calc(var(--w-bottom-inset, 0px) + 1.1rem);
}

/* Always there, even without a kicker: it keeps the content clear of the host's close button. */
.frame__top {
  flex: none;
  display: flex;
  align-items: center;
  min-height: var(--w-top-row, 0px);
  padding-right: var(--w-top-row, 0px);
}

.frame__note {
  flex: none;
  --i: 9;
}
</style>
