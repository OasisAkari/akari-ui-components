<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  FLUID_TEXTURES,
  FLUID_VARIANTS,
  type FluidTexture,
  type FluidVariant,
} from '../../../src/fluid'
import {
  LoadingBar,
  PATTERN_NAMES,
  SocialIcon,
  WavyDivider,
  type AkariPatternName,
  type WavyDividerType,
} from '../../../src/primitives'
import {
  HERO_ALIGNS,
  HERO_LAYOUTS,
  HERO_SCRIMS,
  PageHero,
  PagePager,
  ReadingFabs,
  TocRail,
  type AkariHeroAlign,
  type AkariHeroLayout,
  type AkariHeroScrim,
  type PageHeroType,
  type PagePagerType,
  type ReadingFabsType,
  type ResolvedHero,
  type TocItem,
  type TocRailType,
} from '../../../src/reading'
import {
  DEFAULT_SETTINGS,
  ThemeSettingsPanel,
  type AkariColorScheme,
  type AkariContrastLevel,
  type AkariDirection,
  type AkariMotionScheme,
  type AkariThemeSettings,
} from '../../../src/settings'
import WbSelect from '../components/WbSelect.vue'
import WbSlider from '../components/WbSlider.vue'
import WbSwitch from '../components/WbSwitch.vue'

const props = defineProps<{
  presetId?: string
  scheme: 'light' | 'dark'
  seedColor: string
  contrast: AkariContrastLevel
  motionScheme: AkariMotionScheme
  direction: AkariDirection
}>()

const emit = defineEmits<{
  'update:scheme': [value: 'light' | 'dark']
  'update:seedColor': [value: string]
  'update:contrast': [value: AkariContrastLevel]
  'update:motionScheme': [value: AkariMotionScheme]
  'update:direction': [value: AkariDirection]
}>()

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const HERO_LIGHT_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="lbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#EADDFF"/>
      <stop offset="55%" stop-color="#D0BCFF"/>
      <stop offset="100%" stop-color="#9A82DB"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#lbg)"/>
  <circle cx="480" cy="128" r="76" fill="#FFFFFF" opacity="0.72"/>
  <path d="M0 300 Q190 210 380 280 T640 240 L640 420 L0 420 Z" fill="#6750A4" opacity="0.55"/>
  <path d="M0 335 Q220 265 440 325 T640 290 L640 420 L0 420 Z" fill="#4F378B" opacity="0.78"/>
</svg>
`)

const HERO_DARK_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="dbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#21005D"/>
      <stop offset="55%" stop-color="#381E72"/>
      <stop offset="100%" stop-color="#4F378B"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#dbg)"/>
  <circle cx="480" cy="128" r="64" fill="#D0BCFF" opacity="0.32"/>
  <path d="M0 300 Q190 210 380 280 T640 240 L640 420 L0 420 Z" fill="#141218" opacity="0.62"/>
  <path d="M0 335 Q220 265 440 325 T640 290 L640 420 L0 420 Z" fill="#0F0D13" opacity="0.88"/>
</svg>
`)

const HERO_EMERALD_LIGHT_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="elbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#C8F0D2"/>
      <stop offset="55%" stop-color="#76C893"/>
      <stop offset="100%" stop-color="#2D6A4F"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#elbg)"/>
  <circle cx="470" cy="120" r="78" fill="#E8F9EC" opacity="0.72"/>
  <path d="M0 290 Q180 205 360 275 T640 235 L640 420 L0 420 Z" fill="#2D6A4F" opacity="0.62"/>
  <path d="M0 335 Q210 260 430 320 T640 285 L640 420 L0 420 Z" fill="#1B4332" opacity="0.84"/>
</svg>
`)

const HERO_EMERALD_DARK_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="edbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#081C15"/>
      <stop offset="55%" stop-color="#1B4332"/>
      <stop offset="100%" stop-color="#2D6A4F"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#edbg)"/>
  <circle cx="470" cy="120" r="64" fill="#95D5B2" opacity="0.34"/>
  <path d="M0 290 Q180 205 360 275 T640 235 L640 420 L0 420 Z" fill="#0E281F" opacity="0.72"/>
  <path d="M0 335 Q210 260 430 320 T640 285 L640 420 L0 420 Z" fill="#071611" opacity="0.9"/>
</svg>
`)

