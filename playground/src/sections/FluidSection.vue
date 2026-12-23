<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  FLUID_TEXTURES,
  FLUID_VARIANTS,
  FluidWall,
  FluidWallPlayground,
  VineSeedControl,
  type FluidTexture,
  type FluidVariant,
  type FluidWallType,
} from '../../../src/fluid'

const wallType = ref<'inherit' | FluidWallType>('inherit')
const variant = ref<FluidVariant>('silk')
const texture = ref<FluidTexture>('vine')
const showPlayground = ref(false)
const debugMode = ref(false)

const resolvedTypeProp = computed<FluidWallType | undefined>(() =>
  wallType.value === 'inherit' ? undefined : wallType.value,
)
</script>

<template>
  <section class="wb-section">
    <header class="wb-section__header">
      <h1 class="wb-section__title">Fluid Wall</h1>
      <p class="wb-section__lead">
        Interactive generative shader/canvas wall with optional lazy <code>three</code>-backed vine
        overlays. Toggle GPU tier in the top bar to preview graceful CSS gradient fallback.
      </p>
    </header>

    <article class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">FluidWall + VineSeedControl</h2>
        <button
          type="button"
          class="wb-btn"
          :data-active="showPlayground"
          @click="showPlayground = !showPlayground"
        >
          {{ showPlayground ? 'Hide FluidWallPlayground' : 'Show FluidWallPlayground' }}
        </button>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="wallType">
            <option value="inherit">inherit</option>
            <option value="interactive">interactive</option>
            <option value="ambient">ambient</option>
            <option value="static">static</option>
          </select>
        </label>

        <label class="wb-control">
          <span>variant</span>
          <select v-model="variant">
            <option v-for="v in FLUID_VARIANTS" :key="v" :value="v">{{ v }}</option>
          </select>
        </label>

        <label class="wb-control">
          <span>texture</span>
          <select v-model="texture">
            <option v-for="tex in FLUID_TEXTURES" :key="tex" :value="tex">{{ tex }}</option>
          </select>
        </label>

        <label class="wb-control">
          <input v-model="debugMode" type="checkbox" />
          <span>debug</span>
        </label>
      </div>

      <div class="wb-stage">
        <FluidWall
          :type="resolvedTypeProp"
          :variant="variant"
          :texture="texture"
          :debug="debugMode"
          height="280px"
          placement="center"
        >
          <div style="text-align: center; padding: 16px">
            <h3 style="margin: 0 0 8px; font-size: 1.4rem">Fluid Surface</h3>
            <p style="margin: 0; opacity: 0.85">
              variant: <strong>{{ variant }}</strong> · texture: <strong>{{ texture }}</strong>
            </p>
          </div>
        </FluidWall>

        <VineSeedControl />
      </div>
    </article>

    <article v-if="showPlayground" class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">FluidWallPlayground</h2>
      </div>
      <div class="wb-stage">
        <FluidWallPlayground />
      </div>
    </article>
  </section>
</template>
