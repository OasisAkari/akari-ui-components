<script lang="ts">
export interface VineSeedControlProps {
  /** Optional localStorage key for persisting the board seed. */
  seedStorageKey?: string
  /** Optional localStorage key for persisting the pop-out switch. */
  popoutStorageKey?: string
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useComponentI18n } from '../core'
import { FLUID_DEMO_LOCALES } from './i18n'
import {
  BOARD_SEED_EVENT,
  normalizeVineSeed,
  readBoardSeed,
  readVinePopout,
  VINE_DEFAULT_SEED,
  VINE_POPOUT_EVENT,
  VINE_POPOUT_STORAGE_KEY,
  writeBoardSeed,
  writeVinePopout,
} from './vineMeta'

const props = withDefaults(defineProps<VineSeedControlProps>(), {
  seedStorageKey: undefined,
  popoutStorageKey: VINE_POPOUT_STORAGE_KEY,
})

const { t } = useComponentI18n('fluidDemo', FLUID_DEMO_LOCALES)

const boardSeed = ref(VINE_DEFAULT_SEED)
// Read once mounted, so the server-rendered box and the hydrated one agree.
const popout = ref(false)
const draft = ref(String(boardSeed.value))

function apply(value: unknown = draft.value): void {
  boardSeed.value = writeBoardSeed(value, props.seedStorageKey)
  draft.value = String(boardSeed.value)
}

function shift(amount: number): void {
  apply(boardSeed.value + amount)
}

function randomize(): void {
  apply(Math.floor(Math.random() * 0x7fffffff) || 1)
}

function onSeedChange(event: Event): void {
  boardSeed.value = normalizeVineSeed((event as CustomEvent<unknown>).detail)
  draft.value = String(boardSeed.value)
}

function togglePopout(event: Event): void {
  popout.value = writeVinePopout((event.target as HTMLInputElement).checked, props.popoutStorageKey)
}

function onPopoutChange(event: Event): void {
  popout.value = Boolean((event as CustomEvent<unknown>).detail)
}

onMounted(() => {
  boardSeed.value = readBoardSeed(props.seedStorageKey)
  draft.value = String(boardSeed.value)
  popout.value = readVinePopout(props.popoutStorageKey)
  window.addEventListener(BOARD_SEED_EVENT, onSeedChange)
  window.addEventListener(VINE_POPOUT_EVENT, onPopoutChange)
})
onBeforeUnmount(() => {
  window.removeEventListener(BOARD_SEED_EVENT, onSeedChange)
  window.removeEventListener(VINE_POPOUT_EVENT, onPopoutChange)
})
</script>

<template>
  <div class="akari-vine-seed-control">
    <label>
      <span>{{ t('vineSeedLabel') }}</span>
      <input
        v-model="draft"
        type="number"
        min="1"
        max="2147483647"
        inputmode="numeric"
        @change="apply()"
        @keyup.enter="apply()"
      />
    </label>
    <button type="button" @click="apply()">{{ t('vineSeedApply') }}</button>
    <button type="button" @click="shift(-1)">−1</button>
    <button type="button" @click="shift(1)">+1</button>
    <button type="button" @click="randomize()">{{ t('vineSeedRandom') }}</button>
    <label class="akari-vine-seed-control__toggle">
      <input type="checkbox" :checked="popout" @change="togglePopout" />
      <span>{{ t('vineSeedPopout') }}</span>
    </label>
  </div>
</template>

<style scoped>
.akari-vine-seed-control {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0 20px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  /* Keep controls above pop-out shoots painted at z-index 1. */
  position: relative;
  z-index: 2;
}

.akari-vine-seed-control label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.akari-vine-seed-control input:not([type='checkbox']),
.akari-vine-seed-control button {
  min-block-size: 30px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font: inherit;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-vine-seed-control input:not([type='checkbox']) {
  inline-size: 132px;
  padding: 0 8px;
}

.akari-vine-seed-control__toggle {
  min-block-size: 30px;
  padding-inline: 4px;
  cursor: pointer;
  user-select: none;
}

.akari-vine-seed-control__toggle input {
  inline-size: 15px;
  block-size: 15px;
  margin: 0;
  accent-color: var(--md-sys-color-primary, #6750a4);
  cursor: pointer;
}

.akari-vine-seed-control button {
  padding: 0 10px;
  cursor: pointer;
}

.akari-vine-seed-control button:hover {
  border-color: var(--md-sys-color-primary, #6750a4);
  color: var(--md-sys-color-primary, #6750a4);
}

.akari-vine-seed-control button:active:not(:disabled) {
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .akari-vine-seed-control input:not([type='checkbox']),
  .akari-vine-seed-control button {
    transition: none;
  }

  .akari-vine-seed-control button:active:not(:disabled) {
    transform: none;
  }
}
</style>
