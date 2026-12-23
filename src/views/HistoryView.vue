<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useTournamentsStore } from '@/stores/tournaments'
import { wrappedYears } from '@/lib/wrapped/season'
import FactCard from '@/components/FactCard.vue'
import TournamentCard from '@/components/TournamentCard.vue'

const router = useRouter()
const store = useTournamentsStore()

const all = computed(() => store.sortedTournaments)

/** Years whose Wrapped story is open, newest first. */
const storyYears = computed(() => wrappedYears(store.tournaments))

const totalMatches = computed(() =>
  store.tournaments.reduce(
    (n, t) => n + t.matches.filter((m) => m.winnerSide !== null && !m.bye).length,
    0,
  ),
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-2xl md:text-3xl font-semibold">History</h1>
      <Button
        label="Back"
        icon="pi pi-arrow-left"
        severity="secondary"
        text
        size="small"
        @click="router.push({ name: 'home' })"
      />
    </div>

    <FactCard />

    <div class="grid grid-cols-3 gap-3 text-center">
      <div class="p-3 rounded-lg border border-surface-200 dark:border-surface-700">
        <div class="text-2xl font-semibold">{{ all.length }}</div>
        <div class="text-xs uppercase tracking-wide opacity-60">Tournaments</div>
      </div>
      <div class="p-3 rounded-lg border border-surface-200 dark:border-surface-700">
        <div class="text-2xl font-semibold">{{ totalMatches }}</div>
        <div class="text-xs uppercase tracking-wide opacity-60">Matches played</div>
      </div>
      <div class="p-3 rounded-lg border border-surface-200 dark:border-surface-700">
        <div class="text-2xl font-semibold">{{ store.playerList.length }}</div>
        <div class="text-xs uppercase tracking-wide opacity-60">Players</div>
      </div>
    </div>

    <section v-if="storyYears.length" class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold">Year in review</h2>
      <div class="flex flex-wrap gap-2">
        <Button
          v-for="year in storyYears"
          :key="year"
          :label="`Wrapped ${year}`"
          icon="pi pi-sparkles"
          outlined
          @click="router.push({ name: 'wrapped', params: { year: String(year) } })"
        />
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold">All tournaments</h2>
      <div v-if="!all.length" class="opacity-70 text-sm">No tournaments yet.</div>
      <TournamentCard v-for="t in all" :key="t.id" :tournament="t" />
    </section>
  </div>
</template>