const HERO_TERRACOTTA_LIGHT_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="tlbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFE0D2"/>
      <stop offset="55%" stop-color="#F2A07B"/>
      <stop offset="100%" stop-color="#C8553D"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#tlbg)"/>
  <circle cx="476" cy="126" r="76" fill="#FFF1EA" opacity="0.74"/>
  <path d="M0 298 Q185 212 375 278 T640 242 L640 420 L0 420 Z" fill="#B6462F" opacity="0.6"/>
  <path d="M0 338 Q220 262 440 324 T640 292 L640 420 L0 420 Z" fill="#7F2B1D" opacity="0.82"/>
</svg>
`)

const HERO_TERRACOTTA_DARK_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="tdbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2B120C"/>
      <stop offset="55%" stop-color="#6B271A"/>
      <stop offset="100%" stop-color="#A63F29"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#tdbg)"/>
  <circle cx="476" cy="126" r="62" fill="#FFB59D" opacity="0.32"/>
  <path d="M0 298 Q185 212 375 278 T640 242 L640 420 L0 420 Z" fill="#230E0A" opacity="0.72"/>
  <path d="M0 338 Q220 262 440 324 T640 292 L640 420 L0 420 Z" fill="#170907" opacity="0.9"/>
</svg>
`)

const HERO_OCEAN_LIGHT_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="olbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#C8F2F7"/>
      <stop offset="55%" stop-color="#5AC1D0"/>
      <stop offset="100%" stop-color="#006D77"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#olbg)"/>
  <circle cx="478" cy="124" r="76" fill="#E8FAFC" opacity="0.72"/>
  <path d="M0 296 Q190 210 380 280 T640 240 L640 420 L0 420 Z" fill="#006D77" opacity="0.6"/>
  <path d="M0 336 Q220 266 440 326 T640 290 L640 420 L0 420 Z" fill="#004D56" opacity="0.82"/>
</svg>
`)

const HERO_OCEAN_DARK_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="odbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#062228"/>
      <stop offset="55%" stop-color="#004D56"/>
      <stop offset="100%" stop-color="#0A6F7B"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#odbg)"/>
  <circle cx="478" cy="124" r="64" fill="#83DCE7" opacity="0.34"/>
  <path d="M0 296 Q190 210 380 280 T640 240 L640 420 L0 420 Z" fill="#08282E" opacity="0.72"/>
  <path d="M0 336 Q220 266 440 326 T640 290 L640 420 L0 420 Z" fill="#04191D" opacity="0.9"/>
</svg>
`)

type HeroImagePreset = 'purple' | 'emerald' | 'terracotta' | 'ocean'
const HERO_IMAGES: Record<HeroImagePreset, { light: string; dark: string; alt: string }> = {
  purple: {
    light: HERO_LIGHT_SVG,
    dark: HERO_DARK_SVG,
    alt: 'Abstract layered hills in light and dark purple schemes',
  },
  emerald: {
    light: HERO_EMERALD_LIGHT_SVG,
    dark: HERO_EMERALD_DARK_SVG,
    alt: 'Abstract botanical forest hills in light and dark emerald schemes',
  },
  terracotta: {
    light: HERO_TERRACOTTA_LIGHT_SVG,
    dark: HERO_TERRACOTTA_DARK_SVG,
    alt: 'Abstract sunset hills in light and dark terracotta schemes',
  },
  ocean: {
    light: HERO_OCEAN_LIGHT_SVG,
    dark: HERO_OCEAN_DARK_SVG,
    alt: 'Abstract coastal waves in light and dark ocean teal schemes',
  },
}

