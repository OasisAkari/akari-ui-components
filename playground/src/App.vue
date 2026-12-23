<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createNavigationGuardRegistry,
  provideGpuTier,
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  useHostOverlays,
  useHostSettingsPanels,
  type AkariVariantMap,
} from '../../src/core'
import { configureGpuDetector } from '../../src/gpu'
import WbSelect from './components/WbSelect.vue'
import FluidSection from './sections/FluidSection.vue'
import OverviewSection from './sections/OverviewSection.vue'
import PrimitivesProseSection from './sections/PrimitivesProseSection.vue'
import ReferenceSection from './sections/ReferenceSection.vue'
import ReviewSection from './sections/ReviewSection.vue'

type SectionId = 'overview' | 'primitives' | 'reference' | 'fluid' | 'review'
type PresetId = 'default' | 'clean-docs' | 'expressive' | 'editorial-blog'
type GpuOverride = 'auto' | 'GOOD' | 'BAD'
type DirectionMode = 'auto' | 'ltr' | 'rtl'

const SEED_SWATCHES = ['#6750A4', '#006874', '#9C4146', '#386A20', '#B55000'] as const

const STYLE_PRESETS: Record<PresetId, AkariVariantMap> = {
  default: {},
  'clean-docs': {
    DocHint: { type: 'icon' },
    ImagePreview: { type: 'neutral' },
    CalloutBox: { type: 'outlined' },
    LinkCard: { type: 'compact', imageFit: 'contain' },
    ChatTranscript: { type: 'minimal' },
    AliasBar: { type: 'inline' },
    FactLine: { type: 'subtle' },
    InlineTagList: { type: 'conjunction' },
    EntityMeta: { type: 'inline' },
    CommandSpec: { type: 'card', syntax: 'cli' },
    CliOptionsTable: { type: 'table' },
    ConfigSchemaTable: { type: 'table' },
    CapabilityMatrix: { type: 'matrix' },
    ApiCatalog: { type: 'compact' },
    DependencyList: { type: 'collapsible' },
    FluidWall: { type: 'ambient' },
    ReviewTool: { type: 'compact' },
  },
  expressive: {
    DocHint: { type: 'pill' },
    ImagePreview: { type: 'tinted' },
    CalloutBox: { type: 'tonal' },
    LinkCard: { type: 'cover', imageFit: 'cover' },
    ChatTranscript: { type: 'im' },
    AliasBar: { type: 'pills' },
    FactLine: { type: 'tinted' },
    InlineTagList: { type: 'chips' },
    EntityMeta: { type: 'card' },
    CommandSpec: { type: 'card', syntax: 'cli' },
    CliOptionsTable: { type: 'list' },
    ConfigSchemaTable: { type: 'cards' },
    CapabilityMatrix: { type: 'auto' },
    ApiCatalog: { type: 'detailed' },
    DependencyList: { type: 'pills' },
    FluidWall: { type: 'interactive' },
    ReviewTool: { type: 'floating' },
  },
  'editorial-blog': {
    DocHint: { type: 'underline' },
    ImagePreview: { type: 'neutral' },
    CalloutBox: { type: 'accent-bar' },
    LinkCard: { type: 'post', imageFit: 'cover' },
    ChatTranscript: { type: 'terminal' },
    AliasBar: { type: 'inline' },
    FactLine: { type: 'tinted' },
    InlineTagList: { type: 'conjunction' },
    EntityMeta: { type: 'inline' },
    CommandSpec: { type: 'inline', syntax: 'cli' },
    CliOptionsTable: { type: 'list' },
    ConfigSchemaTable: { type: 'cards' },
    CapabilityMatrix: { type: 'single' },
    ApiCatalog: { type: 'compact' },
    DependencyList: { type: 'pills' },
    FluidWall: { type: 'static' },
    ReviewTool: { type: 'compact' },
  },
}

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview & Host Slots', icon: 'widgets' },
  { id: 'primitives', label: 'Primitives & Prose', icon: 'layers' },
  { id: 'reference', label: 'Technical Reference', icon: 'code' },
  { id: 'fluid', label: 'Fluid Wall', icon: 'bolt' },
  { id: 'review', label: 'Review Plugin', icon: 'rate_review' },
]

