<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useSyncStore } from '@/stores/sync'
import { roomWrapped } from '@/lib/wrapped/room'
import { playerWrapped } from '@/lib/wrapped/player'
import { playerShareText, playerSlides, roomShareText, roomSlides } from '@/lib/wrapped/slides'
import { defaultWrappedYear } from '@/lib/wrapped/season'
import type { SlideAction, WrappedInput } from '@/lib/wrapped/types'
import { useWrappedLink } from '@/composables/useWrappedLink'
import { useWrappedSource } from '@/composables/useWrappedSource'
import StoryPlayer from '@/components/wrapped/StoryPlayer.vue'
import WrappedShareDialog from '@/components/wrapped/WrappedShareDialog.vue'

/**
 * Year-in-review story. Without `playerId` it plays the room's story, which
 * ends in the name grid; with one it plays that player's story.
 *
 * The matches come from this device's store, or — when the page was opened
 * through a read-only link (`?s=…&r=…`) — from a snapshot of the sync space
 * that is only held in memory (see `useWrappedSource`).
 */
const props = defineProps<{ year?: string; playerId?: string }>()

const route = useRoute()
const router = useRouter()
const sync = useSyncStore()

const year = computed(() => (props.year ? Number(props.year) : defaultWrappedYear()))
// vue-router passes an absent optional param as an empty string.
const playerId = computed(() => props.playerId || null)

const source = useWrappedSource(year)
const { link } = useWrappedLink(year, source.shared)

const input = computed<WrappedInput>(() => ({
  players: source.players.value,
  tournaments: source.tournaments.value,
  year: year.value,
}))

const room = computed(() => roomWrapped(input.value))
const player = computed(() => (playerId.value ? playerWrapped(input.value, playerId.value) : null))

const slides = computed(() => (player.value ? playerSlides(player.value) : roomSlides(room.value)))

/** `?pick=1` opens the room story at the name grid, skipping the slides before it. */
function startIndex(): number {
  if (playerId.value || route.query.pick === undefined) return 0
  return Math.max(0, slides.value.findIndex((s) => s.kind === 'picker'))
}

const index = ref(startIndex())
watch(
  // The slides can arrive after the page (read-only link, fresh join): start over then.
  () => `${year.value}|${playerId.value}|${route.query.pick}|${slides.value.length > 0}`,
  () => (index.value = startIndex()),
)

// A link to a player without matches that year falls back to the name grid.
watch(
  () => playerId.value !== null && player.value === null && room.value.matches > 0,
  (missing) => {
    if (missing) openPicker(true)
  },
  { immediate: true },
)

/** A read-only link is being fetched, or the device just joined a space and its data is on the way. */
const loading = computed(
  () =>
    source.loading.value ||
    (sync.space !== null && (sync.lastSyncAt === null || sync.status === 'syncing')),
)

/** Keeps a read-only link's credentials on every navigation inside the story. */
function linkQuery(): Record<string, string> {
  const shared = source.shared.value
  return shared ? { s: shared.spaceId, r: shared.readKey } : {}
}

function close() {
  // Back to where the story was opened from; Home when it was opened by link.
  if (window.history.state?.back) router.back()
  else router.replace({ name: 'home' })
}

function openPicker(replace = false) {
  const to = {
    name: 'wrapped',
    params: { year: String(year.value) },
    query: { ...linkQuery(), pick: '1' },
  }
  if (replace) router.replace(to)
  else router.push(to)
}

function pick(id: string) {
  router.push({
    name: 'wrapped',
    params: { year: String(year.value), playerId: id },
    query: linkQuery(),
  })
}

// ---- sharing ----

const sharing = ref(false)
const shareTitle = computed(() =>
  player.value ? `${player.value.name}'s Ping Wrapped ${year.value}` : `Ping Wrapped ${year.value}`,
)
const shareText = computed(() => {
  const withLink = link.value !== undefined
  return player.value ? playerShareText(player.value, withLink) : roomShareText(room.value, withLink)
})

function onAction(id: SlideAction['id']) {
  switch (id) {
    case 'share':
      sharing.value = true
      break
    case 'pick':
      openPicker()
      break
    case 'replay':
      index.value = 0
      break
    case 'close':
      close()
      break
  }
}
</script>

<template>
  <StoryPlayer
    v-if="slides.length > 0"
    :key="playerId ?? 'room'"
    v-model="index"
    :slides="slides"
    :paused="sharing"
    @close="close"
    @pick="pick"
    @action="onAction"
  />

  <div v-else class="flex flex-col items-center gap-3 py-16 text-center">
    <template v-if="source.error.value">
      <i class="pi pi-link text-3xl text-primary-500" />
      <p class="opacity-70">{{ source.error.value }}</p>
      <Button label="Open Ping" icon="pi pi-arrow-left" @click="router.replace({ name: 'home' })" />
    </template>
    <template v-else-if="loading">
      <i class="pi pi-sync pi-spin text-3xl text-primary-500" />
      <p class="opacity-70">Loading the room's matches…</p>
    </template>
    <template v-else>
      <i class="pi pi-calendar-times text-3xl text-primary-500" />
      <p class="opacity-70">No matches in {{ year }}, so there is no story to tell yet.</p>
      <Button label="Back to tournaments" icon="pi pi-arrow-left" @click="router.replace({ name: 'home' })" />
    </template>
  </div>

  <WrappedShareDialog v-model:visible="sharing" :title="shareTitle" :text="shareText" :link="link" />
</template>
