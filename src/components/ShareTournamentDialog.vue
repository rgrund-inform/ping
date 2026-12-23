<script setup lang="ts">
import { ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import qrcode from 'qrcode-generator'
import { useShareSheet } from '@/composables/useShareSheet'
import { messageWithLink, shareSheetData } from '@/lib/shareSheet'
import { useTournamentsStore } from '@/stores/tournaments'
import { encodeTournamentShare } from '@/lib/shareCodec'
import { shareSummaryText } from '@/lib/shareText'
import TournamentSummary from '@/components/TournamentSummary.vue'
import type { Tournament } from '@/types'

const props = defineProps<{
  visible: boolean
  tournament: Tournament | null
}>()
const emit = defineEmits<{
  'update:visible': [boolean]
}>()

const store = useTournamentsStore()
const toast = useToast()

const url = ref('')
const summary = ref('')
const qrSvg = ref('')
const qrError = ref(false)
const pending = ref(false)
const { canShare, share } = useShareSheet()

watch(
  () => [props.visible, props.tournament] as const,
  async ([v, t]) => {
    if (!v || !t) return
    pending.value = true
    url.value = ''
    qrSvg.value = ''
    qrError.value = false
    const payload = await encodeTournamentShare(t, store.players)
    url.value = `${location.origin}${location.pathname}#/import?d=${payload}`
    summary.value = shareSummaryText(t, store.players)
    try {
      const qr = qrcode(0, 'M')
      qr.addData(url.value, 'Byte')
      qr.make()
      qrSvg.value = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
    } catch {
      // QR capacity overflow for very large tournaments — the link still works.
      qrError.value = true
    }
    pending.value = false
  },
  { immediate: true },
)

async function copyToClipboard(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ severity: 'success', summary: done, life: 2000 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Copy failed', detail: String(err), life: 5000 })
  }
}

/** Just the URL — for address bars and places that unfurl a bare link. */
const copyLink = () => copyToClipboard(url.value, 'Link copied')

/** Summary plus URL — for pasting into a chat where the share sheet is unavailable. */
const copyWithSummary = () =>
  copyToClipboard(messageWithLink(summary.value, url.value), 'Summary and link copied')

async function shareLink() {
  if (!props.tournament) return
  // Summary and link go as one string, not as `url`: see `shareSheetData`.
  await share(shareSheetData(props.tournament.name, summary.value, url.value))
}
</script>

<template>
  <Dialog
    :visible="props.visible"
    @update:visible="(v: boolean) => emit('update:visible', v)"
    modal
    header="Share tournament"
    :style="{ width: 'min(420px, 95vw)' }"
    dismissable-mask
  >
    <div v-if="props.tournament" class="flex flex-col items-center gap-4">
      <div class="w-full rounded-lg border border-surface-200 dark:border-surface-700 p-3">
        <div class="font-semibold mb-1">{{ props.tournament.name }}</div>
        <TournamentSummary :tournament="props.tournament" :players="store.players" />
      </div>

      <p class="text-sm opacity-70 text-center">
        Scan the code or send the link — the tournament, its players and results travel inside it.
      </p>

      <!-- Above the code: the dialog scrolls on a short screen, and the buttons must stay in view. -->
      <div class="w-full flex flex-col gap-2">
        <Button
          label="Copy summary and link"
          icon="pi pi-copy"
          fluid
          :disabled="pending || !url"
          @click="copyWithSummary"
        />
        <Button
          label="Copy link only"
          icon="pi pi-link"
          severity="secondary"
          outlined
          fluid
          :disabled="pending || !url"
          @click="copyLink"
        />
        <Button
          v-if="canShare"
          label="Share…"
          icon="pi pi-share-alt"
          severity="secondary"
          outlined
          fluid
          :disabled="pending || !url"
          @click="shareLink"
        />
      </div>

      <div v-if="pending" class="py-8 text-center">
        <i class="pi pi-spinner pi-spin text-2xl text-primary-500" />
      </div>
      <div v-else-if="qrSvg" class="flex flex-col items-center gap-2">
        <p class="text-sm opacity-70 text-center">Or let someone scan it to get a copy</p>
        <!-- White box so the code scans in dark theme too. -->
        <div class="bg-white p-3 rounded-lg w-[16rem] max-w-full" v-html="qrSvg" />
      </div>
      <p v-else-if="qrError" class="text-sm opacity-70 text-center">
        This tournament is too large for a QR code — send the link instead.
      </p>
    </div>
  </Dialog>
</template>
