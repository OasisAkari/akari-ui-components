<script lang="ts">
import type MarkdownIt from 'markdown-it'
import type { Component } from 'vue'
import { isExternalUrl, isSafeUrl } from '../core'

export type ChatTranscriptType = 'im' | 'minimal' | 'terminal' | 'luminous'

export interface ChatTranscriptProps {
  /** Shorthand lines (`user: ...`, `assistant: ...`, or custom participant aliases). */
  log?: string[]
  /** Explicit message objects, taking precedence over `log`. */
  messages?: ChatMessage[]
  /** Optional caption shown above the transcript. */
  caption?: string
  /** Custom participant definitions merged over default `user` and `assistant`. */
  participants?: ChatParticipantMap
  /** Avatar URL override for the default `assistant` participant. */
  assistantAvatar?: string
  /** Interactive action buttons attached to the last start-aligned base message. */
  buttons?: ChatButton[]
  /** Fixed pixel width applied to all images inside the transcript when > 0. */
  imageWidth?: number
  /** Optional link card rendered at the end of the transcript. */
  card?: ChatCard | null
  /** Disable sibling buttons after any one button in the group is clicked. */
  oneShot?: boolean
  /** Optional custom Markdown renderer; when omitted, `markdown-it` loads lazily on demand. */
  renderMarkdown?: (text: string) => string
  /** Visual presentation variant (4-tier resolved). */
  type?: ChatTranscriptType
}

interface ChatMarkdownEnv {
  [key: string | symbol]: unknown
  resolveUrl: (href: string) => string
  viewImage: (alt: string) => string
  viewImageNoAlt: string
  viewLarge: string
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  )
}

function resolveSafeHref(raw: string, resolveUrl: (href: string) => string): string | null {
  if (!isSafeUrl(raw)) {
    return null
  }
  return isExternalUrl(raw) ? raw : resolveUrl(raw)
}

/**
 * Lazily compiled singleton Markdown renderer for transcript bubbles.
 * Raw HTML is disabled, URLs are validated with `isSafeUrl`, and external links
 * gain safe `target`/`rel` attributes. Per-render context arrives via `env`.
 */
type MarkdownItInstance = InstanceType<typeof MarkdownIt>

let cachedMarkdownRenderer: MarkdownItInstance | null = null
let markdownRendererPromise: Promise<MarkdownItInstance> | null = null

function configureChatMarkdownRenderer(MarkdownItCtor: typeof MarkdownIt): MarkdownItInstance {
  const md = new MarkdownItCtor({
    html: false,
    linkify: true,
    breaks: true,
    typographer: false,
  })

  md.core.ruler.after('inline', 'chat-natural-image', (state) => {
    for (const token of state.tokens) {
      const children = token.children
      if (!children) {
        continue
      }
      for (let index = 0; index < children.length; index += 1) {
        const child = children[index]
        const next = children[index + 1]
        if (
          !child ||
          child.type !== 'image' ||
          !next ||
          next.type !== 'text' ||
          !next.content.startsWith('{natural}')
        ) {
          continue
        }
        child.meta = { ...(child.meta ?? {}), natural: true }
        next.content = next.content.slice('{natural}'.length)
        if (!next.content) {
          children.splice(index + 1, 1)
        }
      }
    }
  })

  md.renderer.rules.link_open = (tokens, index, options, env, self) => {
    const token = tokens[index]!
    const mdEnv = env as Partial<ChatMarkdownEnv> | undefined
    const rawHref = String(token.attrGet('href') ?? '')
    const resolveUrl = mdEnv?.resolveUrl ?? ((href: string) => href)
    const safeHref = resolveSafeHref(rawHref, resolveUrl)
    if (!safeHref) {
      if (token.attrs) {
        token.attrs = token.attrs.filter(([name]) => name !== 'href')
      }
      return self.renderToken(tokens, index, options)
    }
    token.attrSet('href', safeHref)
    if (isExternalUrl(safeHref)) {
      token.attrSet('target', '_blank')
      token.attrSet('rel', 'noreferrer noopener')
    }
    return self.renderToken(tokens, index, options)
  }

  md.renderer.rules.image = (tokens, index, _options, env) => {
    const token = tokens[index]!
    const mdEnv = env as Partial<ChatMarkdownEnv> | undefined
    const resolveUrl = mdEnv?.resolveUrl ?? ((href: string) => href)
    const rawSrc = String(token.attrGet('src') ?? '')
    const alt = token.content
    const safeSrc = resolveSafeHref(rawSrc, resolveUrl)
    if (!safeSrc) {
      return escapeHtml(alt)
    }
    const natural = token.meta?.natural === true
    const label = alt
      ? (mdEnv?.viewImage ? mdEnv.viewImage(alt) : `View image: ${alt}`)
      : (mdEnv?.viewImageNoAlt ?? 'View image')
    const viewLarge = mdEnv?.viewLarge ?? 'View larger image'
    return (
      `<button type="button" class="chat-transcript__image${
        natural ? ' chat-transcript__image--natural' : ''
      }" data-akari-media="managed" data-chat-image data-src="${escapeHtml(rawSrc)}" data-alt="${escapeHtml(alt)}"${
        natural ? ' data-natural="1"' : ''
      } aria-label="${escapeHtml(label)}" title="${escapeHtml(viewLarge)}">` +
      `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}" loading="lazy" draggable="false" />` +
      '<span class="chat-transcript__image-hint" aria-hidden="true"><m3e-icon name="zoom_in"></m3e-icon></span>' +
      '</button>'
    )
  }

  return md
}

function loadChatMarkdownRenderer(): Promise<MarkdownItInstance> {
  if (cachedMarkdownRenderer) {
    return Promise.resolve(cachedMarkdownRenderer)
  }
  if (!markdownRendererPromise) {
    markdownRendererPromise = import('markdown-it')
      .then((mod) => {
        const Ctor = (mod as { default?: typeof MarkdownIt }).default ?? (mod as unknown as typeof MarkdownIt)
        cachedMarkdownRenderer = configureChatMarkdownRenderer(Ctor)
        return cachedMarkdownRenderer
      })
      .catch((err) => {
        markdownRendererPromise = null
        throw err
      })
  }
  return markdownRendererPromise
}

/**
 * Preload and compile the lazy `markdown-it` renderer ahead of client hydration
 * so SSR-rendered Markdown bubbles hydrate without mismatch warnings.
 */
