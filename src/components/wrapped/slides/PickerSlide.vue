<script setup lang="ts">
import type { SlideOf } from '../slideTypes'

defineProps<{ slide: SlideOf<'picker'> }>()

const emit = defineEmits<{ pick: [playerId: string] }>()
</script>

<template>
  <div class="w-layout picker">
    <h2 class="w-title w-rise">{{ slide.title }}</h2>
    <p v-if="slide.text" class="w-text w-rise" :style="{ '--i': 1 }">{{ slide.text }}</p>

    <ul class="picker__grid w-scroll w-rise" :style="{ '--i': 2 }" data-story-scroll>
      <li v-for="entry in slide.players" :key="entry.playerId">
        <button type="button" class="picker__btn" @click="emit('pick', entry.playerId)">
          <span class="picker__name">{{ entry.name }}</span>
          <span class="picker__detail">{{ entry.detail }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* A long grid starts at the top instead of being centred and cut on both ends. */
.picker {
  justify-content: flex-start;
}

.picker__grid {
  list-style: none;
  /* The negative margin gives the focus ring room inside the scroll box. */
  margin: 0 -0.25rem;
  padding: 0.25rem 0.25rem 1.5rem;
  /* Entries fade out at the bottom edge: a hint that the list goes on. */
  mask-image: linear-gradient(to bottom, #000 calc(100% - 1.5rem), transparent);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 0.5rem;
}

@container (min-width: 27rem) {
  .picker__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.picker__btn {
  width: 100%;
  min-height: 3.5rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.15rem;
  padding: 0.6rem 0.8rem;
  border: 0;
  border-radius: 0.9rem;
  background: var(--w-surface);
  color: var(--w-fg);
  text-align: left;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    background-color 0.15s ease;
}
.picker__btn:hover {
  background: var(--w-surface-strong);
}
.picker__btn:active {
  transform: scale(0.97);
}

.picker__name {
  font-size: 1rem;
  font-weight: 800;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker__detail {
  font-size: 0.76rem;
  line-height: 1.2;
  color: var(--w-fg-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
