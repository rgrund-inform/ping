<script setup lang="ts">
import { computed } from 'vue'
import type { BigNumber } from '@/lib/wrapped/types'
import { useCountUp } from '@/composables/useCountUp'

/** One `BigNumber` counting up from 0, with its prefix and suffix set smaller. */
const props = defineProps<{ item: BigNumber }>()

const decimals = computed(() => props.item.decimals ?? 0)

const animated = useCountUp(() => props.item.value, { decimals: decimals.value })

const format = computed(
  () =>
    new Intl.NumberFormat(undefined, {
      minimumFractionDigits: decimals.value,
      maximumFractionDigits: decimals.value,
    }),
)

/** What a screen reader gets instead of the running digits. */
const finalText = computed(
  () => `${props.item.prefix ?? ''}${format.value.format(props.item.value)}${props.item.suffix ?? ''}`,
)
</script>

<template>
  <span class="count">
    <span class="sr-only">{{ finalText }}</span>
    <span aria-hidden="true">
      <span v-if="item.prefix" class="count__affix">{{ item.prefix }}</span
      >{{ format.format(animated) }}<span v-if="item.suffix" class="count__affix">{{ item.suffix }}</span>
    </span>
  </span>
</template>

<style scoped>
.count {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.count__affix {
  font-size: 0.5em;
  letter-spacing: -0.02em;
  margin-inline: 0.08em;
}
</style>