export async function preloadChatMarkdown(): Promise<void> {
  await loadChatMarkdownRenderer()
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/person'
import '@m3e/icons/outlined/smart_toy'
import '@m3e/icons/outlined/restart_alt'
import '@m3e/icons/outlined/zoom_in'
import '@m3e/icons/outlined/terminal'
import '@m3e/icons/outlined/chevron_right'

import { computed, onBeforeUnmount, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { useComponentI18n, useUiContext, useUiVariant } from '../core'
import DocHint from '../primitives/DocHint.vue'
import ImagePreview from '../primitives/ImagePreview.vue'
import LinkCard from './LinkCard.vue'
import {
  chatBubbles,
  chatButtonBubbles,
  chatSegments,
  getChatParticipant,
  resolveChatParticipants,
  type ChatBubble,
  type ChatButton,
  type ChatCard,
  type ChatImage,
  type ChatMessage,
  type ChatParticipant,
  type ChatParticipantMap,
} from './chat'
import { CHAT_TRANSCRIPT_LOCALES } from './i18n'

const CHAT_TRANSCRIPT_TYPES: readonly ChatTranscriptType[] = ['im', 'minimal', 'terminal', 'luminous']

const props = withDefaults(defineProps<ChatTranscriptProps>(), {
  log: () => [],
  messages: () => [],
  caption: '',
  participants: undefined,
  assistantAvatar: '',
  buttons: () => [],
  imageWidth: 0,
  card: null,
  oneShot: false,
  renderMarkdown: undefined,
})

const uiContext = useUiContext()
const variant = useUiVariant('ChatTranscript', props, { type: 'im' }, { type: CHAT_TRANSCRIPT_TYPES })
const resolvedType = computed<ChatTranscriptType>(() => variant.value.type)
const isImLike = computed(() => resolvedType.value === 'im' || resolvedType.value === 'luminous')
const { t } = useComponentI18n('chat', CHAT_TRANSCRIPT_LOCALES)

const participantMap = computed<Record<string, ChatParticipant>>(() => {
  const base = resolveChatParticipants(props.participants)
  if (base.user && !props.participants?.user?.label) {
    base.user = { ...base.user, label: t('userLabel') }
  }
  if (base.assistant && !props.participants?.assistant?.label) {
    base.assistant = { ...base.assistant, label: t('assistantLabel') }
  }
  if (base.assistant && props.assistantAvatar) {
    base.assistant = { ...base.assistant, avatar: props.assistantAvatar }
  }
  return base
})

function participantFor(role: string): ChatParticipant {
  return getChatParticipant(role, participantMap.value)
}

function alignFor(role: string): 'start' | 'end' {
  return participantFor(role).align ?? 'start'
}

function avatarFor(role: string): string {
  const src = participantFor(role).avatar ?? ''
  return src ? resolveMediaUrl(src) : ''
}

function iconFor(role: string): string | Component {
  const participant = participantFor(role)
  if (participant.icon) {
    return participant.icon
  }
  return role === 'assistant' ? 'smart_toy' : 'person'
}

function stringIconName(role: string): string | null {
  const icon = iconFor(role)
  return typeof icon === 'string' ? icon : null
}

function componentIcon(role: string): Component | null {
  const icon = iconFor(role)
  return typeof icon === 'string' ? null : icon
}

function labelFor(role: string): string {
  const participant = participantFor(role)
  return participant.label || participant.id
}

function resolveMediaUrl(src: string): string {
  if (!isSafeUrl(src)) {
    return ''
  }
  return isExternalUrl(src) ? src : uiContext.value.resolveUrl(src)
}

function isSafeImage(src: string): boolean {
  return Boolean(src && isSafeUrl(src))
}

const bubbles = computed(() => chatBubbles(props.log, props.messages, props.participants))

const showImLabels = computed(() => {
  if (props.participants && Object.keys(props.participants).length > 0) {
    return true
  }
  const speakers = new Set<string>()
  for (const bubble of bubbles.value) {
    if (bubble.role === 'divider') {
      continue
    }
    if (bubble.role !== 'user' && bubble.role !== 'assistant') {
      return true
    }
    speakers.add(bubble.role)
  }
  return speakers.size > 2
})

const imageWidthStyle = computed<Record<string, string> | undefined>(() =>
  props.imageWidth > 0
    ? { '--chat-transcript-image-width': `${props.imageWidth}px` }
    : undefined,
)

const cardView = computed<ChatCard | null>(() => {
  if (!props.card) {
    return null
  }
  return {
    ...props.card,
    ...(props.card.image ? { image: resolveMediaUrl(props.card.image) } : {}),
  }
})

interface ActionGroup {
  id: number
  parent: number
  bubbles: ChatBubble[]
  buttons: ChatButton[]
}

const groups = ref<ActionGroup[]>([])
const hiddenBaseFrom = ref<number | null>(null)
const pending = ref(false)
const busy = ref(false)
const completed = ref<Set<string>>(new Set())
const pendingLabel = ref('')
const status = ref('')
let actionRun = 0
let nextGroup = 0

interface TimelineBubble extends ChatBubble {
  key: string
  appended: boolean
  groupId: number
  actions: readonly ChatButton[]
  align: 'start' | 'end'
}

const timeline = computed<TimelineBubble[]>(() => {
  const items: TimelineBubble[] = []
  const visible = bubbles.value
    .map((bubble, index) => ({ bubble, index }))
    .filter(({ index }) => hiddenBaseFrom.value === null || index < hiddenBaseFrom.value)

  visible.forEach(({ bubble, index }, visibleIndex) => {
    const align = bubble.role === 'divider' ? 'start' : alignFor(bubble.role)
    const canAttachButtons =
      bubble.role !== 'divider' &&
      align === 'start' &&
      visibleIndex === visible.length - 1
    items.push({
      ...bubble,
      key: `base-${index}`,
      appended: false,
      groupId: 0,
      align,
      actions: canAttachButtons ? props.buttons : [],
    })
  })

  for (const group of groups.value) {
    group.bubbles.forEach((bubble, index) => {
      items.push({
        ...bubble,
        key: `group-${group.id}-${index}`,
        appended: true,
        groupId: group.id,
        align: bubble.role === 'divider' ? 'start' : alignFor(bubble.role),
        actions: index === group.bubbles.length - 1 ? group.buttons : [],
      })
    })
  }
  return items
})

const canReset = computed(
  () => groups.value.length > 0 || hiddenBaseFrom.value !== null || pending.value,
)

function segments(text: string) {
  return chatSegments(text)
}

const markdownVersion = ref(cachedMarkdownRenderer ? 1 : 0)

onServerPrefetch(async () => {
  if (!props.renderMarkdown && timeline.value.some((bubble) => bubble.markdown === true)) {
    try {
      await loadChatMarkdownRenderer()
      markdownVersion.value += 1
    } catch {
      // Gracefully fall back to escaped plain text if markdown-it is absent.
    }
  }
})

watch(
  () => !props.renderMarkdown && timeline.value.some((bubble) => bubble.markdown === true),
  (needed) => {
    if (!needed || cachedMarkdownRenderer || typeof window === 'undefined') {
      return
    }
    void loadChatMarkdownRenderer()
      .then(() => {
        markdownVersion.value += 1
      })
      .catch(() => {
        // Keep safely escaped plain text fallback when markdown-it cannot load.
      })
  },
  { immediate: true },
)

function renderMarkdownHtml(text: string): string {
  if (props.renderMarkdown) {
    return props.renderMarkdown(text)
  }
  // Establish reactive dependency so bubbles re-render once lazy load finishes.
  void markdownVersion.value
  if (!cachedMarkdownRenderer) {
    return escapeHtml(text).replace(/\r?\n/g, '<br>')
  }
  const env: ChatMarkdownEnv = {
    resolveUrl: uiContext.value.resolveUrl,
    viewImage: (alt: string) => t('viewImage', { alt }),
    viewImageNoAlt: t('viewImageNoAlt'),
    viewLarge: t('viewLarge'),
  }
  return cachedMarkdownRenderer.render(text, env).trim()
}

function isImageOnly(text: string): boolean {
  const parts = segments(text).filter(
    (segment) => !('text' in segment) || segment.text.trim(),
  )
  return (
    parts.length > 0 &&
    parts.every((segment) => 'image' in segment && isSafeImage(segment.image.src))
  )
}

function imageSources(items: ChatBubble[]): string[] {
  const sources = new Set<string>()
  for (const bubble of items) {
    for (const segment of chatSegments(bubble.text)) {
      if ('image' in segment && isSafeImage(segment.image.src)) {
        sources.add(segment.image.src)
      }
    }
  }
  return [...sources]
}

async function preloadImages(items: ChatBubble[]): Promise<boolean> {
  const sources = imageSources(items)
  if (!sources.length || typeof Image === 'undefined') {
    return true
  }
  const outcomes = await Promise.all(
    sources.map(
      (src) =>
        new Promise<boolean>((resolve) => {
          const probe = new Image()
          probe.addEventListener('load', () => resolve(true), { once: true })
          probe.addEventListener('error', () => resolve(false), { once: true })
          probe.src = resolveMediaUrl(src)
          if (probe.complete && probe.naturalWidth) {
            resolve(true)
          }
        }),
    ),
  )
  return outcomes.every(Boolean)
}

const previewOpen = ref(false)
const previewImage = ref<ChatImage | null>(null)
const previewOrigin = ref<HTMLElement | null>(null)

function openViewer(image: ChatImage, trigger: EventTarget | null): void {
  if (!isSafeImage(image.src)) {
    return
  }
  previewOrigin.value = trigger instanceof HTMLElement ? trigger : null
  previewImage.value = image
  previewOpen.value = true
}

function onImageClick(image: ChatImage, event: Event): void {
  openViewer(image, event.currentTarget)
}

function onBubbleClick(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof Element)) {
    return
  }
  const trigger = target.closest<HTMLButtonElement>('[data-chat-image]')
  if (
    !trigger ||
    !(event.currentTarget instanceof HTMLElement) ||
    !event.currentTarget.contains(trigger)
  ) {
    return
  }
  const src = trigger.dataset.src
  if (!src || !isSafeImage(src)) {
    return
  }
  event.preventDefault()
  const alt = trigger.dataset.alt ?? ''
  const natural = trigger.dataset.natural === '1'
  openViewer({ src, alt, ...(natural ? { natural: true } : {}) }, trigger)
}