const M3E_VARIANT_OPTIONS = [
  'tonal-spot',
  'content',
  'expressive',
  'vibrant',
  'neutral',
  'monochrome',
] as const

const CONTRAST_OPTIONS = ['standard', 'medium', 'high'] as const
const MOTION_OPTIONS = ['expressive', 'standard'] as const
const PRESET_OPTIONS = ['default', 'clean-docs', 'expressive', 'editorial-blog'] as const

const LOCALE_OPTIONS = [
  { value: 'zh-CN', label: 'zh-CN' },
  { value: 'en-US', label: 'en-US' },
  { value: 'ja-JP', label: 'ja-JP' },
  { value: 'ko-KR', label: 'ko-KR' },
  { value: 'fr-FR', label: 'fr-FR' },
  { value: 'ar-SA', label: 'ar-SA' },
  { value: 'zh-TW', label: 'zh-TW (override)' },
  { value: 'de-DE', label: 'de-DE (override)' },
] as const

const GPU_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'GOOD', label: 'Force GOOD' },
  { value: 'BAD', label: 'Force BAD' },
] as const

const scheme = ref<'light' | 'dark'>('light')
const seedColor = ref<string>('#6750A4')
const m3eVariant = ref<'tonal-spot' | 'content' | 'expressive' | 'vibrant' | 'neutral' | 'monochrome'>('tonal-spot')
const contrast = ref<'standard' | 'medium' | 'high'>('standard')
const motionScheme = ref<'expressive' | 'standard'>('expressive')
const locale = ref('zh-CN')
const direction = ref<DirectionMode>('auto')
const presetId = ref<PresetId>('default')
const gpuOverride = ref<GpuOverride>('auto')
const activeSection = ref<SectionId>('overview')
const sidebarOpen = ref(false)
const drawerOpen = ref(false)

const themeRef = ref<HTMLElement | null>(null)
const mirroredSheet = ref<CSSStyleSheet | null>(null)
const mirroredProps: string[] = []
const navGuards = createNavigationGuardRegistry()

const resolvedDir = computed<'ltr' | 'rtl'>(() => {
  if (direction.value !== 'auto') return direction.value
  return locale.value.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr'
})

const directionOptions = computed(() => [
  { value: 'auto', label: `auto (${resolvedDir.value})` },
  { value: 'ltr', label: 'ltr' },
  { value: 'rtl', label: 'rtl' },
])

const activePreset = computed<AkariVariantMap>(() => STYLE_PRESETS[presetId.value])

const activeSectionTitle = computed(
  () => SECTIONS.find((s) => s.id === activeSection.value)?.label ?? 'Workbench',
)

provideUiContext(() => ({
  lang: locale.value,
  base: '/',
  pagePath: `/workbench/${activeSection.value}`,
  pageTitle: activeSectionTitle.value,
  resolveUrl: (href: string) => href,
  resolveMediaMeta: (src: string) => {
    if (src.includes('6750A4')) return { width: 1200, height: 750, color: '#6750A4' }
    if (src.includes('006874')) return { width: 1200, height: 750, color: '#006874' }
    return null
  },
  onBeforeNavigate: (guard) => navGuards.register(guard),
  contentSelector: '#workbench-content',
  teleportTarget: 'body',
  hostReady: { timeoutMs: 250, event: 'akari-ready' },
}))

provideUiVariants(activePreset)

provideUiMessages({
  locales: {
    'zh-TW': {
      callout: { info: '重點提示', warning: '注意' },
      docHint: { detail: '細節說明' },
    },
    de: {
      callout: { info: 'Hinweis', warning: 'Warnung' },
      docHint: { detail: 'Details' },
    },
  },
})

const gpuState = provideGpuTier({ warnOnBad: false })
const hostOverlays = useHostOverlays()
const hostSettingsPanels = useHostSettingsPanels()

async function selectSection(id: SectionId): Promise<void> {
  if (id === activeSection.value) {
    sidebarOpen.value = false
    return
  }
  const allowed = await navGuards.run(`/workbench/${id}`)
  if (!allowed) return
  activeSection.value = id
  sidebarOpen.value = false
}

function applyDocumentAttrs(): void {
  const root = document.documentElement
  root.lang = locale.value
  root.dir = resolvedDir.value
  root.dataset.theme = scheme.value
  root.classList.toggle('dark', scheme.value === 'dark')
}

