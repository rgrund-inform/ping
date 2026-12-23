import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

export interface CountUpOptions {
  /** Milliseconds for one run. Default 900. */
  duration?: number
  /** Decimal places the animated value is rounded to. Default 0. */
  decimals?: number
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3
}

/**
 * Animates a number from 0 (later: from its current value) to `target`.
 * Jumps straight to the target when the user prefers reduced motion.
 */
export function useCountUp(target: MaybeRefOrGetter<number>, opts: CountUpOptions = {}): Ref<number> {
  const { duration = 900, decimals = 0 } = opts
  const factor = 10 ** decimals
  const round = (n: number) => Math.round(n * factor) / factor

  const value = ref(0)
  let frame = 0

  function animateTo(to: number) {
    cancelAnimationFrame(frame)
    if (duration <= 0 || prefersReducedMotion()) {
      value.value = round(to)
      return
    }
    const from = value.value
    let startedAt: number | null = null
    const step = (now: number) => {
      startedAt ??= now
      const progress = Math.min((now - startedAt) / duration, 1)
      value.value = round(from + (to - from) * easeOutCubic(progress))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  watch(() => toValue(target), animateTo, { immediate: true })
  onScopeDispose(() => cancelAnimationFrame(frame))

  return value
}
