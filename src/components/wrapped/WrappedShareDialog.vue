<script setup lang="ts">
import { computed } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import qrcode from 'qrcode-generator'
import { useShareSheet } from '@/composables/useShareSheet'
import { messageWithLink, shareSheetData } from '@/lib/shareSheet'

/**
 * What Share and Invite open: the message, its read-only link (also as a QR
 * code for people in the room) and explicit Copy / Share buttons.
 *
 * Calling the browser's share sheet straight from the button looked like a
 * dead button in Firefox for Android, where the sheet failed without a sign.
 * Here the first tap always shows something, and every outcome of the buttons
 * is reported.
 */
const props = defineProps<{
  visible: boolean
  /** Title for the share sheet, e.g. "Ping Wrapped 2026". */
  title: string
  text: string
  /** Read-only link to the story; absent outside a sync space. */
  link?: string
}>()
const emit = defineEmits<{ 'update:visible': [boolean] }>()

const toast = useToast()
const { canShare, share } = useShareSheet()

const qrSvg = computed(() => {
  if (!props.link) return ''
  try {
    const qr = qrcode(0, 'M')
    qr.addData(props.link, 'Byte')
    qr.make()
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
  } catch {
    // The link still works without its code.
    return ''
  }
})

/** What "Copy with text" copies; the share sheet gets the same string. */
const message = computed(() => messageWithLink(props.text, props.link))

async function copy(value: string, done: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ severity: 'success', summary: done, life: 2000 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Copy failed', detail: String(err), life: 5000 })
  }
}

/** Text and link go as one string, not as `url`: see `shareSheetData`. */
const shareMessage = () => share(shareSheetData(props.title, props.text, props.link))
</script>

<template>
  <Dialog
    :visible="props.visible"
    modal
    :header="props.title"
    :style="{ width: 'min(420px, 95vw)' }"
    dismissable-mask
    @update:visible="(v: boolean) => emit('update:visible', v)"
  >
    <div class="flex flex-col items-center gap-4">
      <div class="w-full rounded-lg border border-surface-200 dark:border-surface-700 p-3 text-sm">
        <p class="whitespace-pre-line">{{ props.text }}</p>
        <p v-if="props.link" class="break-all text-primary-500">{{ props.link }}</p>
      </div>

      <p v-if="props.link" class="text-sm opacity-70 text-center">
        Read-only link: whoever opens it can watch the story and pick their name, but cannot change
        anything.
      </p>
      <p v-else class="text-sm opacity-70 text-center">
        This device is not in a sync space, so there is no link to the story — only the text.
      </p>

      <!-- White box so the code scans in dark theme too. -->
      <div v-if="qrSvg" class="bg-white p-3 rounded-lg w-[14rem] max-w-full" v-html="qrSvg" />

      <div class="flex gap-2 justify-center flex-wrap">
        <Button
          v-if="props.link"
          label="Copy link"
          icon="pi pi-copy"
          @click="copy(props.link, 'Link copied')"
        />
        <Button
          :label="props.link ? 'Copy with text' : 'Copy text'"
          icon="pi pi-clipboard"
          :severity="props.link ? 'secondary' : undefined"
          :outlined="!!props.link"
          @click="copy(message, props.link ? 'Text and link copied' : 'Text copied')"
        />
        <Button
          v-if="canShare"
          label="Share…"
          icon="pi pi-share-alt"
          severity="secondary"
          outlined
          @click="shareMessage"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <Button label="Close" severity="secondary" text @click="emit('update:visible', false)" />
      </div>
    </template>
  </Dialog>
</template>
