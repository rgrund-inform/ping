import { useToast } from 'primevue/usetoast'
import { classifyShareError } from '@/lib/shareSheet'

/**
 * The browser's share sheet, with its failures made visible.
 *
 * `canShare` says whether to offer a Share button at all. `share` never
 * throws: closing the sheet is silent, anything else tells the user that
 * nothing was shared — so always keep a Copy button next to it.
 */
export function useShareSheet() {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && !!navigator.share

  async function share(data: ShareData): Promise<void> {
    const started = performance.now()
    try {
      await navigator.share(data)
    } catch (err) {
      if (classifyShareError(err, performance.now() - started) === 'dismissed') return
      toast.add({
        severity: 'warn',
        summary: 'Nothing was shared',
        detail: 'The share sheet did not open in this browser. Use Copy instead.',
        life: 6000,
      })
    }
  }

  return { canShare, share }
}
