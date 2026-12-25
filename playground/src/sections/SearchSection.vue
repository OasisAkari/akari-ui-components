<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  M3_SPATIAL_SPRINGS,
  MorphDialog,
  createMorphDialog,
  prefersReducedMotion,
  springAt,
  springSettle,
  type AkariMotionScheme,
} from '../../../src/motion'
import {
  SearchDock,
  useSearch,
  type AkariSearchDockAlign,
  type AkariSearchDockVariant,
} from '../../../src/search'
import WbSelect from '../components/WbSelect.vue'
import WbSlider from '../components/WbSlider.vue'
import WbSwitch from '../components/WbSwitch.vue'
import WbTextField from '../components/WbTextField.vue'

type SearchDialogTypeOption = 'auto' | 'modal' | 'fullscreen' | 'top-sheet'
type SearchDialogMobileLayoutOption = 'fullscreen' | 'top-sheet' | 'modal'

const SEARCH_DIALOG_TYPE_OPTIONS: readonly SearchDialogTypeOption[] = [
  'auto',
  'fullscreen',
  'top-sheet',
  'modal',
]
const SEARCH_DIALOG_MOBILE_LAYOUT_OPTIONS: readonly SearchDialogMobileLayoutOption[] = [
  'fullscreen',
  'top-sheet',
  'modal',
]

const props = defineProps<{
  motionScheme: AkariMotionScheme
  searchLatencyMs: number
  searchSimulateError: boolean
  searchDialogType: SearchDialogTypeOption
  searchDialogMobileLayout: SearchDialogMobileLayoutOption
}>()

const emit = defineEmits<{
  'update:searchLatencyMs': [value: number]
  'update:searchSimulateError': [value: boolean]
  'update:searchDialogType': [value: SearchDialogTypeOption]
  'update:searchDialogMobileLayout': [value: SearchDialogMobileLayoutOption]
}>()

const search = useSearch()

function onSearchDialogTypeChange(value: string): void {
  if (SEARCH_DIALOG_TYPE_OPTIONS.includes(value as SearchDialogTypeOption)) {
    emit('update:searchDialogType', value as SearchDialogTypeOption)
  }
}

function onSearchDialogMobileLayoutChange(value: string): void {
  if (SEARCH_DIALOG_MOBILE_LAYOUT_OPTIONS.includes(value as SearchDialogMobileLayoutOption)) {
    emit('update:searchDialogMobileLayout', value as SearchDialogMobileLayoutOption)
  }
}

// 1. SearchDock live lab controls
const dockVariantOptions = [
  { value: '', label: 'inherit (preset)' },
  { value: 'bar', label: 'bar' },
  { value: 'pill', label: 'pill' },
  { value: 'icon', label: 'icon' },
  { value: 'hero', label: 'hero' },
  { value: 'luminous', label: 'luminous' },
]
const dockAlignOptions = [
  { value: '', label: 'inherit (preset)' },
  { value: 'start', label: 'start' },
  { value: 'center', label: 'center' },
  { value: 'end', label: 'end' },
]
const dockElevationOptions = [
  { value: 'auto', label: 'auto' },
  { value: '0', label: '0' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: '5', label: '5' },
]

const dockVisible = ref(true)
const dockVariant = ref('')
const dockAlign = ref('')
const dockPlaceholder = ref('')
const dockFill = ref(false)
const dockImmersive = ref(false)
const dockShowShortcut = ref(true)
const dockShadow = ref(true)
const dockElevation = ref('auto')
const dockBackground = ref('')
const dockBorderColor = ref('')

const resolvedDockVariant = computed<AkariSearchDockVariant | undefined>(() =>
  dockVariant.value ? (dockVariant.value as AkariSearchDockVariant) : undefined,
)
const resolvedDockAlign = computed<AkariSearchDockAlign | undefined>(() =>
  dockAlign.value ? (dockAlign.value as AkariSearchDockAlign) : undefined,
)
const resolvedDockElevation = computed<number | undefined>(() =>
  dockElevation.value === 'auto' ? undefined : Number(dockElevation.value),
)

