<script setup lang="ts">
import '@m3e/icons/outlined/fact_check'
import { computed, ref } from 'vue'
import {
  DocHint,
  ImagePreview,
  type DocHintKind,
  type DocHintPosition,
  type DocHintType,
  type ImagePreviewType,
} from '../../../src/primitives'
import {
  CalloutBox,
  ChatTranscript,
  LinkCard,
  type CalloutKind,
  type CalloutType,
  type ChatButton,
  type ChatCard,
  type ChatMessage,
  type ChatParticipantMap,
  type ChatTranscriptType,
  type LinkCardImageFit,
  type LinkCardType,
} from '../../../src/prose'

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const LANDSCAPE_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6750A4"/>
      <stop offset="55%" stop-color="#9A82DB"/>
      <stop offset="100%" stop-color="#EADDFF"/>
    </linearGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4F378B"/>
      <stop offset="100%" stop-color="#21005D"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#sky)"/>
  <circle cx="490" cy="110" r="56" fill="#FFD8E4" opacity="0.92"/>
  <path d="M0 250 Q160 175 320 235 T640 205 L640 360 L0 360 Z" fill="#381E72" opacity="0.72"/>
  <path d="M0 285 Q210 215 410 278 T640 245 L640 360 L0 360 Z" fill="url(#hill)"/>
  <text x="28" y="48" font-family="system-ui,sans-serif" font-size="22" font-weight="600" fill="#FFFFFF" opacity="0.9">SVG Landscape · 640×360</text>
</svg>
`)

const TEAL_DIAGRAM_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 320">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#006874"/>
      <stop offset="100%" stop-color="#4FD8EB"/>
    </linearGradient>
  </defs>
  <rect width="560" height="320" fill="url(#bg)"/>
  <rect x="44" y="96" width="132" height="128" rx="20" fill="#FFFFFF" opacity="0.92"/>
  <rect x="214" y="96" width="132" height="128" rx="20" fill="#97F0FF" opacity="0.92"/>
  <rect x="384" y="96" width="132" height="128" rx="20" fill="#001F24" opacity="0.88"/>
  <path d="M176 160 H214 M346 160 H384" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
  <text x="110" y="166" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#00363D">Input</text>
  <text x="280" y="166" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#00363D">Tokens</text>
  <text x="450" y="166" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">Surface</text>
  <text x="28" y="44" font-family="system-ui,sans-serif" font-size="20" font-weight="600" fill="#FFFFFF">Token Flow Diagram · #006874</text>
</svg>
`)

const BADGE_ICON_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" shape-rendering="crispEdges">
  <rect width="128" height="128" rx="16" fill="#F3EDF7"/>
  <rect x="24" y="24" width="32" height="32" fill="#6750A4"/>
  <rect x="56" y="24" width="32" height="32" fill="#9A82DB"/>
  <rect x="88" y="24" width="16" height="32" fill="#D0BCFF"/>
  <rect x="24" y="56" width="32" height="32" fill="#006874"/>
  <rect x="56" y="56" width="32" height="32" fill="#4FD8EB"/>
  <rect x="24" y="88" width="64" height="16" fill="#7D5260"/>
