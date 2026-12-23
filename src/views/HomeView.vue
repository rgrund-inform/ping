<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useTournamentsStore } from '@/stores/tournaments'
import NewTournamentDialog from '@/components/NewTournamentDialog.vue'
import TournamentCard from '@/components/TournamentCard.vue'
import FactCard from '@/components/FactCard.vue'
import WrappedBanner from '@/components/wrapped/WrappedBanner.vue'

const store = useTournamentsStore()
const router = useRouter()
const showNew = ref(false)

const running = computed(() => store.sortedTournaments.filter((t) => t.status === 'running'))
const completed = computed(() => store.sortedTournaments.filter((t) => t.status === 'completed'))

function onCreated(id: string) {
  router.push({ name: 'tournament', params: { id } })
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl md:text-3xl font-semibold">Tournaments</h1>
      <Button label="New tournament" icon="pi pi-plus" @click="showNew = true" />
    </div>

    <WrappedBanner />

    <FactCard />

    <section v-if="running.length" class="flex flex-col gap-3">
      <h2 class="text-lg font-semibold">Running</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <TournamentCard v-for="t in running" :key="t.id" :tournament="t" />
      </div>
    </section>

    <section v-if="completed.length" class="flex flex-col gap-3">
      <h2 class="text-lg font-semibold">Past tournaments</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <TournamentCard v-for="t in completed.slice(0, 6)" :key="t.id" :tournament="t" />
      </div>
      <div v-if="completed.length > 6">
        <Button label="See full history" icon="pi pi-history" text @click="router.push({ name: 'history' })" />
      </div>
    </section>

    <section
      v-if="!running.length && !completed.length"
      class="rounded-lg border border-dashed border-surface-300 dark:border-surface-700 p-8 text-center flex flex-col items-center gap-3"
    >
      <i class="pi pi-trophy text-4xl text-primary-500" />
      <p class="text-lg">No tournaments yet.</p>
      <Button label="Plan your first tournament" icon="pi pi-plus" @click="showNew = true" />
    </section>

    <NewTournamentDialog v-model:visible="showNew" @created="onCreated" />
  </div>
</template>