// 2. Motion & MorphDialog live lab
const morphDialog = createMorphDialog()

function openMorphDialog(event: Event): void {
  const target = event.currentTarget
  if (target instanceof HTMLElement) {
    morphDialog.open(target)
  }
}

const CHART_W = 560
const CHART_H = 180
const PAD_X = 28
const PAD_TOP = 30
const PAD_BOTTOM = 26
const MAX_TIME_S = 0.9

function springMetrics(scheme: AkariMotionScheme) {
  const spring = M3_SPATIAL_SPRINGS[scheme]
  const samples = 90
  let peak = 1
  const points: string[] = []
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * MAX_TIME_S
    const y = springAt(spring, t)
    if (y > peak) peak = y
    const px = PAD_X + (t / MAX_TIME_S) * (CHART_W - PAD_X * 2)
    // Scale [0, 1.15] vertically so underdamped overshoot sits cleanly in view.
    const normalized = y / 1.15
    const py = CHART_H - PAD_BOTTOM - normalized * (CHART_H - PAD_TOP - PAD_BOTTOM)
    points.push(`${px.toFixed(1)},${py.toFixed(1)}`)
  }
  return {
    scheme,
    spring,
    path: `M ${points.join(' L ')}`,
    overshootPct: Math.max(0, (peak - 1) * 100),
    settleMs: Math.round(springSettle(spring) * 1000),
  }
}

const expressiveCurve = computed(() => springMetrics('expressive'))
const standardCurve = computed(() => springMetrics('standard'))
const activeCurve = computed(() =>
  props.motionScheme === 'expressive' ? expressiveCurve.value : standardCurve.value,
)
const targetLineY = CHART_H - PAD_BOTTOM - (1 / 1.15) * (CHART_H - PAD_TOP - PAD_BOTTOM)
const baseLineY = CHART_H - PAD_BOTTOM
const reducedMotion = computed(() => prefersReducedMotion())
</script>

