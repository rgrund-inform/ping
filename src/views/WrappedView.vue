<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useTournamentsStore } from '@/stores/tournaments'
import { useSyncStore } from '@/stores/sync'
import { roomWrapped } from '@/lib/wrapped/room'
import { playerWrapped } from '@/lib/wrapped/player'
import { playerShareText, playerSlides, roomShareText, roomSlides } from '@/lib/wrapped/slides'
import { defaultWrappedYear } from '@/lib/wrapped/season'
import type { SlideAction, WrappedInput } from '@/lib/wrapped/types'
import { useWrappedShare } from '@/composables/useWrappedShare'
import StoryPlayer from '@/components/wrapped/StoryPlayer.vue'

/**
 * Year-in-review story. Without `playerId` it plays the room's story, which
 * ends in the name grid; with one it plays that player's story.
 */
const props = defineProps<{ year?: string; playerId?: string }>()

const route = useRoute()
const router = useRouter()
const store = useTournamentsStore()
const sync = useSyncStore()
const { share } = useWrappedShare()

const year = computed(() => (props.year ? Number(props.year) : defaultWrappedYear()))
// vue-router passes an absent optional param as an empty string.
const playerId = computed(() => props.playerId || null)

const input = computed<WrappedInput>(() => ({
  players: store.players,
  tournaments: store.tournaments,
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
  () => `${year.value}|${playerId.value}|${route.query.pick}`,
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

/** Right after joining a space the data is still on its way. */
const loading = computed(
  () => sync.space !== null && (sync.lastSyncAt === null || sync.status === 'syncing'),
)

function close() {
  // Back to where the story was opened from; Home when it was opened by link.
  if (window.history.state?.back) router.back()
  else router.replace({ name: 'home' })
}

function openPicker(replace = false) {
  const to = { name: 'wrapped', params: { year: String(year.value) }, query: { pick: '1' } }
  if (replace) router.replace(to)
  else router.push(to)
}

function pick(id: string) {
  router.push({ name: 'wrapped', params: { year: String(year.value), playerId: id } })
}

function onAction(id: SlideAction['id']) {
  switch (id) {
    case 'share':
      if (player.value) {
        void share(`${player.value.name}'s Ping Wrapped ${year.value}`, playerShareText(player.value))
      } else {
        void share(`Ping Wrapped ${year.value}`, roomShareText(room.value))
      }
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
    @close="close"
    @pick="pick"
    @action="onAction"
  />

  <div v-else class="flex flex-col items-center gap-3 py-16 text-center">
    <template v-if="loading">
      <i class="pi pi-sync pi-spin text-3xl text-primary-500" />
      <p class="opacity-70">Loading the room's matches…</p>
    </template>
    <template v-else>
      <i class="pi pi-calendar-times text-3xl text-primary-500" />
      <p class="opacity-70">No matches in {{ year }}, so there is no story to tell yet.</p>
      <Button label="Back to tournaments" icon="pi pi-arrow-left" @click="router.replace({ name: 'home' })" />
    </template>
  </div>
</template>