function actionKey(groupId: number, index: number): string {
  return `${groupId}:${index}`
}

function removeGroup(groupId: number): void {
  const removed = new Set<number>([groupId])
  let changed = true
  while (changed) {
    changed = false
    for (const group of groups.value) {
      if (!removed.has(group.id) && removed.has(group.parent)) {
        removed.add(group.id)
        changed = true
      }
    }
  }
  groups.value = groups.value.filter((group) => !removed.has(group.id))
}

function dismissResponse(groupId: number): void {
  if (groupId !== 0) {
    removeGroup(groupId)
    return
  }
  let lastEndAligned = -1
  bubbles.value.forEach((bubble, index) => {
    if (bubble.role !== 'divider' && alignFor(bubble.role) === 'end') {
      lastEndAligned = index
    }
  })
  hiddenBaseFrom.value = lastEndAligned + 1
  groups.value = []
}

async function runAction(
  button: ChatButton,
  groupId: number,
  index: number,
): Promise<void> {
  const key = actionKey(groupId, index)
  if (busy.value || completed.value.has(key)) {
    return
  }
  if (button.dismiss) {
    dismissResponse(groupId)
    completed.value = new Set(completed.value).add(key)
    status.value = t('deleted')
    return
  }
  const token = ++actionRun
  const started = Date.now()
  if (props.oneShot) {
    const group = groupId === 0 ? null : groups.value.find((item) => item.id === groupId)
    const siblings = groupId === 0 ? props.buttons : (group?.buttons ?? [])
    const next = new Set(completed.value)
    siblings.forEach((_, sibling) => next.add(actionKey(groupId, sibling)))
    completed.value = next
  }
  busy.value = true
  pending.value = true
  pendingLabel.value = button.loading || t('loading')
  status.value = pendingLabel.value

  let next = chatButtonBubbles(button, props.participants)
  const loaded = await preloadImages(next)
  const hold = Math.max(0, 360 - (Date.now() - started))
  if (hold) {
    await new Promise((resolve) => setTimeout(resolve, hold))
  }
  if (token !== actionRun) {
    return
  }
  if (!loaded) {
    next = [...next, { role: 'assistant', text: t('imageError') }]
  }
  groups.value = [
    ...groups.value,
    {
      id: ++nextGroup,
      parent: groupId,
      bubbles: next,
      buttons: [...(button.buttons ?? [])],
    },
  ]
  completed.value = new Set(completed.value).add(key)
  pending.value = false
  busy.value = false
  status.value = t('resultsLoaded')
}