<template>
  <section class="wb-section">
    <header class="sm-intro">
      <h2 class="sm-intro__title">Search &amp; Motion</h2>
      <p class="sm-intro__desc">
        Click the topbar search trigger, switch to another section to watch <code>SearchDock</code> fly home,
        or leave <code>variant</code> / <code>align</code> on <strong>inherit</strong> to test global Style Presets.
      </p>
    </header>

    <!-- 1. Search & SearchDock Live Lab -->
    <m3e-card variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>Search &amp; SearchDock Live Lab</h3>
          <p class="sm-subtitle">
            Anchored floating field flying between the topbar trigger and the landing container below.
          </p>
        </div>
        <m3e-chip variant="outlined">{{ dockVariant || 'preset' }}</m3e-chip>
      </div>

      <div class="wb-controls">
        <WbSelect v-model="dockVariant" label="variant" :options="dockVariantOptions" compact />
        <WbSelect v-model="dockAlign" label="align" :options="dockAlignOptions" compact />
        <WbSelect v-model="dockElevation" label="elevation" :options="dockElevationOptions" compact />
        <WbTextField v-model="dockPlaceholder" label="placeholder" placeholder="Default placeholder" compact />
        <WbTextField v-model="dockBackground" label="background" placeholder="CSS color" compact />
        <WbTextField v-model="dockBorderColor" label="borderColor" placeholder="CSS color" compact />
        <WbSwitch v-model="dockVisible" label="Show SearchDock" />
        <WbSwitch v-model="dockFill" label="fill" />
        <WbSwitch v-model="dockImmersive" label="immersive" />
        <WbSwitch v-model="dockShowShortcut" label="showShortcut" />
        <WbSwitch v-model="dockShadow" label="shadow" />
        <WbSlider
          :model-value="searchLatencyMs"
          label="Simulated latency (ms)"
          :min="0"
          :max="1000"
          :step="20"
          @update:model-value="emit('update:searchLatencyMs', $event)"
        />
        <WbSwitch
          :model-value="searchSimulateError"
          label="Simulate search error"
          @update:model-value="emit('update:searchSimulateError', $event)"
        />
      </div>

      <div class="wb-controls sm-dialog-controls">
        <span class="sm-dock-landing__label">SearchDialog Mobile Layout</span>
        <WbSelect
          :model-value="searchDialogType"
          label="type"
          :options="SEARCH_DIALOG_TYPE_OPTIONS"
          compact
          @update:model-value="onSearchDialogTypeChange"
        />
        <WbSelect
          :model-value="searchDialogMobileLayout"
          label="mobileLayout"
          :options="SEARCH_DIALOG_MOBILE_LAYOUT_OPTIONS"
          compact
          @update:model-value="onSearchDialogMobileLayoutChange"
        />
        <m3e-button
          variant="tonal"
          size="small"
          shape="rounded"
          data-akari-prismatic
          @click="search?.openSearch()"
        >
          <m3e-icon slot="icon" name="search" />
          Open SearchDialog
        </m3e-button>
      </div>

      <div class="wb-stage">
        <div class="sm-dock-landing" :data-fill="dockFill || undefined">
          <span class="sm-dock-landing__label">SearchDock landing box</span>
          <SearchDock
            v-if="dockVisible"
            :variant="resolvedDockVariant"
            :align="resolvedDockAlign"
            :placeholder="dockPlaceholder || undefined"
            :fill="dockFill"
            :immersive="dockImmersive"
            :show-shortcut="dockShowShortcut"
            :shadow="dockShadow"
            :elevation="resolvedDockElevation"
            :background="dockBackground || undefined"
            :border-color="dockBorderColor || undefined"
          />
          <p v-else class="sm-dock-landing__empty">
            Dock hidden — the floating search trigger flies back to the topbar.
          </p>
        </div>
      </div>
    </m3e-card>

    <!-- 2. Motion & MorphDialog Live Lab -->
    <m3e-card variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>Motion &amp; MorphDialog Live Lab</h3>
          <p class="sm-subtitle">
            Container transform dialog and live unit-mass M3 damped spring physics computed via <code>springAt</code>.
          </p>
        </div>
        <m3e-chip variant="outlined">{{ motionScheme }}</m3e-chip>
      </div>

      <div class="wb-controls">
        <m3e-button
          variant="filled"
          size="small"
          shape="rounded"
          data-akari-prismatic
          @click="openMorphDialog"
        >
          <m3e-icon slot="icon" name="animation" />
          Open MorphDialog
        </m3e-button>
        <m3e-chip variant="outlined">
          Reduced motion: {{ reducedMotion ? 'on' : 'off' }}
        </m3e-chip>
      </div>

      <div class="wb-stage sm-motion-grid">
        <svg
          class="sm-spring-chart"
          :viewBox="`0 0 ${CHART_W} ${CHART_H}`"
          role="img"
          :aria-label="`M3 ${motionScheme} spatial spring response curve`"
        >
          <line :x1="PAD_X" :y1="baseLineY" :x2="CHART_W - PAD_X" :y2="baseLineY" class="sm-axis" />
          <line :x1="PAD_X" :y1="targetLineY" :x2="CHART_W - PAD_X" :y2="targetLineY" class="sm-target" />
          <text :x="PAD_X" :y="targetLineY - 6" class="sm-axis-label">1.0 target</text>
          <text :x="PAD_X" :y="CHART_H - 8" class="sm-axis-label">0 ms</text>
          <text :x="CHART_W - PAD_X" :y="CHART_H - 8" text-anchor="end" class="sm-axis-label">900 ms</text>

          <path
            :d="expressiveCurve.path"
            class="sm-curve sm-curve--expressive"
            :class="{ 'is-active': motionScheme === 'expressive' }"
          />
          <path
            :d="standardCurve.path"
            class="sm-curve sm-curve--standard"
            :class="{ 'is-active': motionScheme === 'standard' }"
          />
        </svg>

        <div class="sm-spring-stats">
          <div class="sm-stat">
            <span class="sm-stat__label">Active scheme</span>
            <strong>{{ activeCurve.scheme }}</strong>
          </div>
          <div class="sm-stat">
            <span class="sm-stat__label">Damping ratio (ζ)</span>
            <strong>{{ activeCurve.spring.dampingRatio }}</strong>
          </div>
          <div class="sm-stat">
            <span class="sm-stat__label">Stiffness (k)</span>
            <strong>{{ activeCurve.spring.stiffness }}</strong>
          </div>
          <div class="sm-stat">
            <span class="sm-stat__label">Peak overshoot</span>
            <strong>{{ activeCurve.overshootPct.toFixed(1) }}%</strong>
          </div>
          <div class="sm-stat">
            <span class="sm-stat__label">Settle time (0.1%)</span>
            <strong>{{ activeCurve.settleMs }} ms</strong>
          </div>
          <div class="sm-legend">
            <span class="sm-legend__item sm-legend__item--expressive">Expressive</span>
            <span class="sm-legend__item sm-legend__item--standard">Standard</span>
          </div>
        </div>
      </div>

      <MorphDialog
        :state="morphDialog"
        title-id="wb-morph-dialog-title"
        title="Container Transform"
        icon="animation"
        :motion="motionScheme"
        lock-scroll
      >
        <p class="sm-dialog-copy">
          This dialog morphs directly out of its trigger button using <code>useContainerTransform</code> with the
          active <strong>{{ motionScheme }}</strong> motion scheme.
        </p>
        <p class="sm-dialog-copy">
          Press <kbd>Escape</kbd> or click the backdrop to return to the trigger and restore focus.
        </p>
      </MorphDialog>
    </m3e-card>
  </section>
