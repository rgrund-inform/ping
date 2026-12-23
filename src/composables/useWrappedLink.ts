import { ref, toValue, watchEffect, type MaybeRefOrGetter } from 'vue'
import { useSyncStore } from '@/stores/sync'
import { readKeyForToken } from '@/lib/sync/readKey'
import { buildWrappedUrl, type SharedView } from '@/lib/sync/readLink'

/**
 * The **read-only** link to a year's Wrapped story, for Share and Invite.
 *
 * It carries a read key scoped to that year, never the space token, so it is
 * safe to post in a chat: whoever opens it can watch but not edit, and their
 * device does not join the space. Someone watching through such a link passes
 * it on unchanged (`shared`). Outside a sync space there is nothing a link
 * could load, so there is none.
 */
export function useWrappedLink(
  year: MaybeRefOrGetter<number | null>,
  shared?: MaybeRefOrGetter<SharedView | null>,
) {
  const sync = useSyncStore()

  const link = ref<string | undefined>(undefined)
  watchEffect(async (onCleanup) => {
    const y = toValue(year)
    const view = toValue(shared) ?? null
    const space = sync.space
    link.value = undefined
    if (y === null) return
    if (view) {
      link.value = buildWrappedUrl(view, y)
      return
    }
    if (!space) return
    let stale = false
    onCleanup(() => (stale = true))
    try {
      const readKey = await readKeyForToken(space.token, { kind: 'wrapped', year: y })
      if (!stale) link.value = buildWrappedUrl({ spaceId: space.id, readKey }, y)
    } catch {
      // No Web Crypto (page not served over HTTPS): no link, the text is still shared.
    }
  })

  return { link }
}