// 1. PageHero & Pattern Light
const heroType = ref('inherit')
const heroLayout = ref('inherit')
const heroAlign = ref<AkariHeroAlign>('start')
const heroScrim = ref<AkariHeroScrim>('auto')
const heroHeight = ref('auto')
const heroHideText = ref(false)
const heroPattern = ref<string>('dots')
const heroFit = ref<'cover' | 'contain'>('cover')
const heroImage = ref<HeroImagePreset>('purple')
const heroBackdrop = ref<'none' | 'fluid'>('none')
const heroFluidVariant = ref<FluidVariant>('silk')
const heroFluidTexture = ref<FluidTexture>('none')
const heroImageOptions = [
  { value: 'purple', label: 'purple' },
  { value: 'emerald', label: 'emerald' },
  { value: 'terracotta', label: 'terracotta' },
  { value: 'ocean', label: 'ocean' },
]
const heroBackdropOptions = [
  { value: 'none', label: 'none' },
  { value: 'fluid', label: 'fluid' },
]
const heroFluidVariantOptions = FLUID_VARIANTS.map((v) => ({ value: v, label: v }))
const heroFluidTextureOptions = FLUID_TEXTURES.map((t) => ({ value: t, label: t }))
const heroTypeOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  { value: 'split', label: 'split' },
  { value: 'banner', label: 'banner' },
  { value: 'minimal', label: 'minimal' },
  { value: 'aurora', label: 'aurora' },
]
const heroLayoutOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  ...HERO_LAYOUTS.map((layout) => ({ value: layout, label: layout })),
]
const heroAlignOptions = HERO_ALIGNS.map((align) => ({ value: align, label: align }))
const heroScrimOptions = HERO_SCRIMS.map((scrim) => ({ value: scrim, label: scrim }))
const heroHeightOptions = [
  { value: 'auto', label: 'auto' },
  { value: '280px', label: '280px' },
  { value: '360px', label: '360px' },
  { value: '440px', label: '440px' },
]

interface HeroComboPreset {
  id: string
  label: string
  type: string
  layout: string
  hideText: boolean
  align: AkariHeroAlign
  scrim: AkariHeroScrim
  height: string
  backdrop: 'none' | 'fluid'
}

const HERO_COMBO_PRESETS: readonly HeroComboPreset[] = [
  {
    id: 'aurora-split',
    label: 'Aurora Split',
    type: 'aurora',
    layout: 'split',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'aurora-split-reverse',
    label: 'Aurora Split-Reverse',
    type: 'aurora',
    layout: 'split-reverse',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'aurora-banner',
    label: 'Aurora Banner',
    type: 'aurora',
    layout: 'banner',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'aurora-full-bleed',
    label: 'Aurora Full-Bleed',
    type: 'aurora',
    layout: 'full-bleed',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'full-bleed-center-dark',
    label: 'Full-Bleed Center (Dark Scrim)',
    type: 'aurora',
    layout: 'full-bleed',
    hideText: false,
    align: 'center',
    scrim: 'dark',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'aurora-minimal',
    label: 'Aurora Minimal',
    type: 'aurora',
    layout: 'minimal',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
  {
    id: 'image-only',
    label: 'Image-Only (Textless)',
    type: 'aurora',
    layout: 'image-only',
    hideText: true,
    align: 'start',
    scrim: 'auto',
    height: '360px',
    backdrop: 'none',
  },
  {
    id: 'fluid-split',
    label: 'Fluid Backdrop + Split',
    type: 'aurora',
    layout: 'split',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'fluid',
  },
  {
    id: 'reset',
    label: 'Reset to Preset',
    type: 'inherit',
    layout: 'inherit',
    hideText: false,
    align: 'start',
    scrim: 'auto',
    height: 'auto',
    backdrop: 'none',
  },
]

const activeHeroComboId = ref<string>('reset')

function applyHeroCombo(combo: HeroComboPreset): void {
  activeHeroComboId.value = combo.id
  heroType.value = combo.type
  heroLayout.value = combo.layout
  heroHideText.value = combo.hideText
  heroAlign.value = combo.align
  heroScrim.value = combo.scrim
  heroHeight.value = combo.height
  heroBackdrop.value = combo.backdrop
}

const patternOptions = [
  { value: 'none', label: 'none' },
  ...PATTERN_NAMES.map((name) => ({ value: name, label: name })),
]
const resolvedHeroType = computed<PageHeroType | undefined>(() =>
  heroType.value === 'inherit' ? undefined : (heroType.value as PageHeroType),
)
const resolvedHeroLayout = computed<AkariHeroLayout | undefined>(() =>
  heroLayout.value === 'inherit' ? undefined : (heroLayout.value as AkariHeroLayout),
)
const resolvedHeroHeight = computed<string | undefined>(() =>
  heroHeight.value === 'auto' ? undefined : heroHeight.value,
)
const resolvedHeroEffectiveTextless = computed(
  () => heroHideText.value || heroLayout.value === 'image-only',
)
const heroStatusBadge = computed(() => {
  const parts = [
    heroType.value === 'inherit' ? `preset(${props.presetId ?? 'default'})` : heroType.value,
    heroLayout.value === 'inherit' ? null : heroLayout.value,
    heroAlign.value !== 'start' ? `align:${heroAlign.value}` : null,
    heroScrim.value !== 'auto' ? `scrim:${heroScrim.value}` : null,
    resolvedHeroEffectiveTextless.value ? 'textless' : null,
    heroHeight.value !== 'auto' ? heroHeight.value : null,
  ].filter(Boolean)
  return parts.join(' · ')
})
const resolvedPattern = computed<AkariPatternName | null>(() =>
  heroPattern.value === 'none' ? null : (heroPattern.value as AkariPatternName),
)
const heroSpec = computed<ResolvedHero>(() => {
  const image = HERO_IMAGES[heroImage.value]
  return {
    src: image.light,
    darkSrc: image.dark,
    alt: image.alt,
    date: { text: 'December 23, 2026', datetime: '2026-12-23' },
    tagline: 'Reusable hero layouts with reactive SVG patterns and scheme-aware imagery.',
    fit: heroFit.value,
    color: 'auto',
    pattern: heroPattern.value === 'none' ? 'none' : (heroPattern.value as AkariPatternName),
  }
})

// 2. WavyDivider, LoadingBar & SocialIcon
const dividerType = ref('inherit')
const dividerTypeOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  { value: 'wavy', label: 'wavy' },
  { value: 'hairline', label: 'hairline' },
  { value: 'luminous', label: 'luminous' },
]
const resolvedDividerType = computed<WavyDividerType | undefined>(() =>
  dividerType.value === 'inherit' ? undefined : (dividerType.value as WavyDividerType),
)

