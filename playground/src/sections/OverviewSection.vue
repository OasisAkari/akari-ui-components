<script setup lang="ts">
import { computed } from 'vue'
import {
  useGpuTier,
  useHostRegistry,
  useUiContext,
  type AkariVariantMap,
} from '../../../src/core'
import { SiteNotice, type SiteNoticeItem } from '../../../src/blog'
import { DocHint, WavyDivider } from '../../../src/primitives'
import { CalloutBox, LinkCard } from '../../../src/prose'
import { FactLine, InlineTagList } from '../../../src/reference'

const props = defineProps<{
  presetId: string
  presetMap: AkariVariantMap
}>()

const uiContext = useUiContext()
const gpu = useGpuTier()
const registry = useHostRegistry()

const presetJson = computed(() => JSON.stringify(props.presetMap, null, 2))
const backdropNames = computed(() => registry.heroBackdrops.list())
const layoutNames = computed(() => Object.keys(registry.layouts))

const sampleNotices: readonly SiteNoticeItem[] = [
  {
    id: 'energy-preview',
    kind: 'release',
    badge: 'Future Era',
    title: 'Borderless Outward Glow',
    text: 'Move your cursor across any surface to illuminate its 3D embossed bevel and outward plume.',
  },
  {
    id: 'preset-preview',
    kind: 'tip',
    badge: 'Presets',
    title: 'Full-Library Inheritance',
    text: 'Every primitive, prose, reference, search, reading, and blog block follows the active preset.',
  },
]
</script>

<template>
  <section class="wb-section">
    <header class="wb-section__header">
      <h1 class="wb-section__title">Overview &amp; Host Slots</h1>
      <p class="wb-section__lead">
        Inspect the active global Style Preset, live GPU detection state, registered plugin slots,
        and 4-tier variant inheritance across components.
      </p>
    </header>

    <div class="wb-grid">
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <h2 class="wb-card__title">GPU Detection (<code>useGpuTier()</code>)</h2>
          <m3e-chip class="wb-gpu-chip" :data-tier="gpu.tier.value ?? 'GOOD'">
            {{ gpu.tier.value ?? 'pending' }}
          </m3e-chip>
        </div>
        <m3e-divider />
        <p class="wb-card__desc">
          Single-canvas WebGL2-first probe with immediate <code>loseContext()</code> cleanup.
          Use the top bar dropdown to force <code>GOOD</code> / <code>BAD</code> live.
        </p>
        <pre class="wb-code">{{
          JSON.stringify(
            {
              ready: gpu.ready.value,
              usable: gpu.usable.value,
              tier: gpu.tier.value,
              reason: gpu.info.value?.reason,
              vendor: gpu.info.value?.vendor,
              renderer: gpu.info.value?.renderer,
              webgl1: gpu.info.value?.webgl1,
              webgl2: gpu.info.value?.webgl2,
            },
            null,
            2,
          )
        }}</pre>
      </m3e-card>

      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <h2 class="wb-card__title">Host Registry (<code>useHostRegistry()</code>)</h2>
        </div>
        <m3e-divider />
        <p class="wb-card__desc">
          App-scoped registry populated by <code>createUiPlugin()</code>.
        </p>
        <pre class="wb-code">{{
          JSON.stringify(
            {
              overlays: registry.overlays.length,
              settingsPanels: registry.settingsPanels.length,
              heroBackdrops: backdropNames,
              layouts: layoutNames,
              contentSelector: uiContext.contentSelector,
              teleportTarget: uiContext.teleportTarget,
              lang: uiContext.lang,
              pagePath: uiContext.pagePath,
            },
            null,
            2,
          )
        }}</pre>
      </m3e-card>
    </div>

    <m3e-card variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">Active Style Preset: <code>{{ presetId }}</code></h2>
      </div>
      <m3e-divider />
      <div class="wb-stage">
        <SiteNotice :notices="sampleNotices" :dismissible="false" />

        <CalloutBox kind="info" title="Preset Inheritance Preview">
          Switch the global preset in the top bar (or pick <code>zh-TW</code> / <code>de-DE</code>
          to see locale-scoped <code>provideUiMessages()</code> overrides in action).
          <DocHint
            label="How it works"
            title="4-Tier Precedence"
            text="Explicit prop > `pageVariants` > `provideUiVariants()` preset > component default."
          />
        </CalloutBox>

        <WavyDivider />

        <FactLine
          text="Reference blocks inherit the active preset seamlessly. Explore `energy.css` and `usePointerLight()` tokens."
        />

        <p style="margin: 0; font-size: 0.9rem; line-height: 1.7">
          Powered by <InlineTagList :items="['Vue 3', 'M3E', 'OKLCH', '3D Emboss']" />.
        </p>

        <LinkCard
          title="akari-ui-components Architecture"
          description="Framework-agnostic Vue 3 primitives, prose, technical reference, fluid walls, and annotation review tools."
          url="#workbench/primitives"
          domain="akari-ui-components"
          image="/covers/spring-curves.svg"
          date="2026-12-23"
          reading-time="4 min"
          :tags="['vue3', 'm3e', 'tokens']"
        />
      </div>
      <pre class="wb-code">{{ presetJson }}</pre>
    </m3e-card>
  </section>
</template>
