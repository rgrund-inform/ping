<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTournamentsStore } from '@/stores/tournaments'
import { bannerYear } from '@/lib/wrapped/season'
import { roomWrapped } from '@/lib/wrapped/room'
import { roomShareText } from '@/lib/wrapped/slides'
import { useWrappedShare } from '@/composables/useWrappedShare'

/** Seasonal teaser on Home (December and January) that opens the story. */
const router = useRouter()
const store = useTournamentsStore()
const year = computed(() => bannerYear(store.tournaments))
const { share, hasLink } = useWrappedShare(year)

function open(skipToNames: boolean) {
  if (year.value === null) return
  router.push({
    name: 'wrapped',
    params: { year: String(year.value) },
    query: skipToNames ? { pick: '1' } : undefined,
  })
}

/** Invites the others: a short teaser plus (in a sync space) a read-only link to the story. */
function invite() {
  if (year.value === null) return
  const room = roomWrapped({
    players: store.players,
    tournaments: store.tournaments,
    year: year.value,
  })
  void share(`Ping Wrapped ${year.value}`, roomShareText(room, hasLink.value))
}
</script>

<template>
  <section
    v-if="year !== null"
    class="wrapped-banner rounded-xl p-5 text-white flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
  >
    <div>
      <div class="text-xs uppercase tracking-widest opacity-80">Your year at the table</div>
      <div class="text-2xl font-extrabold leading-tight">Ping Wrapped {{ year }} is here</div>
    </div>
    <div class="flex flex-wrap gap-2">
      <button class="wrapped-banner-btn wrapped-banner-btn--primary" @click="open(false)">
        <i class="pi pi-play" /> Watch the story
      </button>
      <button class="wrapped-banner-btn" @click="open(true)">
        <i class="pi pi-user" /> Skip to mine
      </button>
      <button class="wrapped-banner-btn" aria-label="Invite the others" @click="invite">
        <i class="pi pi-share-alt" /> Invite
      </button>
    </div>
  </section>
</template>

<style scoped>
.wrapped-banner {
  background: linear-gradient(120deg, #0090a7 0%, #6d3bd6 55%, #e0367f 100%);
}

.wrapped-banner-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: transparent;
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s;
}

.wrapped-banner-btn:hover {
  background: rgba(255, 255, 255, 0.15);
}

.wrapped-banner-btn--primary {
  background: white;
  border-color: white;
  color: #17263a;
}

.wrapped-banner-btn--primary:hover {
  background: rgba(255, 255, 255, 0.88);
}
</style>