const loadingProgress = ref(0.45)
const loadingVisible = ref(true)
const loadingBooting = ref(false)
let loadTimer: number | undefined

function simulateLoad(): void {
  if (loadTimer !== undefined) window.clearInterval(loadTimer)
  loadingVisible.value = true
  loadingBooting.value = true
  loadingProgress.value = 0.08
  loadTimer = window.setInterval(() => {
    loadingBooting.value = false
    const next = Math.min(1, loadingProgress.value + 0.18)
    loadingProgress.value = next
    if (next >= 1) {
      window.clearInterval(loadTimer)
      loadTimer = undefined
      window.setTimeout(() => {
        loadingVisible.value = false
      }, 280)
    }
  }, 160)
}

onBeforeUnmount(() => {
  if (loadTimer !== undefined) window.clearInterval(loadTimer)
})

// 3. TocRail, ReadingFabs & PagePager
const tocType = ref('inherit')
const pagerType = ref('inherit')
const fabsType = ref('inherit')
const showFabs = ref(true)
const lastNavigated = ref('')
const tocTypeOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  { value: 'indicator', label: 'indicator' },
  { value: 'minimal', label: 'minimal' },
  { value: 'luminous', label: 'luminous' },
]
const pagerTypeOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  { value: 'cards', label: 'cards' },
  { value: 'minimal', label: 'minimal' },
  { value: 'luminous', label: 'luminous' },
]
const fabsTypeOptions = [
  { value: 'inherit', label: 'inherit (preset)' },
  { value: 'tonal', label: 'tonal' },
  { value: 'luminous', label: 'luminous' },
]
const resolvedTocType = computed<TocRailType | undefined>(() =>
  tocType.value === 'inherit' ? undefined : (tocType.value as TocRailType),
)
const resolvedPagerType = computed<PagePagerType | undefined>(() =>
  pagerType.value === 'inherit' ? undefined : (pagerType.value as PagePagerType),
)
const resolvedFabsType = computed<ReadingFabsType | undefined>(() =>
  fabsType.value === 'inherit' ? undefined : (fabsType.value as ReadingFabsType),
)

const sampleHeadings: TocItem[] = [
  { id: 'rs-hero', text: 'PageHero & Patterns', level: 2 },
  { id: 'rs-primitives', text: 'Dividers, Progress & Social Icons', level: 2 },
  { id: 'rs-lit-cards', text: 'Pointer Light Cards', level: 2 },
  { id: 'rs-reading-chrome', text: 'TocRail, ReadingFabs & PagePager', level: 2 },
  { id: 'rs-settings', text: 'ThemeSettingsPanel', level: 2 },
]

function onPagerNavigate(href: string, event: Event): void {
  event.preventDefault()
  lastNavigated.value = href
}

// 4. ThemeSettingsPanel bidirectional wiring
const localVariant = ref<AkariThemeSettings['variant']>(DEFAULT_SETTINGS.variant)
const localTextSize = ref<AkariThemeSettings['textSize']>(DEFAULT_SETTINGS.textSize)
const localSchemeMode = ref<AkariColorScheme>(props.scheme)

