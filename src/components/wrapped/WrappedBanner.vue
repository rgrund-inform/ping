<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTournamentsStore } from '@/stores/tournaments'
import { bannerYear } from '@/lib/wrapped/season'
import { roomWrapped } from '@/lib/wrapped/room'
import { roomShareText } from '@/lib/wrapped/slides'
import { useWrappedLink } from '@/composables/useWrappedLink'
import WrappedShareDialog from './WrappedShareDialog.vue'

/** Seasonal teaser on Home (December and January) that opens the story. */
const router = useRouter()
const store = useTournamentsStore()
const year = computed(() => bannerYear(store.tournaments))
const { link } = useWrappedLink(year)

function open(skipToNames: boolean) {
  if (year.value === null) return
  router.push({
    name: 'wrapped',
    params: { year: String(year.value) },
    query: skipToNames ? { pick: '1' } : undefined,
  })
}

/** Invite: a short teaser plus (in a sync space) a read-only link to the story. */
const inviting = ref(false)
const inviteText = computed(() => {
  // The year's numbers are only worked out once somebody asks for them.
  if (!inviting.value || year.value === null) return ''
  const room = roomWrapped({
    players: store.players,
    tournaments: store.tournaments,
    year: year.value,
  })
  return roomShareText(room, link.value !== undefined)
})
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
      <button class="wrapped-banner-btn" aria-label="Invite the others" @click="inviting = true">
        <i class="pi pi-share-alt" /> Invite
      </button>
    </div>
    <WrappedShareDialog
      v-model:visible="inviting"
      :title="`Ping Wrapped ${year}`"
      :text="inviteText"
      :link="link"
    />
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
