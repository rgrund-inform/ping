import type { Slide } from '@/lib/wrapped/types'

/** The member of the `Slide` union with the given `kind`. */
export type SlideOf<K extends Slide['kind']> = Extract<Slide, { kind: K }>