const panelSettings = computed<AkariThemeSettings>(() => ({
  color: props.seedColor,
  variant: localVariant.value,
  scheme: localSchemeMode.value === 'light' || localSchemeMode.value === 'dark' ? props.scheme : localSchemeMode.value,
  contrast: props.contrast,
  motion: props.motionScheme,
  direction: props.direction,
  textSize: localTextSize.value,
}))

function onSettingsUpdate(next: AkariThemeSettings): void {
  localVariant.value = next.variant
  localTextSize.value = next.textSize
  localSchemeMode.value = next.scheme
  if (next.color !== props.seedColor) emit('update:seedColor', next.color)
  if (next.contrast !== props.contrast) emit('update:contrast', next.contrast)
  if (next.motion !== props.motionScheme) emit('update:motionScheme', next.motion)
  if (next.direction !== props.direction) emit('update:direction', next.direction)
  if ((next.scheme === 'light' || next.scheme === 'dark') && next.scheme !== props.scheme) {
    emit('update:scheme', next.scheme)
  }
}

// 5. Pointer light surface for standalone cards
</script>

<template>
  <section class="wb-section rs-section">
    <header class="rs-intro">
      <h2 class="rs-intro__title">Reading &amp; Settings</h2>
      <p class="rs-intro__desc">
        Leave <code>type</code> selectors on <strong>inherit</strong> to test global Style Preset overrides across
        <code>PageHero</code>, <code>WavyDivider</code>, <code>TocRail</code>, and <code>PagePager</code>.
      </p>
    </header>

    <!-- 1. PageHero & Pattern -->
    <m3e-card id="rs-hero" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>PageHero &amp; Patterns</h3>
          <p class="rs-subtitle">Decoupled hero layouts (split, split-reverse, banner, full-bleed, minimal, image-only) with aurora surface, scrims, and SVG patterns.</p>
        </div>
        <m3e-chip variant="outlined">{{ heroStatusBadge }}</m3e-chip>
      </div>

      <div class="rs-combo-strip" role="group" aria-label="Quick hero style combinations">
        <span class="rs-caption rs-combo-strip__label">Quick combinations:</span>
        <m3e-button
          v-for="combo in HERO_COMBO_PRESETS"
          :key="combo.id"
          :variant="activeHeroComboId === combo.id ? 'filled' : 'tonal'"
          size="extra-small"
          shape="rounded"
          @click="applyHeroCombo(combo)"
        >
          {{ combo.label }}
        </m3e-button>
      </div>

      <div class="wb-controls">
        <WbSelect v-model="heroType" label="type" :options="heroTypeOptions" compact />
        <WbSelect v-model="heroLayout" label="layout" :options="heroLayoutOptions" compact />
        <WbSelect
          :model-value="heroAlign"
          label="align"
          :options="heroAlignOptions"
          compact
          @update:model-value="heroAlign = $event as AkariHeroAlign"
        />
        <WbSelect
          :model-value="heroScrim"
          label="scrim"
          :options="heroScrimOptions"
          compact
          @update:model-value="heroScrim = $event as AkariHeroScrim"
        />
        <WbSelect v-model="heroHeight" label="height" :options="heroHeightOptions" compact />
        <WbSwitch v-model="heroHideText" label="Textless (hideText)" />
        <WbSelect v-model="heroPattern" label="pattern" :options="patternOptions" compact />
        <WbSelect
          :model-value="heroFit"
          label="fit"
          :options="['cover', 'contain']"
          compact
          @update:model-value="heroFit = $event as 'cover' | 'contain'"
        />
        <WbSelect
          :model-value="heroImage"
          label="hero image"
          :options="heroImageOptions"
          compact
          @update:model-value="heroImage = $event as HeroImagePreset"
        />
        <WbSelect
          :model-value="heroBackdrop"
          label="backdrop"
          :options="heroBackdropOptions"
          compact
          @update:model-value="heroBackdrop = $event as 'none' | 'fluid'"
        />
        <WbSelect
          v-if="heroBackdrop === 'fluid'"
          :model-value="heroFluidVariant"
          label="fluid variant"
          :options="heroFluidVariantOptions"
          compact
          @update:model-value="heroFluidVariant = $event as FluidVariant"
        />
        <WbSelect
          v-if="heroBackdrop === 'fluid'"
          :model-value="heroFluidTexture"
          label="fluid texture"
          :options="heroFluidTextureOptions"
          compact
          @update:model-value="heroFluidTexture = $event as FluidTexture"
        />
      </div>

      <div
        class="wb-stage rs-hero-stage"
        :data-akari-pattern="resolvedPattern ?? undefined"
      >
        <PageHero
          :hero="heroSpec"
          title="Material Reading Surfaces"
          :scheme="scheme"
          :pattern="resolvedPattern"
          :type="resolvedHeroType"
          :layout="resolvedHeroLayout"
          :align="heroAlign"
          :scrim="heroScrim"
          :height="resolvedHeroHeight"
          :hide-text="heroHideText"
          :backdrop="heroBackdrop === 'none' ? false : heroBackdrop"
          :backdrop-props="
            heroBackdrop === 'fluid'
              ? { variant: heroFluidVariant, texture: heroFluidTexture }
              : undefined
          "
        />
      </div>
    </m3e-card>

    <!-- 2. WavyDivider, LoadingBar & SocialIcon -->
    <m3e-card id="rs-primitives" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>WavyDivider, LoadingBar &amp; SocialIcon</h3>
          <p class="rs-subtitle">Lightweight expressive chrome primitives for documentation shells and prose.</p>
        </div>
        <m3e-chip variant="outlined">{{ dividerType === 'inherit' ? 'preset' : dividerType }}</m3e-chip>
      </div>

      <div class="wb-controls">
        <WbSelect v-model="dividerType" label="WavyDivider type" :options="dividerTypeOptions" compact />
        <WbSlider
          :model-value="Math.round(loadingProgress * 100)"
          label="LoadingBar %"
          :min="0"
          :max="100"
          :step="5"
          @update:model-value="loadingProgress = $event / 100"
        />
        <WbSwitch v-model="loadingVisible" label="visible" />
        <WbSwitch v-model="loadingBooting" label="booting" />
        <m3e-button variant="tonal" size="small" shape="rounded" @click="simulateLoad">
          Simulate load
        </m3e-button>
      </div>

      <div class="wb-stage rs-primitives-stage">
        <div class="rs-bar-frame">
          <LoadingBar
            class="rs-bar-demo"
            :progress="loadingProgress"
            :visible="loadingVisible"
            :booting="loadingBooting"
          />
          <span class="rs-caption">Scoped LoadingBar preview ({{ Math.round(loadingProgress * 100) }}%)</span>
        </div>

        <div class="rs-divider-stack">
          <span class="rs-caption">Active divider ({{ dividerType === 'inherit' ? 'preset' : dividerType }})</span>
          <WavyDivider :type="resolvedDividerType" />
          <span class="rs-caption">Primary tinted wavy divider</span>
          <WavyDivider type="wavy" color="var(--md-sys-color-primary, #6750a4)" />
        </div>

        <div class="rs-icons-row">
          <span class="rs-icon-pill"><SocialIcon icon="github" /> <code>github</code></span>
          <span class="rs-icon-pill"><SocialIcon icon="npm" /> <code>npm</code></span>
          <span class="rs-icon-pill"><SocialIcon icon="public" /> <code>public</code></span>
          <span class="rs-icon-pill"><SocialIcon icon="code" /> <code>code</code></span>
        </div>
      </div>
    </m3e-card>

    <!-- 3. Pointer Light Cards -->
    <m3e-card id="rs-lit-cards" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>Pointer Light Surface Cards</h3>
          <p class="rs-subtitle">Move a mouse or pen across the cards to drive batched <code>--akari-light-x/y</code> glow layers.</p>
        </div>
        <m3e-chip variant="outlined">{{ resolvedPattern ?? 'none' }}</m3e-chip>
      </div>

      <div
        class="wb-stage rs-lit-grid"
        :data-akari-pattern="resolvedPattern ?? 'dots'"
      >
        <div
          v-for="card in [
            { title: 'Pattern Tile', text: 'Uses CSS masks driven by --akari-pattern-tile.' },
            { title: 'Read-Before-Write rAF', text: 'Single layout pass keeps pointer tracking smooth.' },
            { title: 'Reduced Motion Safe', text: 'Hover glow disables cleanly under reduced motion.' },
          ]"
          :key="card.title"
          class="rs-lit-card"
          data-akari-lit
        >
          <span class="rs-lit-card__layer" data-akari-pattern-layer aria-hidden="true"></span>
          <strong>{{ card.title }}</strong>
          <p>{{ card.text }}</p>
        </div>
      </div>
    </m3e-card>

    <!-- 4. TocRail, ReadingFabs & PagePager -->
    <m3e-card id="rs-reading-chrome" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>TocRail, ReadingFabs &amp; PagePager</h3>
          <p class="rs-subtitle">On-page navigation rail, floating reading controls, and SPA-delegated pager cards.</p>
        </div>
        <m3e-chip variant="outlined">{{ tocType === 'inherit' ? 'preset' : tocType }}</m3e-chip>
      </div>

      <div class="wb-controls">
        <WbSelect v-model="tocType" label="TocRail type" :options="tocTypeOptions" compact />
        <WbSelect v-model="pagerType" label="PagePager type" :options="pagerTypeOptions" compact />
        <WbSelect v-model="fabsType" label="ReadingFabs type" :options="fabsTypeOptions" compact />
        <WbSwitch v-model="showFabs" label="Show ReadingFabs" />
      </div>

      <div class="wb-stage rs-reading-grid">
        <TocRail
          overline="On this section"
          :headings="sampleHeadings"
          :type="resolvedTocType"
        />
        <div class="rs-pager-col">
          <PagePager
            :prev="{ text: 'Search & Motion', link: '#search' }"
            :next="{ text: 'Overview & Host Slots', link: '#overview' }"
            :type="resolvedPagerType"
            @navigate="onPagerNavigate"
          />
          <p v-if="lastNavigated" class="rs-caption">
            Intercepted SPA navigate event: <code>{{ lastNavigated }}</code>
          </p>
        </div>
      </div>

      <ReadingFabs
        v-if="showFabs"
        :headings="sampleHeadings"
        :motion="motionScheme"
        :type="resolvedFabsType"
        overline="Jump to section"
      />
    </m3e-card>

    <!-- 5. ThemeSettingsPanel -->
    <m3e-card id="rs-settings" variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>ThemeSettingsPanel</h3>
          <p class="rs-subtitle">Controlled settings panel wired bidirectionally to the live workbench theme tokens.</p>
        </div>
        <m3e-chip variant="outlined">{{ localTextSize }}</m3e-chip>
      </div>

      <div class="wb-stage rs-settings-stage" :style="{ fontSize: localTextSize }">
        <ThemeSettingsPanel
          :model-value="panelSettings"
          id-prefix="wb-theme-settings"
          @update:model-value="onSettingsUpdate"
        />
      </div>
    </m3e-card>
  </section>