const hasContent = computed(() => bubbles.value.length > 0 || Boolean(cardView.value))

const shellInner = ref<HTMLElement | null>(null)
const shellHeight = ref(0)
const shellReady = ref(false)
let shellObserver: ResizeObserver | undefined

function measureShell(entries?: ResizeObserverEntry[]): void {
  shellHeight.value = Math.round(
    entries?.[0]?.borderBoxSize?.[0]?.blockSize ??
      entries?.[0]?.contentRect.height ??
      shellInner.value?.offsetHeight ??
      0,
  )
}

onMounted(() => {
  measureShell()
  requestAnimationFrame(() => {
    shellReady.value = true
  })
  if (!shellInner.value || typeof ResizeObserver === 'undefined') {
    return
  }
  shellObserver = new ResizeObserver(measureShell)
  shellObserver.observe(shellInner.value)
})

onBeforeUnmount(() => shellObserver?.disconnect())

function resetTranscript(): void {
  actionRun += 1
  groups.value = []
  hiddenBaseFrom.value = null
  completed.value = new Set()
  pending.value = false
  busy.value = false
  status.value = t('resetDone')
}

function terminalPrompt(role: string): string {
  return alignFor(role) === 'end' ? '>' : `${participantFor(role).id}$`
}
</script>

<template>
  <div
    class="chat-transcript-shell"
    :class="{
      'chat-transcript-shell--ready': shellReady,
      'chat-transcript-shell--empty': !hasContent,
    }"
    :style="shellReady ? { height: `${shellHeight}px` } : undefined"
    data-akari-block="flow"
    :data-type="resolvedType"
  >
    <div ref="shellInner" class="chat-transcript-shell__inner">
      <section
        v-if="hasContent"
        class="chat-transcript"
        :class="[
          `chat-transcript--type-${resolvedType}`,
          { 'chat-transcript--fixed-image-width': props.imageWidth > 0 },
        ]"
        :style="imageWidthStyle"
        data-akari-media="managed"
        :data-type="resolvedType"
        :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
        :aria-label="t('label')"
        :aria-busy="pending"
      >
        <div v-if="props.caption || props.buttons.length || resolvedType === 'terminal'" class="chat-transcript__header">
          <p v-if="props.caption || resolvedType === 'terminal'" class="chat-transcript__caption">
            <m3e-icon v-if="resolvedType === 'terminal'" name="terminal" aria-hidden="true"></m3e-icon>
            <span>{{ props.caption || (resolvedType === 'terminal' ? t('label') : '') }}</span>
          </p>
          <button
            v-if="props.buttons.length"
            type="button"
            class="chat-transcript__reset"
            :disabled="!canReset"
            :aria-label="t('reset')"
            :title="t('reset')"
            @click="resetTranscript"
          >
            <m3e-icon name="restart_alt"></m3e-icon>
          </button>
        </div>

        <p class="chat-transcript__status" role="status" aria-live="polite">{{ status }}</p>

        <template v-for="bubble in timeline" :key="bubble.key">
          <div
            v-if="bubble.role === 'divider'"
            class="chat-transcript__divider"
            :class="{ 'chat-transcript__divider--appended': bubble.appended }"
            role="separator"
            :aria-label="bubble.text || t('divider')"
          >
            <span class="chat-transcript__divider-rule"></span>
            <span v-if="bubble.text" class="chat-transcript__divider-label">{{ bubble.text }}</span>
            <span v-else class="chat-transcript__divider-wave" aria-hidden="true">〰〰〰</span>
            <span class="chat-transcript__divider-rule"></span>
          </div>
          <div
            v-if="bubble.role === 'divider' && bubble.hints?.length"
            class="chat-transcript__hints chat-transcript__hints--divider"
          >
            <DocHint
              v-for="(hint, hintIndex) in bubble.hints"
              :key="hintIndex"
              :label="hint.label"
              :title="hint.title"
              :text="hint.text"
              :kind="hint.kind"
            />
          </div>

          <div
            v-if="bubble.role !== 'divider'"
            class="chat-transcript__row"
            :class="[
              `chat-transcript__row--${bubble.role}`,
              `chat-transcript__row--align-${bubble.align}`,
              {
                'chat-transcript__row--appended': bubble.appended,
                'chat-transcript__row--has-hints': Boolean(bubble.hints?.length),
              },
            ]"
            :data-role="bubble.role"
          >
            <span
              v-if="isImLike && bubble.align === 'start'"
              class="chat-transcript__avatar"
              :class="`chat-transcript__avatar--${bubble.role}`"
              aria-hidden="true"
            >
              <slot
                name="avatar"
                :role="bubble.role"
                :participant="participantFor(bubble.role)"
                :avatar="avatarFor(bubble.role)"
              >
                <img v-if="avatarFor(bubble.role)" :src="avatarFor(bubble.role)" alt="" loading="lazy" />
                <component :is="componentIcon(bubble.role)" v-else-if="componentIcon(bubble.role)" />
                <m3e-icon v-else :name="stringIconName(bubble.role) ?? 'person'"></m3e-icon>
              </slot>
            </span>

            <div
              v-if="bubble.align === 'end' && bubble.hints?.length"
              class="chat-transcript__hints chat-transcript__hints--end"
            >
              <DocHint
                v-for="(hint, hintIndex) in bubble.hints"
                :key="hintIndex"
                :label="hint.label"
                :title="hint.title"
                :text="hint.text"
                :kind="hint.kind"
                :position="isImLike ? 'above-after' : 'above'"
                :expand-direction="isImLike ? 'start' : 'auto'"
              />
            </div>

            <div class="chat-transcript__message-col">
              <span
                v-if="resolvedType === 'minimal' || (isImLike && showImLabels)"
                class="chat-transcript__speaker"
              >
                {{ labelFor(bubble.role) }}
              </span>
              <span
                v-else-if="resolvedType === 'terminal'"
                class="chat-transcript__prompt"
                aria-hidden="true"
              >
                <m3e-icon v-if="bubble.align === 'end'" name="chevron_right"></m3e-icon>
                <span v-else>{{ terminalPrompt(bubble.role) }}</span>
              </span>

              <div
                class="chat-transcript__bubble"
                :class="{ 'chat-transcript__bubble--image': isImageOnly(bubble.text) }"
                :data-akari-energy-surface="
                  resolvedType === 'luminous' && !isImageOnly(bubble.text) ? '' : undefined
                "
                :data-akari-lit="
                  resolvedType === 'luminous' && !isImageOnly(bubble.text) ? 'custom' : undefined
                "
                @click="onBubbleClick"
              >
                <div
                  v-if="bubble.markdown"
                  class="chat-transcript__markdown"
                  v-html="renderMarkdownHtml(bubble.text)"
                ></div>
                <template v-else>
                  <template v-for="(segment, segmentIndex) in segments(bubble.text)" :key="segmentIndex">
                    <code v-if="'code' in segment">{{ segment.code }}</code>
                    <button
                      v-else-if="'image' in segment && isSafeImage(segment.image.src)"
                      type="button"
                      class="chat-transcript__image"
                      :class="{ 'chat-transcript__image--natural': segment.image.natural }"
                      data-akari-media="managed"
                      :aria-label="
                        segment.image.alt
                          ? t('viewImage', { alt: segment.image.alt })
                          : t('viewImageNoAlt')
                      "
                      :title="t('viewLarge')"
                      @click="onImageClick(segment.image, $event)"
                    >
                      <img
                        :src="resolveMediaUrl(segment.image.src)"
                        :alt="segment.image.alt"
                        loading="lazy"
                        draggable="false"
                      />
                      <span class="chat-transcript__image-hint" aria-hidden="true">
                        <m3e-icon name="zoom_in"></m3e-icon>
                      </span>
                    </button>
                    <template v-else-if="'image' in segment">{{ segment.image.alt }}</template>
                    <template v-else>{{ segment.text }}</template>
                  </template>
                </template>
              </div>
            </div>

            <div
              v-if="bubble.align === 'start' && bubble.hints?.length"
              class="chat-transcript__hints chat-transcript__hints--start"
            >
              <DocHint
                v-for="(hint, hintIndex) in bubble.hints"
                :key="hintIndex"
                :label="hint.label"
                :title="hint.title"
                :text="hint.text"
                :kind="hint.kind"
                :position="isImLike ? 'above-before' : 'above'"
                :expand-direction="isImLike ? 'end' : 'auto'"
              />
            </div>

            <span
              v-if="isImLike && bubble.align === 'end'"
              class="chat-transcript__avatar"
              :class="`chat-transcript__avatar--${bubble.role}`"
              aria-hidden="true"
            >
              <slot
                name="avatar"
                :role="bubble.role"
                :participant="participantFor(bubble.role)"
                :avatar="avatarFor(bubble.role)"
              >
                <img v-if="avatarFor(bubble.role)" :src="avatarFor(bubble.role)" alt="" loading="lazy" />
                <component :is="componentIcon(bubble.role)" v-else-if="componentIcon(bubble.role)" />
                <m3e-icon v-else :name="stringIconName(bubble.role) ?? 'person'"></m3e-icon>
              </slot>
            </span>
          </div>

          <div
            v-if="bubble.actions.length"
            class="chat-transcript__buttons"
            role="group"
            :aria-label="t('actions')"
          >
            <button
              v-for="(button, buttonIndex) in bubble.actions"
              :key="buttonIndex"
              type="button"
              class="chat-transcript__button"
              :class="{ 'chat-transcript__button--dismiss': button.dismiss }"
              :disabled="busy || completed.has(actionKey(bubble.groupId, buttonIndex))"
              :aria-label="
                button.dismiss
                  ? t('dismiss')
                  : button.label || t('button')
              "
              @click="runAction(button, bubble.groupId, buttonIndex)"
            >
              {{ button.label || t('button') }}
            </button>
          </div>
        </template>

        <div
          v-if="cardView"
          class="chat-transcript__row chat-transcript__row--assistant chat-transcript__row--align-start chat-transcript__row--card"
          data-role="assistant"
        >
          <span
            v-if="isImLike"
            class="chat-transcript__avatar chat-transcript__avatar--assistant"
            aria-hidden="true"
          >
            <slot
              name="avatar"
              role="assistant"
              :participant="participantFor('assistant')"
              :avatar="avatarFor('assistant')"
            >
              <img v-if="avatarFor('assistant')" :src="avatarFor('assistant')" alt="" loading="lazy" />
              <component :is="componentIcon('assistant')" v-else-if="componentIcon('assistant')" />
              <m3e-icon v-else :name="stringIconName('assistant') ?? 'smart_toy'"></m3e-icon>
            </slot>
          </span>
          <LinkCard
            v-bind="cardView"
            :type="cardView.type ?? 'compact'"
            :surface="resolvedType === 'luminous' ? 'luminous' : undefined"
          />
        </div>

        <div
          v-if="pending"
          class="chat-transcript__row chat-transcript__row--assistant chat-transcript__row--align-start chat-transcript__loading"
          aria-hidden="true"
        >
          <span
            v-if="isImLike"
            class="chat-transcript__avatar chat-transcript__avatar--assistant"
          >
            <slot
              name="avatar"
              role="assistant"
              :participant="participantFor('assistant')"
              :avatar="avatarFor('assistant')"
            >
              <img v-if="avatarFor('assistant')" :src="avatarFor('assistant')" alt="" loading="lazy" />
              <component :is="componentIcon('assistant')" v-else-if="componentIcon('assistant')" />
              <m3e-icon v-else :name="stringIconName('assistant') ?? 'smart_toy'"></m3e-icon>
            </slot>
          </span>
          <div
            class="chat-transcript__bubble chat-transcript__bubble--loading"
            :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
            :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
          >
            <span>{{ pendingLabel }}</span>
            <span class="chat-transcript__loading-dots">
              <span></span><span></span><span></span>
            </span>
          </div>
        </div>

        <ImagePreview
          v-model:open="previewOpen"
          :src="previewImage ? resolveMediaUrl(previewImage.src) : ''"
          :alt="previewImage?.alt ?? ''"
          :origin="previewOrigin"
        />
      </section>
    </div>
  </div>