async function mirrorThemeTokens(): Promise<void> {
  await nextTick()
  const el = themeRef.value as (HTMLElement & { updateComplete?: Promise<unknown> }) | null
  if (!el) return
  if (el.updateComplete) {
    try {
      await el.updateComplete
    } catch {
      // ignore element update errors
    }
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

  const shadowSheets = el.shadowRoot?.adoptedStyleSheets ?? []
  const cssTexts: string[] = []
  for (const sheet of shadowSheets) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule.cssText.includes('--md-sys-')) {
          cssTexts.push(rule.cssText.replace(/:host(?![\w-])/g, ':root'))
        }
      }
    } catch {
      // cross-origin / unreadable stylesheet fallback
    }
  }

  if (cssTexts.length > 0 && 'adoptedStyleSheets' in document && typeof CSSStyleSheet === 'function') {
    if (!mirroredSheet.value) {
      mirroredSheet.value = new CSSStyleSheet()
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, mirroredSheet.value]
    }
    try {
      mirroredSheet.value.replaceSync(cssTexts.join('\n'))
    } catch {
      // ignore replaceSync error and fall through
    }
  }

  const computedStyle = getComputedStyle(el)
  const rootStyle = document.documentElement.style
  for (const prop of mirroredProps) {
    rootStyle.removeProperty(prop)
  }
  mirroredProps.length = 0
  for (let i = 0; i < computedStyle.length; i += 1) {
    const prop = computedStyle.item(i)
    if (prop.startsWith('--md-sys-')) {
      const value = computedStyle.getPropertyValue(prop)
      if (value) {
        rootStyle.setProperty(prop, value)
        mirroredProps.push(prop)
      }
    }
  }
}

async function applyGpuOverride(): Promise<void> {
  if (gpuOverride.value === 'auto') {
    configureGpuDetector({ forceTier: null, warnOnBad: false })
  } else {
    configureGpuDetector({ forceTier: gpuOverride.value, warnOnBad: false })
  }
  await gpuState.refresh()
}

watch([scheme, locale, resolvedDir], () => {
  applyDocumentAttrs()
  void mirrorThemeTokens()
})

watch([seedColor, m3eVariant, contrast, motionScheme], () => {
  void mirrorThemeTokens()
})

watch(gpuOverride, () => {
  void applyGpuOverride()
})

onMounted(() => {
  applyDocumentAttrs()
  void mirrorThemeTokens()
  document.documentElement.setAttribute('data-akari-ready', 'true')
  window.dispatchEvent(new Event('akari-ready'))
})

onBeforeUnmount(() => {
  if (mirroredSheet.value && 'adoptedStyleSheets' in document) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== mirroredSheet.value)
  }
})
</script>