</template>

<style scoped>
.rs-intro {
  margin-block-end: 20px;
}

.rs-intro__title {
  margin: 0 0 6px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 22px;
  font-weight: 600;
  line-height: 28px;
}

.rs-intro__desc {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 14px;
  line-height: 20px;
}

.rs-subtitle {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  line-height: 18px;
}

.rs-caption {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 18px;
}

.rs-combo-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.rs-combo-strip__label {
  font-weight: 500;
  margin-inline-end: 2px;
}

.rs-hero-stage {
  --akari-ui-surface-radius: 24px;
  --akari-ui-surface-padding: 16px;
  --akari-ui-hero-inset: 8px;
  padding: 20px;
  overflow: visible;
}

.rs-primitives-stage {
  display: grid;
  gap: 18px;
}

.rs-bar-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 16px 12px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  overflow: hidden;
}

.rs-bar-demo {
  position: absolute !important;
  inset-block-start: 0;
  inset-inline: 0;
}

.rs-divider-stack {
  display: grid;
  gap: 10px;
}

.rs-icons-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.rs-icon-pill {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  padding: 6px 12px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: 999px;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 13px;
}

.rs-icon-pill :deep(svg),
.rs-icon-pill :deep(m3e-icon) {
  inline-size: 18px;
  block-size: 18px;
  --m3e-icon-size: 18px;
}

.rs-lit-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.rs-lit-card {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 16px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: 16px;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.rs-lit-card p {
  margin: 6px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  line-height: 1.5;
}

.rs-lit-card__layer {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

.rs-reading-grid {
  display: grid;
  grid-template-columns: minmax(180px, 240px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

@media (max-width: 720px) {
  .rs-reading-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.rs-pager-col {
  display: grid;
  gap: 10px;
}

.rs-settings-stage {
  max-inline-size: 560px;
}
</style>
