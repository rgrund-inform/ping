<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTournamentsStore } from '@/stores/tournaments'
import { modeLabel } from '@/lib/mode'
import { tournamentWinner } from '@/lib/scoring'
import type { Tournament } from '@/types'

/** One tournament in a list (Home, History). The whole card opens the tournament. */
const props = defineProps<{ tournament: Tournament }>()

const router = useRouter()
const store = useTournamentsStore()

/** The day the tournament ended, or started, or was planned, whichever it has reached. */
const dateLabel = computed(() => {
  const t = props.tournament
  return new Date(t.completedAt ?? t.startedAt ?? t.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
})

/** null until the tournament is completed. */
const winnerName = computed(() => {
  const t = props.tournament
  if (t.status !== 'completed') return null
  const winnerId = tournamentWinner(t)
  // A completed knockout always shows a name, a round-robin only with a roster.
  if (t.mode === 'knockout') return playerName(winnerId)
  return winnerId ? playerName(winnerId) : null
})

function playerName(id: string | null): string {
  if (id === null) return '?'
  return store.players[id]?.name ?? '?'
}

function open() {
  router.push({ name: 'tournament', params: { id: props.tournament.id } })
}
</script>

<template>
  <button
    type="button"
    class="w-full text-left rounded-lg border p-3 flex justify-between items-start gap-3 transition-colors cursor-pointer"
    :class="
      tournament.status === 'running'
        ? 'border-primary-300 bg-primary-50 dark:bg-primary-900/30 hover:border-primary-500'
        : 'border-surface-200 dark:border-surface-700 hover:border-primary-400'
    "
    @click="open"
  >
    <!-- Long names wrap instead of being cut off. min-w-0 is what lets this side give way. -->
    <div class="min-w-0 break-words">
      <div class="font-semibold">{{ tournament.name }}</div>
      <!-- Three parts, so that a wrapping line breaks between them and never inside the date. -->
      <div class="text-xs opacity-70 flex flex-wrap gap-x-1">
        <span>{{ modeLabel(tournament) }} ·</span>
        <span>{{ tournament.players.length }} players ·</span>
        <span>{{ dateLabel }}</span>
      </div>
    </div>
    <!-- The winner keeps the width it needs, but at most 45% of the card, so the larger share stays with the name. -->
    <div v-if="winnerName" class="shrink-0 max-w-[45%] break-words text-right">
      <div class="text-xs uppercase tracking-wide opacity-60">Winner</div>
      <div class="font-semibold text-primary-500">
        <i class="pi pi-trophy mr-1" aria-hidden="true" />{{ winnerName }}
      </div>
    </div>
    <div v-else-if="tournament.status === 'running'" class="text-xs uppercase opacity-70">Running</div>
    <div v-else-if="tournament.status === 'setup'" class="text-xs uppercase opacity-70">Setup</div>
  </button>
</template>