</svg>
`)

// 1. DocHint controls
const hintType = ref<'inherit' | DocHintType>('inherit')
const hintKind = ref<DocHintKind>('detail')
const hintPosition = ref<DocHintPosition>('above')
const resolvedHintType = computed<DocHintType | undefined>(() =>
  hintType.value === 'inherit' ? undefined : hintType.value,
)

// 2. ImagePreview controls
const previewType = ref<'inherit' | ImagePreviewType>('inherit')
const controlledOpen = ref(false)
const controlledBtn = ref<HTMLElement | null>(null)
const resolvedPreviewType = computed<ImagePreviewType | undefined>(() =>
  previewType.value === 'inherit' ? undefined : previewType.value,
)

function openControlledPreview(): void {
  controlledOpen.value = true
}

// 3. CalloutBox controls
const calloutType = ref<'inherit' | CalloutType>('inherit')
const calloutKind = ref<CalloutKind>('tip')
const calloutCollapsible = ref(true)
const calloutDefaultOpen = ref(true)
const resolvedCalloutType = computed<CalloutType | undefined>(() =>
  calloutType.value === 'inherit' ? undefined : calloutType.value,
)
const calloutKinds: readonly CalloutKind[] = [
  'info',
  'tip',
  'warning',
  'danger',
  'example',
  'help',
  'deprecated',
]

// 4. LinkCard controls
const cardType = ref<'inherit' | LinkCardType>('inherit')
const cardImageFit = ref<'inherit' | LinkCardImageFit>('inherit')
const cardUsePixelArt = ref(false)
const resolvedCardType = computed<LinkCardType | undefined>(() =>
  cardType.value === 'inherit' ? undefined : cardType.value,
)
const resolvedCardImageFit = computed<LinkCardImageFit | undefined>(() =>
  cardImageFit.value === 'inherit' ? undefined : cardImageFit.value,
)
const cardImageSrc = computed(() => (cardUsePixelArt.value ? BADGE_ICON_SVG : LANDSCAPE_SVG))

// 5. ChatTranscript controls
const chatType = ref<'inherit' | ChatTranscriptType>('inherit')
const chatOneShot = ref(false)
const resolvedChatType = computed<ChatTranscriptType | undefined>(() =>
  chatType.value === 'inherit' ? undefined : chatType.value,
)

const chatParticipants: ChatParticipantMap = {
  user: { label: 'Author', align: 'end', icon: 'person' },
  assistant: { label: 'Assistant', align: 'start', icon: 'smart_toy' },
  reviewer: { label: 'Reviewer', align: 'start', icon: 'fact_check' },
}

const chatMessages: ChatMessage[] = [
  {
    role: 'user',
    text: 'Can you summarize `design-tokens` and attach the diagram?',
    hint: {
      label: 'Inline query',
      title: 'Token lookup',
      text: 'Messages support inline `code` and attached `DocHint` notes.',
      kind: 'tip',
    },
  },
  {
    role: 'reviewer',
    text: 'Keep the summary concise and verify external link safety.',
    hint: {
      label: 'Review rule',
      text: 'Unsafe schemes like `javascript:` are stripped before rendering.',
      kind: 'rule',
    },
  },
  { role: 'divider', text: 'Draft ready' },
  {
    role: 'assistant',
    markdown: true,
    text: [
      '**Summary**: Theme colors flow from `--md-sys-color-*` tokens into every surface.',
      '',
      '- Works across light and dark schemes',
      '- Supports [safe external links](https://example.com)',
      '',
      `![Token flow diagram](${TEAL_DIAGRAM_SVG})`,
    ].join('\n'),
  },
]

const chatButtons: ChatButton[] = [
  {
    label: 'Inspect details',
    loading: 'Loading details',
    messages: [
      {
        role: 'assistant',
        markdown: true,
        text: 'Try clicking **Dismiss** below to remove this appended branch, or use **Reset** in the header.',
      },
    ],
    buttons: [
      {
        label: 'Show checklist',
        reply: ['reviewer: Contrast checked', 'assistant: All surfaces pass theme parity.'],
      },
      {
        label: 'Dismiss',
        dismiss: true,
      },
    ],
  },
  {
    label: 'Verify security',
    messages: [
      {
        role: 'assistant',
        text: 'All `html: false` sanitization rules active; scripts remain escaped.',
        hint: { label: 'Limit', text: 'Raw HTML tags never execute.', kind: 'limit' },
      },
    ],
  },
]

const chatCard: ChatCard = {
  title: 'Material Token Architecture',
  description: 'Semantic color, shape, and motion tokens shared by every subpackage.',
  url: 'https://example.com/tokens',
  image: BADGE_ICON_SVG,
  imageFit: 'pixelated',
  domain: 'example.com',
}
</script>

<template>
  <section class="wb-section">
    <header class="pp-intro">
      <h2 class="pp-intro__title">Primitives &amp; Prose</h2>
      <p class="pp-intro__desc">
        Leave any <code>type</code> selector on <strong>inherit</strong> to test the global Style Preset switcher in the top bar.
      </p>
    </header>

    <!-- 1. DocHint -->
    <article class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>DocHint</h3>
          <p class="pp-subtitle">Progressive-disclosure inline tooltip (desktop) and bottom sheet (mobile).</p>
        </div>
        <span class="pp-badge">{{ hintType === 'inherit' ? 'preset' : hintType }}</span>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="hintType">
            <option value="inherit">inherit (preset)</option>
            <option value="pill">pill</option>
            <option value="icon">icon</option>
            <option value="underline">underline</option>
          </select>
        </label>
        <label class="wb-control">
          <span>kind</span>
          <select v-model="hintKind">
            <option value="detail">detail</option>
            <option value="tip">tip</option>
            <option value="rule">rule</option>
            <option value="limit">limit</option>
          </select>
        </label>
        <label class="wb-control">
          <span>position</span>
          <select v-model="hintPosition">
            <option value="above">above</option>
            <option value="below">below</option>
            <option value="above-after">above-after</option>
            <option value="below-after">below-after</option>
          </select>
        </label>
      </div>

      <div class="wb-stage">
        <p class="pp-prose-line">
          Hover, focus, or tap the inline note for <code>resolveUrl</code>
          <DocHint
            label="URL resolution"
            title="Context-aware links"
            text="Relative paths pass through `resolveUrl` from `useUiContext()`. See [example docs](https://example.com) for details."
            :kind="hintKind"
            :position="hintPosition"
            :type="resolvedHintType"
          />
          to inspect its tooltip behavior across <code>pill</code>, <code>icon</code>, and <code>underline</code> modes.
        </p>
      </div>
    </article>

    <!-- 2. ImagePreview -->
    <article class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>ImagePreview</h3>
          <p class="pp-subtitle">Uncontrolled thumbnail trigger and controlled modal preview with zoom/rotate.</p>
        </div>
        <span class="pp-badge">{{ previewType === 'inherit' ? 'preset' : previewType }}</span>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="previewType">
            <option value="inherit">inherit (preset)</option>
            <option value="tinted">tinted</option>
            <option value="neutral">neutral</option>
          </select>
        </label>
        <button
          ref="controlledBtn"
          type="button"
          class="wb-btn"
          @click="openControlledPreview"
        >
          Open controlled preview
        </button>
      </div>

      <div class="wb-stage pp-media-row">
        <div class="pp-media-item">
          <ImagePreview
            :src="LANDSCAPE_SVG"
            alt="Offline SVG landscape with #6750A4 dominant color"
            :meta="{ width: 640, height: 360, color: '#6750A4' }"
            :type="resolvedPreviewType"
          />
          <span class="pp-caption">Built-in trigger (<code>#6750A4</code>)</span>
        </div>

        <div class="pp-media-item">
          <p class="pp-caption">Controlled instance (<code>#006874</code>) launches from the button above.</p>
          <ImagePreview
            v-model:open="controlledOpen"
            :src="TEAL_DIAGRAM_SVG"
            alt="Token flow diagram with #006874 dominant color"
            :origin="controlledBtn"
            :meta="{ width: 560, height: 320, color: '#006874' }"
            :type="resolvedPreviewType"
          />
        </div>
      </div>
    </article>

    <!-- 3. CalloutBox -->
    <article class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>CalloutBox</h3>
          <p class="pp-subtitle">Seven semantic kinds, collapsible disclosure, and custom <code>#icon</code> slot.</p>
        </div>
        <span class="pp-badge">{{ calloutType === 'inherit' ? 'preset' : calloutType }}</span>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="calloutType">
            <option value="inherit">inherit (preset)</option>
            <option value="tonal">tonal</option>
            <option value="outlined">outlined</option>
            <option value="accent-bar">accent-bar</option>
          </select>
        </label>
        <label class="wb-control">
          <span>kind</span>
          <select v-model="calloutKind">
            <option v-for="k in calloutKinds" :key="k" :value="k">{{ k }}</option>
          </select>
        </label>
        <label class="wb-control pp-checkbox">
          <input v-model="calloutCollapsible" type="checkbox" />
          <span>collapsible</span>
        </label>
        <label class="wb-control pp-checkbox">
          <input v-model="calloutDefaultOpen" type="checkbox" />
          <span>defaultOpen</span>
        </label>
      </div>

      <div class="wb-stage">
        <CalloutBox
          :key="`callout-${calloutCollapsible}-${calloutDefaultOpen}`"
          :kind="calloutKind"
          :type="resolvedCalloutType"
          :collapsible="calloutCollapsible"
          :default-open="calloutDefaultOpen"
        >
          <p>
            Callout surfaces adapt automatically to the active seed color, scheme, and contrast tokens.
          </p>
        </CalloutBox>

        <CalloutBox kind="example" title="Custom #icon slot" :type="resolvedCalloutType">
          <template #icon>
            <span class="pp-custom-icon" aria-hidden="true">★</span>
          </template>
          <p>Override the default M3E outlined icon with any inline SVG or Vue component.</p>
        </CalloutBox>
      </div>
    </article>

    <!-- 4. LinkCard -->
    <article class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>LinkCard</h3>
          <p class="pp-subtitle">Compact horizontal row, hero cover, and editorial post card with <code>imageFit</code>.</p>
        </div>
        <span class="pp-badge">{{ cardType === 'inherit' ? 'preset' : cardType }}</span>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="cardType">
            <option value="inherit">inherit (preset)</option>
            <option value="compact">compact</option>
            <option value="cover">cover</option>
            <option value="post">post</option>
          </select>
        </label>
        <label class="wb-control">
          <span>imageFit</span>
          <select v-model="cardImageFit">
            <option value="inherit">inherit (preset)</option>
            <option value="contain">contain</option>
            <option value="cover">cover</option>
            <option value="pixelated">pixelated</option>
          </select>
        </label>
        <label class="wb-control pp-checkbox">
          <input v-model="cardUsePixelArt" type="checkbox" />
          <span>pixel icon fixture</span>
        </label>
      </div>

      <div class="wb-stage">
        <LinkCard
          title="Composing Reusable Design Systems"
          description="Practical patterns for semantic tokens, 4-tier variant precedence, and lazy subpackage bundles."
          url="https://example.com/design-systems"
          :image="cardImageSrc"
          :image-fit="resolvedCardImageFit"
          domain="example.com"
          date="2026-12-23"
          :tags="['design-system', 'vue', 'tokens']"
          :reading-time="6"
          :type="resolvedCardType"
        />
      </div>
    </article>

    <!-- 5. ChatTranscript -->
    <article class="wb-card">
      <div class="wb-card__header">
        <div>
          <h3>ChatTranscript</h3>
          <p class="pp-subtitle">Multi-actor transcript with lazy sanitized Markdown, image preview, inline hints, actions, and card.</p>
        </div>
        <span class="pp-badge">{{ chatType === 'inherit' ? 'preset' : chatType }}</span>
      </div>

      <div class="wb-controls">
        <label class="wb-control">
          <span>type</span>
          <select v-model="chatType">
            <option value="inherit">inherit (preset)</option>
            <option value="im">im</option>
            <option value="minimal">minimal</option>
            <option value="terminal">terminal</option>
          </select>
        </label>
        <label class="wb-control pp-checkbox">
          <input v-model="chatOneShot" type="checkbox" />
          <span>oneShot</span>
        </label>
      </div>

      <div class="wb-stage">
        <ChatTranscript
          caption="Interactive multi-actor dialogue"
          :participants="chatParticipants"
          :messages="chatMessages"
          :buttons="chatButtons"
          :card="chatCard"
          :one-shot="chatOneShot"
          :type="resolvedChatType"
        />
      </div>
    </article>
  </section>
</template>

<style scoped>
.pp-intro {
  margin-block-end: 20px;
}

.pp-intro__title {
  margin: 0 0 6px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 22px;
  font-weight: 600;
  line-height: 28px;
}

.pp-intro__desc {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 14px;
  line-height: 20px;
}

.pp-subtitle {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  line-height: 18px;
}

.pp-badge {
  flex: none;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}

.pp-checkbox {
  flex-direction: row;
  gap: 6px;
  align-items: center;
  cursor: pointer;
}

.pp-checkbox input {
  accent-color: var(--md-sys-color-primary, #6750a4);
}

.pp-prose-line {
  margin: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 15px;
  line-height: 1.7;
}

.pp-media-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
  align-items: start;
}

.pp-media-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pp-media-item :deep(img) {
  max-inline-size: 100%;
  border-radius: 12px;
}

.pp-caption {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 18px;
}

.pp-custom-icon {
  display: inline-grid;
  place-items: center;
  inline-size: 18px;
  block-size: 18px;
  font-size: 15px;
  line-height: 1;
}
</style>