</template>

<style scoped>
.sm-intro {
  margin-block-end: 20px;
}

.sm-intro__title {
  margin: 0 0 6px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 22px;
  font-weight: 600;
  line-height: 28px;
}

.sm-intro__desc {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 14px;
  line-height: 20px;
}

.sm-subtitle {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  line-height: 18px;
}

.sm-dialog-controls {
  align-items: center;
  margin-block-start: 12px;
  padding-block-start: 12px;
  border-block-start: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

.sm-dock-landing {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-block-size: 132px;
  padding: 18px;
  border: 2px dashed var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-low, #f7f2fa) 70%, transparent);
}

.sm-dock-landing[data-fill] {
  min-block-size: 156px;
}

.sm-dock-landing__label {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.sm-dock-landing__empty {
  margin: auto 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
}

.sm-motion-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(200px, 1fr);
  gap: 20px;
  align-items: center;
}

@media (max-width: 720px) {
  .sm-motion-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.sm-spring-chart {
  inline-size: 100%;
  block-size: auto;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .sm-spring-chart {
  background: var(--md-sys-color-surface-container-low, #1d1b20);
}

.sm-axis {
  stroke: var(--md-sys-color-outline-variant, #cac4d0);
  stroke-width: 1;
}

.sm-target {
  stroke: var(--md-sys-color-outline, #79747e);
  stroke-width: 1;
  stroke-dasharray: 4 4;
}

.sm-axis-label {
  fill: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.sm-curve {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
  opacity: 0.35;
  transition: opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.sm-curve.is-active {
  stroke-width: 3;
  opacity: 1;
}

.sm-curve--expressive {
  stroke: var(--md-sys-color-primary, #6750a4);
}

.sm-curve--standard {
  stroke: var(--md-sys-color-tertiary, #7d5260);
}

.sm-spring-stats {
  display: grid;
  gap: 8px;
}

.sm-stat {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 13px;
}

.sm-stat__label {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.sm-legend {
  display: flex;
  gap: 14px;
  margin-block-start: 4px;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.sm-legend__item {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.sm-legend__item::before {
  content: '';
  inline-size: 10px;
  block-size: 3px;
  border-radius: 2px;
}

.sm-legend__item--expressive::before {
  background: var(--md-sys-color-primary, #6750a4);
}

.sm-legend__item--standard::before {
  background: var(--md-sys-color-tertiary, #7d5260);
}

.sm-dialog-copy {
  margin: 0 0 12px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 14px;
  line-height: 22px;
}

.sm-dialog-copy:last-child {
  margin-block-end: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sm-curve {
    transition: none;
  }
}
</style>
