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
import WbSelect from '../components/WbSelect.vue'
import WbSwitch from '../components/WbSwitch.vue'

const wallType = ref<'inherit' | FluidWallType>('inherit')
const variant = ref<FluidVariant>('silk')
const texture = ref<FluidTexture>('vine')
const showPlayground = ref(false)
const debugMode = ref(false)

const wallTypeOptions = ['inherit', 'interactive', 'ambient', 'static'] as const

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

    <m3e-card variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">FluidWall + VineSeedControl</h2>
        <m3e-button
          :variant="showPlayground ? 'filled' : 'tonal'"
          size="small"
          shape="rounded"
          @click="showPlayground = !showPlayground"
        >
          {{ showPlayground ? 'Hide FluidWallPlayground' : 'Show FluidWallPlayground' }}
        </m3e-button>
      </div>

      <div class="wb-controls">
        <WbSelect
          :model-value="wallType"
          label="type"
          :options="wallTypeOptions"
          @update:model-value="wallType = $event as 'inherit' | FluidWallType"
        />

        <WbSelect
          :model-value="variant"
          label="variant"
          :options="FLUID_VARIANTS"
          @update:model-value="variant = $event as FluidVariant"
        />

        <WbSelect
          :model-value="texture"
          label="texture"
          :options="FLUID_TEXTURES"
          @update:model-value="texture = $event as FluidTexture"
        />

        <WbSwitch v-model="debugMode" label="debug" />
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
    </m3e-card>

    <m3e-card v-if="showPlayground" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">FluidWallPlayground</h2>
      </div>
      <div class="wb-stage">
        <FluidWallPlayground />
      </div>
    </m3e-card>
  </section>
</template>