<template>
  <m3e-theme
    ref="themeRef"
    :color="seedColor"
    :scheme="scheme"
    :variant="m3eVariant"
    :contrast="contrast"
    :motion="motionScheme"
  >
    <div class="wb-shell">
      <header class="wb-topbar">
        <m3e-icon-button
          class="wb-mobile-toggle"
          variant="standard"
          aria-label="Toggle navigation"
          @click="sidebarOpen = !sidebarOpen"
        >
          <m3e-icon name="menu" />
        </m3e-icon-button>

        <div class="wb-brand">
          <m3e-icon name="palette" />
          <span>akari-ui Workbench</span>
        </div>

        <div class="wb-topbar__controls">
          <m3e-button
            variant="tonal"
            size="small"
            shape="rounded"
            :title="scheme === 'dark' ? 'Switch to light' : 'Switch to dark'"
            @click="scheme = scheme === 'dark' ? 'light' : 'dark'"
          >
            <m3e-icon slot="icon" :name="scheme === 'dark' ? 'light_mode' : 'dark_mode'" />
            {{ scheme }}
          </m3e-button>

          <div class="wb-chip-group" aria-label="Seed color">
            <button
              v-for="color in SEED_SWATCHES"
              :key="color"
              type="button"
              class="wb-swatch"
              :style="{ backgroundColor: color }"
              :data-active="seedColor.toUpperCase() === color"
              :aria-label="`Seed ${color}`"
              @click="seedColor = color"
            />
            <input
              v-model="seedColor"
              type="color"
              class="wb-color-input"
              aria-label="Custom seed color"
            />
          </div>

          <WbSelect
            v-model="m3eVariant"
            label="Variant"
            :options="M3E_VARIANT_OPTIONS"
            compact
          />

          <WbSelect
            v-model="contrast"
            label="Contrast"
            :options="CONTRAST_OPTIONS"
            compact
          />

          <WbSelect
            v-model="motionScheme"
            label="Motion"
            :options="MOTION_OPTIONS"
            compact
          />

          <WbSelect
            v-model="locale"
            label="Locale"
            icon="public"
            :options="LOCALE_OPTIONS"
            compact
          />

          <WbSelect
            v-model="direction"
            label="Dir"
            :options="directionOptions"
            compact
          />

          <WbSelect
            v-model="presetId"
            label="Preset"
            icon="tune"
            :options="PRESET_OPTIONS"
            compact
          />

          <m3e-chip class="wb-gpu-chip" :data-tier="gpuState.tier.value ?? 'GOOD'">
            GPU: {{ gpuState.tier.value ?? '...' }}
          </m3e-chip>

          <WbSelect
            v-model="gpuOverride"
            label="GPU"
            :options="GPU_OPTIONS"
            compact
          />
        </div>

        <m3e-button
          :variant="drawerOpen ? 'filled' : 'tonal'"
          size="small"
          shape="rounded"
          @click="drawerOpen = !drawerOpen"
        >
          <m3e-icon slot="icon" name="settings" />
          Panels ({{ hostSettingsPanels.length }})
        </m3e-button>
      </header>

      <div class="wb-body">
        <nav class="wb-sidebar" :data-open="sidebarOpen" aria-label="Workbench sections">
          <m3e-nav-menu>
            <m3e-nav-menu-item
              v-for="section in SECTIONS"
              :key="section.id"
              :selected="activeSection === section.id"
              @click="selectSection(section.id)"
            >
              <m3e-icon slot="icon" :name="section.icon" />
              <span slot="label">{{ section.label }}</span>
            </m3e-nav-menu-item>
          </m3e-nav-menu>

          <m3e-divider />

          <m3e-card variant="outlined" class="wb-sidebar__meta-card">
            <div><strong>Preset:</strong> {{ presetId }}</div>
            <div><strong>Motion:</strong> {{ motionScheme }}</div>
            <div><strong>Locale:</strong> {{ locale }} ({{ resolvedDir }})</div>
            <div><strong>GPU:</strong> {{ gpuState.tier.value ?? 'pending' }}</div>
            <div><strong>Overlays:</strong> {{ hostOverlays.length }}</div>
            <div><strong>Settings Panels:</strong> {{ hostSettingsPanels.length }}</div>
          </m3e-card>
        </nav>

        <main id="workbench-content" class="wb-main">
          <OverviewSection
            v-if="activeSection === 'overview'"
            :preset-id="presetId"
            :preset-map="activePreset"
          />
          <PrimitivesProseSection v-else-if="activeSection === 'primitives'" />
          <ReferenceSection v-else-if="activeSection === 'reference'" />
          <FluidSection v-else-if="activeSection === 'fluid'" />
          <ReviewSection v-else-if="activeSection === 'review'" />
        </main>
      </div>

      <Transition name="wb-drawer">
        <div v-if="drawerOpen" class="wb-drawer-backdrop" @click.self="drawerOpen = false">
          <aside class="wb-drawer" aria-label="Host settings panels">
            <div class="wb-drawer__head">
              <h2 class="wb-card__title">Host Settings Panels</h2>
              <m3e-icon-button
                variant="standard"
                aria-label="Close drawer"
                @click="drawerOpen = false"
              >
                <m3e-icon name="close" />
              </m3e-icon-button>
            </div>
            <m3e-divider />
            <p class="wb-card__desc">
              Live components registered via <code>useHostSettingsPanels()</code> from installed plugins
              (<code>createFluidPlugin</code> &amp; <code>createReviewPlugin</code>).
            </p>
            <component
              :is="Panel"
              v-for="(Panel, idx) in hostSettingsPanels"
              :key="idx"
            />
          </aside>
        </div>
      </Transition>

      <component :is="Overlay" v-for="(Overlay, idx) in hostOverlays" :key="idx" />
    </div>
  </m3e-theme>
</template>
