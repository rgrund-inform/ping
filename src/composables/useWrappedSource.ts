import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { useTournamentsStore } from '@/stores/tournaments'
import { useSyncStore } from '@/stores/sync'
import { SyncError, fetchSnapshot } from '@/lib/sync/client'
import { applyRows } from '@/lib/sync/merge'
import { validSharedView } from '@/lib/sync/readLink'
import { STORE_VERSION, type Player, type PlayerId, type Tournament } from '@/types'

interface WrappedData {
  players: Record<PlayerId, Player>
  tournaments: Tournament[]
}

/**
 * Where the Wrapped story gets its matches from.
 *
 * Normally that is this device's own store. Opened through a read-only link
 * (`?s=<spaceId>&r=<readKey>`), the year is fetched from the sync space and
 * kept in memory only: nothing is written to the store and the device does not
 * join the space, so a visitor can watch but never edit.
 */
export function useWrappedSource(year: Ref<number>) {
  const route = useRoute()
  const store = useTournamentsStore()
  const sync = useSyncStore()

  const hasLinkQuery = computed(() => route.query.s !== undefined || route.query.r !== undefined)
  /** The read-only link this page was opened with, if it is well-formed. */
  const shared = computed(() => validSharedView(route.query.s, route.query.r))
  /** A member of the linked space already has the data; everyone else fetches it. */
  const remote = computed(() =>
    shared.value !== null && sync.space?.id !== shared.value.spaceId ? shared.value : null,
  )

  const snapshot = shallowRef<WrappedData | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  watch(
    () => (remote.value ? `${remote.value.spaceId}|${remote.value.readKey}|${year.value}` : null),
    async (key, _previous, onCleanup) => {
      snapshot.value = null
      error.value = null
      loading.value = false
      const view = remote.value
      if (key === null || view === null) return

      let stale = false
      onCleanup(() => (stale = true))
      loading.value = true
      try {
        const res = await fetchSnapshot(view, { kind: 'wrapped', year: year.value })
        if (stale) return
        const merged = applyRows(
          { version: STORE_VERSION, players: {}, tournaments: [], tombstones: {} },
          res.rows,
        )
        snapshot.value = { players: merged.players, tournaments: merged.tournaments }
      } catch (err) {
        if (!stale) error.value = describe(err)
      } finally {
        if (!stale) loading.value = false
      }
    },
    { immediate: true },
  )

  const malformed = computed(() => hasLinkQuery.value && shared.value === null)

  const players = computed(() => (remote.value ? (snapshot.value?.players ?? {}) : store.players))
  const tournaments = computed(() =>
    remote.value ? (snapshot.value?.tournaments ?? []) : store.tournaments,
  )

  return {
    players,
    tournaments,
    /** Set while the page is showing a read-only link; pass it on when sharing or navigating. */
    shared,
    loading,
    error: computed(() => (malformed.value ? 'This link is incomplete or damaged.' : error.value)),
  }
}

function describe(err: unknown): string {
  if (err instanceof SyncError) {
    switch (err.kind) {
      case 'unauthorized':
        return 'This link is not valid.'
      case 'not-found':
        return 'The room behind this link no longer exists.'
      case 'network':
        return 'Could not reach the server. Check your connection and try again.'
      default:
        return 'The story could not be loaded.'
    }
  }
  return 'The story could not be loaded.'
}