</template>

<style scoped>
.chat-transcript-shell {
  overflow: hidden;
  margin: 16px 0 24px;
}

.chat-transcript-shell--empty {
  margin: 0;
}

.chat-transcript-shell--ready {
  transition: height var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.chat-transcript-shell__inner {
  display: flow-root;
  contain: layout style;
}

.chat-transcript {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.chat-transcript__header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.chat-transcript__caption {
  display: inline-flex;
  flex: 1;
  gap: 6px;
  align-items: center;
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 20px;
}

.chat-transcript__caption m3e-icon {
  --m3e-icon-size: 15px;
}

.chat-transcript__reset {
  flex: none;
  margin-inline-start: auto;
  display: grid;
  place-items: center;
  inline-size: 32px;
  block-size: 32px;
  padding: 0;
  border: 1px solid color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 34%, var(--md-sys-color-outline-variant, #cac4d0));
  border-radius: 50%;
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-primary, #6750a4);
  cursor: pointer;
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.chat-transcript__reset:hover:not(:disabled) {
  border-color: var(--md-sys-color-primary, #6750a4);
  background-color: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 12%, var(--md-sys-color-surface-container-high, #ece6f0));
}

.chat-transcript__reset:hover:not(:disabled) m3e-icon {
  transform: rotate(-30deg);
}

.chat-transcript__reset:active:not(:disabled) {
  transform: scale(0.92);
}

.chat-transcript__reset:disabled {
  cursor: default;
  opacity: 0.6;
}

.chat-transcript__reset:focus-visible {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
}

.chat-transcript__reset m3e-icon {
  --m3e-icon-size: 18px;
  transition: transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.chat-transcript__status {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  border: 0;
  clip-path: inset(50%);
  white-space: nowrap;
}

.chat-transcript__divider {
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 2px 24px;
  color: var(--md-sys-color-outline, #79747e);
  user-select: none;
}

.chat-transcript__divider-rule {
  flex: 1;
  block-size: 1px;
  background: currentColor;
  opacity: 0.35;
}

.chat-transcript__divider-wave {
  font-size: 12px;
  letter-spacing: 0.12em;
}

.chat-transcript__divider-label {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
}

.chat-transcript__hints {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.chat-transcript__hints--divider {
  justify-content: center;
}

.chat-transcript--type-im .chat-transcript__hints--start,
.chat-transcript--type-im .chat-transcript__hints--end,
.chat-transcript--type-luminous .chat-transcript__hints--start,
.chat-transcript--type-luminous .chat-transcript__hints--end {
  margin-block-end: 10px;
}

.chat-transcript__row {
  display: flex;
  gap: 10px;
  align-items: flex-end;
}

.chat-transcript__row--align-start {
  justify-content: flex-start;
}

.chat-transcript__row--align-end {
  justify-content: flex-end;
}

.chat-transcript__message-col {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-inline-size: 0;
  max-inline-size: min(560px, calc(100% - 44px));
}

.chat-transcript__row--align-end .chat-transcript__message-col {
  align-items: flex-end;
}

.chat-transcript__speaker {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  letter-spacing: 0.02em;
}

.chat-transcript__avatar {
  display: grid;
  flex: none;
  place-items: center;
  inline-size: 34px;
  block-size: 34px;
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: 50%;
  background: var(--md-sys-color-surface-container-highest, #e6e0e9);
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.chat-transcript__avatar--user {
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.chat-transcript__avatar img,
.chat-transcript__avatar :deep(img) {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  max-inline-size: 100%;
  max-block-size: 100%;
  margin: 0;
  border-radius: 0;
  object-fit: cover;
}

.chat-transcript__avatar m3e-icon {
  --m3e-icon-size: 19px;
}

.chat-transcript__bubble {
  padding: 9px 14px;
  border-radius: 18px;
  font-size: 14px;
  line-height: 22px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

/* Variant: im */
.chat-transcript--type-im
  .chat-transcript__row--align-start
  .chat-transcript__bubble:not(.chat-transcript__bubble--image) {
  border-end-start-radius: 6px;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.chat-transcript--type-im
  .chat-transcript__row--align-end
  .chat-transcript__bubble:not(.chat-transcript__bubble--image) {
  border-end-end-radius: 6px;
  background: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 55%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
  color: var(--md-sys-color-on-surface, #1d1b20);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-im
  .chat-transcript__row--align-end
  .chat-transcript__bubble:not(.chat-transcript__bubble--image) {
  background: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 48%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

/* Variant: luminous (unified energy surface + cursor glow + 1.5px optical bevel) */
.chat-transcript--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
}

.chat-transcript--type-luminous .chat-transcript__avatar {
  border: none;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-base) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__avatar {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 40%, transparent),
    0 4px 12px -6px color-mix(in oklab, #000000 44%, transparent);
}

.chat-transcript--type-luminous
  .chat-transcript__row--align-start
  .chat-transcript__bubble:not(.chat-transcript__bubble--image),
.chat-transcript--type-luminous .chat-transcript__bubble--loading {
  --akari-energy-radius: 18px;
  border-end-start-radius: 6px;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.chat-transcript--type-luminous
  .chat-transcript__row--align-end
  .chat-transcript__bubble:not(.chat-transcript__bubble--image) {
  --akari-energy-radius: 18px;
  --akari-energy-surface-bg: color-mix(
    in oklab,
    var(--akari-energy-base) 10%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  --akari-energy-surface-bg-dark: color-mix(
    in oklab,
    var(--akari-energy-base) 16%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  border-end-end-radius: 6px;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__row--align-end
  .chat-transcript__bubble:not(.chat-transcript__bubble--image) {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.chat-transcript__bubble.chat-transcript__bubble--image,
.chat-transcript--type-im .chat-transcript__row--align-start .chat-transcript__bubble.chat-transcript__bubble--image,
.chat-transcript--type-im .chat-transcript__row--align-end .chat-transcript__bubble.chat-transcript__bubble--image,
.chat-transcript--type-luminous .chat-transcript__row--align-start .chat-transcript__bubble.chat-transcript__bubble--image,
.chat-transcript--type-luminous .chat-transcript__row--align-end .chat-transcript__bubble.chat-transcript__bubble--image {
  max-inline-size: min(320px, 100%);
  padding: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.chat-transcript--type-luminous .chat-transcript__button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 6%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-base) 10%, transparent);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    border-color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1));
}

.chat-transcript--type-luminous .chat-transcript__button::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(
    135deg var(--akari-in-oklab),
    color-mix(in oklab, var(--akari-energy-base) 12%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 18%, transparent)
  );
  opacity: 0;
  transition: opacity 220ms cubic-bezier(0.34, 0.8, 0.34, 1);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__button {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 10%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 44%, transparent),
    0 4px 14px -6px color-mix(in oklab, #000000 42%, transparent);
}

.chat-transcript--type-luminous .chat-transcript__button:hover:not(:disabled),
.chat-transcript--type-luminous .chat-transcript__button:focus-visible {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift) 16%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  transform: translate3d(0, -1.5px, 0);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 80%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent),
    0 6px 18px -5px color-mix(in oklab, var(--akari-energy-shift) 18%, transparent);
}

.chat-transcript--type-luminous .chat-transcript__button:hover:not(:disabled)::before,
.chat-transcript--type-luminous .chat-transcript__button:focus-visible::before {
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__button:hover:not(:disabled),
:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__button:focus-visible {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift) 20%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 24%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 50%, transparent),
    0 6px 18px -5px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
}

.chat-transcript--type-luminous .chat-transcript__button:active:not(:disabled) {
  transform: translate3d(0, 0, 0) scale(0.96);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 64%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--akari-energy-base) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__button:active:not(:disabled) {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 14%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 54%, transparent),
    0 2px 8px -4px color-mix(in oklab, #000000 46%, transparent);
}

.chat-transcript--type-luminous .chat-transcript__reset {
  border-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 66%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-base) 12%, transparent);
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__reset {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    0 4px 12px -6px color-mix(in oklab, #000000 42%, transparent);
}

.chat-transcript--type-luminous .chat-transcript__reset:hover:not(:disabled),
.chat-transcript--type-luminous .chat-transcript__reset:focus-visible {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    0 6px 14px -5px color-mix(in oklab, var(--akari-energy-shift) 18%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__reset:hover:not(:disabled),
:is([scheme='dark'], [data-theme='dark'], .dark)
  .chat-transcript--type-luminous
  .chat-transcript__reset:focus-visible {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 24%, transparent),
    0 6px 16px -5px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
}

/* Variant: minimal */
.chat-transcript--type-minimal {
  gap: 0;
  border-block-start: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

.chat-transcript--type-minimal .chat-transcript__header {
  padding-block: 10px 8px;
}

.chat-transcript--type-minimal .chat-transcript__row,
.chat-transcript--type-minimal .chat-transcript__row--align-end {
  justify-content: flex-start;
  align-items: flex-start;
  padding-block: 12px;
  border-block-end: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

.chat-transcript--type-minimal .chat-transcript__message-col,
.chat-transcript--type-minimal .chat-transcript__row--align-end .chat-transcript__message-col {
  flex: 1;
  align-items: flex-start;
  max-inline-size: 100%;
  gap: 4px;
}

.chat-transcript--type-minimal .chat-transcript__speaker {
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--md-sys-color-primary, #6750a4);
}

.chat-transcript--type-minimal .chat-transcript__row--align-start .chat-transcript__speaker {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.chat-transcript--type-minimal .chat-transcript__bubble {
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.chat-transcript--type-minimal .chat-transcript__buttons {
  margin-inline-start: 0;
  padding-block: 10px 4px;
}

.chat-transcript--type-minimal .chat-transcript__divider {
  margin: 8px 0;
}

/* Variant: terminal */
.chat-transcript--type-terminal {
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--akari-ui-terminal-radius, var(--md-sys-shape-corner-medium, 12px));
  background: var(--md-sys-color-surface-container-highest, #1d1b20);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .chat-transcript--type-terminal {
  background: var(--md-sys-color-surface-container-lowest, #0f0d13);
}

.chat-transcript--type-terminal .chat-transcript__header {
  padding-block-end: 8px;
  border-block-end: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

.chat-transcript--type-terminal .chat-transcript__row,
.chat-transcript--type-terminal .chat-transcript__row--align-end {
  justify-content: flex-start;
  align-items: flex-start;
}

.chat-transcript--type-terminal .chat-transcript__message-col,
.chat-transcript--type-terminal .chat-transcript__row--align-end .chat-transcript__message-col {
  flex: 1;
  flex-direction: row;
  gap: 8px;
  align-items: flex-start;
  max-inline-size: 100%;
}

.chat-transcript__prompt {
  display: inline-flex;
  flex: none;
  align-items: center;
  color: var(--md-sys-color-primary, #6750a4);
  font-size: 13px;
  font-weight: 600;
  line-height: 22px;
  user-select: none;
}

.chat-transcript__prompt m3e-icon {
  --m3e-icon-size: 16px;
}

.chat-transcript--type-terminal .chat-transcript__bubble {
  padding: 0;
  border-radius: 0;
  background: transparent;
  font-size: 13px;
  line-height: 22px;
}

.chat-transcript--type-terminal .chat-transcript__buttons {
  margin-inline-start: 0;
  padding-block-start: 6px;
}

.chat-transcript--type-terminal .chat-transcript__divider {
  margin: 6px 0;
}

/* Buttons & loading */
.chat-transcript__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-block: 0 2px;
  margin-inline-start: 44px;
}

.chat-transcript__button {
  padding: 6px 14px;
  border: 1px solid var(--md-sys-color-outline, #79747e);
  border-radius: 999px;
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-primary, #6750a4);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.chat-transcript__button--dismiss {
  padding-inline: 10px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.chat-transcript__button:hover:not(:disabled),
.chat-transcript__button:focus-visible {
  border-color: var(--md-sys-color-primary, #6750a4);
  background-color: var(--md-sys-color-primary-container, #eaddff);
  color: var(--md-sys-color-on-primary-container, #21005d);
}

.chat-transcript__button:active:not(:disabled) {
  transform: scale(0.96);
}

.chat-transcript__button:disabled {
  cursor: default;
  opacity: 0.45;
}

.chat-transcript__button:focus-visible {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
}

.chat-transcript__row--appended,
.chat-transcript__divider--appended {
  animation: chat-transcript-append var(--md-sys-motion-duration-medium-3, 350ms)
    var(--md-sys-motion-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1)) both;
}

@keyframes chat-transcript-append {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.chat-transcript__bubble--loading {
  display: flex;
  gap: 10px;
  align-items: center;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.chat-transcript__loading-dots {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.chat-transcript__loading-dots span {
  inline-size: 5px;
  block-size: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: chat-transcript-dot 1.1s ease infinite;
}

.chat-transcript__loading-dots span:nth-child(2) {
  animation-delay: 0.14s;
}

.chat-transcript__loading-dots span:nth-child(3) {
  animation-delay: 0.28s;
}

@keyframes chat-transcript-dot {
  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

/* Inline code & markdown */
.chat-transcript__bubble :deep(code) {
  padding: 1px 5px;
  border-radius: 6px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  color: inherit;
  font-size: 13px;
}

.chat-transcript__markdown {
  white-space: normal;
}

.chat-transcript__markdown :deep(> :first-child) {
  margin-block-start: 0;
}

.chat-transcript__markdown :deep(> :last-child) {
  margin-block-end: 0;
}

.chat-transcript__markdown :deep(p) {
  margin: 0 0 6px;
}

.chat-transcript__markdown :deep(p:last-child) {
  margin-block-end: 0;
}

.chat-transcript__markdown :deep(a) {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.chat-transcript__markdown :deep(ul),
.chat-transcript__markdown :deep(ol) {
  margin: 4px 0 6px;
  padding-inline-start: 20px;
}

.chat-transcript__markdown :deep(blockquote) {
  margin: 6px 0;
  padding: 8px 12px;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background: color-mix(in srgb, currentColor 7%, transparent);
  color: color-mix(in srgb, currentColor 84%, transparent);
}

.chat-transcript__markdown :deep(pre) {
  max-inline-size: 100%;
  margin: 6px 0;
  padding: 8px 10px;
  overflow-x: auto;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 8%, transparent);
  font-size: 12px;
  line-height: 18px;
}

.chat-transcript__markdown :deep(pre code) {
  padding: 0;
  border-radius: 0;
  background: none;
  font-size: inherit;
}

.chat-transcript__markdown :deep(table) {
  display: block;
  max-inline-size: 100%;
  margin: 6px 0;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 13px;
}

.chat-transcript__markdown :deep(th),
.chat-transcript__markdown :deep(td) {
  padding: 4px 7px;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  text-align: start;
}

/* Images */
.chat-transcript__image,
.chat-transcript__markdown :deep(.chat-transcript__image) {
  position: relative;
  display: block;
  inline-size: 320px;
  max-inline-size: 100%;
  margin: 8px 0 4px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: zoom-in;
}

.chat-transcript__bubble--image .chat-transcript__image,
.chat-transcript__bubble--image .chat-transcript__markdown :deep(.chat-transcript__image) {
  inline-size: fit-content;
  max-inline-size: 100%;
  margin: 0;
}

.chat-transcript__bubble--image .chat-transcript__image + .chat-transcript__image {
  margin-block-start: 8px;
}

.chat-transcript__image:focus-visible,
.chat-transcript__markdown :deep(.chat-transcript__image:focus-visible) {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
}

.chat-transcript__image img,
.chat-transcript__markdown :deep(.chat-transcript__image img) {
  display: block;
  inline-size: auto;
  max-inline-size: 100%;
  block-size: auto;
  max-block-size: 200px;
  margin: 0 auto;
  border-radius: 12px;
  object-fit: cover;
}

.chat-transcript__image--natural,
.chat-transcript__markdown :deep(.chat-transcript__image--natural) {
  inline-size: fit-content;
  max-inline-size: min(320px, 100%);
  margin-inline: 0;
}

.chat-transcript__image--natural img,
.chat-transcript__markdown :deep(.chat-transcript__image--natural img) {
  max-block-size: min(600px, 70vh);
  margin: 0;
}

.chat-transcript--fixed-image-width .chat-transcript__image,
.chat-transcript--fixed-image-width .chat-transcript__markdown :deep(.chat-transcript__image) {
  inline-size: var(--chat-transcript-image-width);
  max-inline-size: 100%;
}

.chat-transcript--fixed-image-width .chat-transcript__image img,
.chat-transcript--fixed-image-width .chat-transcript__markdown :deep(.chat-transcript__image img) {
  inline-size: 100%;
  max-block-size: none;
}

.chat-transcript__image-hint,
.chat-transcript__markdown :deep(.chat-transcript__image-hint) {
  position: absolute;
  inset-inline-end: 8px;
  inset-block-end: 8px;
  display: grid;
  place-items: center;
  inline-size: 28px;
  block-size: 28px;
  border-radius: 50%;
  background: color-mix(in srgb, #000 52%, transparent);
  color: #fff;
  opacity: 0.72;
  transform: scale(0.92);
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
  pointer-events: none;
}

.chat-transcript__image-hint m3e-icon,
.chat-transcript__markdown :deep(.chat-transcript__image-hint m3e-icon) {
  --m3e-icon-size: 16px;
}

.chat-transcript__image:hover .chat-transcript__image-hint,
.chat-transcript__image:focus-visible .chat-transcript__image-hint,
.chat-transcript__markdown :deep(.chat-transcript__image:hover .chat-transcript__image-hint),
.chat-transcript__markdown :deep(.chat-transcript__image:focus-visible .chat-transcript__image-hint) {
  opacity: 1;
  transform: scale(1);
}

.chat-transcript__row--card {
  align-items: flex-start;
}

.chat-transcript__row--card :deep(.link-card) {
  flex: 0 1 360px;
  min-inline-size: 0;
  margin: 0;
}

@media (max-width: 640px) {
  .chat-transcript__avatar {
    inline-size: 30px;
    block-size: 30px;
  }

  .chat-transcript__message-col {
    max-inline-size: calc(100% - 40px);
  }

  .chat-transcript__buttons {
    margin-inline-start: 40px;
  }

  .chat-transcript__divider {
    margin-inline: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chat-transcript-shell--ready,
  .chat-transcript__reset,
  .chat-transcript__reset m3e-icon,
  .chat-transcript__button,
  .chat-transcript--type-luminous .chat-transcript__button::before,
  .chat-transcript__image-hint,
  .chat-transcript__markdown :deep(.chat-transcript__image-hint) {
    transition: none;
  }

  .chat-transcript__row--appended,
  .chat-transcript__divider--appended,
  .chat-transcript__loading-dots span {
    animation: none;
  }

  .chat-transcript__reset:hover:not(:disabled) m3e-icon,
  .chat-transcript__reset:active:not(:disabled),
  .chat-transcript--type-luminous .chat-transcript__button:hover:not(:disabled),
  .chat-transcript--type-luminous .chat-transcript__button:focus-visible,
  .chat-transcript__button:active:not(:disabled),
  .chat-transcript__image-hint,
  .chat-transcript__markdown :deep(.chat-transcript__image-hint) {
    transform: none;
  }
}
</style>
