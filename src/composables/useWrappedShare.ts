import { useToast } from 'primevue/usetoast'
import { useSyncStore } from '@/stores/sync'
import { buildJoinUrl } from '@/lib/sync/joinCode'

/**
 * Shares a Wrapped message. In a sync space the link is the space's join link
 * with `next=wrapped`, so the recipient's device joins and opens the story —
 * it grants the same access as the join link in the sync dialog. Without a
 * space there is nothing a link could load, so only the text is shared.
 */
export function useWrappedShare() {
  const sync = useSyncStore()
  const toast = useToast()

  async function share(title: string, text: string): Promise<void> {
    const url = sync.space
      ? buildJoinUrl(sync.space.id, sync.space.token, undefined, 'wrapped')
      : undefined

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url })
      } catch {
        // AbortError when the user dismisses the share sheet — nothing to report.
      }
      return
    }

    try {
      await navigator.clipboard.writeText(url ? `${text}\n${url}` : text)
      toast.add({ severity: 'success', summary: 'Copied to clipboard', life: 2000 })
    } catch (err) {
      toast.add({ severity: 'error', summary: 'Copy failed', detail: String(err), life: 5000 })
    }
  }

  return { share }
}
