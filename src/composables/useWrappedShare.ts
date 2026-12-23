import { computed, ref, toValue, watchEffect, type MaybeRefOrGetter } from 'vue'
import { useToast } from 'primevue/usetoast'
import { useSyncStore } from '@/stores/sync'
import { readKeyForToken } from '@/lib/sync/readKey'
import { buildWrappedUrl, type SharedView } from '@/lib/sync/readLink'

/**
 * Shares a Wrapped message with a **read-only** link to the year's story.
 *
 * The link carries a read key scoped to that year, never the space token, so
 * it is safe to post in a chat: whoever opens it can watch but not edit, and
 * their device does not join the space. Someone watching through such a link
 * passes it on unchanged (`shared`). Outside a sync space there is nothing a
 * link could load, so only the text is shared.
 */
export function useWrappedShare(
  year: MaybeRefOrGetter<number | null>,
  shared?: MaybeRefOrGetter<SharedView | null>,
) {
  const sync = useSyncStore()
  const toast = useToast()

  // Derived ahead of time: the share sheet must open in the same tick as the
  // tap, which leaves no room for awaiting the key derivation then.
  const url = ref<string | undefined>(undefined)
  watchEffect(async (onCleanup) => {
    const y = toValue(year)
    const view = toValue(shared) ?? null
    const space = sync.space
    url.value = undefined
    if (y === null) return
    if (view) {
      url.value = buildWrappedUrl(view, y)
      return
    }
    if (!space) return
    let stale = false
    onCleanup(() => (stale = true))
    try {
      const readKey = await readKeyForToken(space.token, { kind: 'wrapped', year: y })
      if (!stale) url.value = buildWrappedUrl({ spaceId: space.id, readKey }, y)
    } catch {
      // No Web Crypto (page not served over HTTPS): share the text without a link.
    }
  })

  /** Whether `share` will attach a link; share texts end differently without one. */
  const hasLink = computed(() => url.value !== undefined)

  async function share(title: string, text: string): Promise<void> {
    const link = url.value
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url: link })
      } catch {
        // AbortError when the user dismisses the share sheet — nothing to report.
      }
      return
    }

    try {
      await navigator.clipboard.writeText(link ? `${text}\n${link}` : text)
      toast.add({ severity: 'success', summary: 'Copied to clipboard', life: 2000 })
    } catch (err) {
      toast.add({ severity: 'error', summary: 'Copy failed', detail: String(err), life: 5000 })
    }
  }

  return { share, hasLink }
}
