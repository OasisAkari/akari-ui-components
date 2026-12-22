/**
 * Multi-participant conversation transcript parser and segmenter.
 *
 * Lines beginning with `<alias>:` or `<alias>：` start a new bubble for the
 * matching participant; unprefixed lines continue the previous bubble.
 */

import type { Component } from 'vue'
import { parseInlineCode } from '../core'
import type { LinkCardImageFit, LinkCardType } from './LinkCard.vue'

export type ChatRole = string

export type ChatHintKind = 'detail' | 'tip' | 'rule' | 'limit'

export interface ChatParticipant {
  id: string
  label?: string
  aliases?: string[]
  align?: 'start' | 'end'
  avatar?: string
  icon?: string | Component
}

export type ChatParticipantMap = Record<string, Partial<ChatParticipant>>

export interface ChatHintSpec {
  label?: string
  title?: string
  text: string
  kind?: ChatHintKind
}

export type ChatHintInput = string | ChatHintSpec

export interface ChatBubble {
  role: ChatRole
  text: string
  /** Render bubble content as sanitized Markdown when `true`. */
  markdown?: boolean
  /** Normalized hint badges attached to the bubble or divider. */
  hints?: ChatHintSpec[]
}

export interface ChatImage {
  src: string
  alt: string
  /** Keep natural aspect ratio and larger height limit instead of thumbnail cap. */
  natural?: boolean
}

export interface ChatCard {
  title: string
  description?: string
  url?: string
  image?: string
  imageFit?: LinkCardImageFit
  domain?: string
  date?: string
  tags?: readonly string[]
  readingTime?: string | number
  type?: LinkCardType
}

export type ChatSegment =
  | { text: string }
  | { code: string }
  | { image: ChatImage }

export interface ChatMessage {
  role: string
  text: string
  markdown?: boolean
  hint?: ChatHintInput
  hints?: readonly ChatHintInput[]
}

export interface ChatButton {
  label: string
  reply?: string | readonly string[]
  messages?: readonly ChatMessage[]
  loading?: string
  buttons?: readonly ChatButton[]
  dismiss?: boolean
}

export const DEFAULT_CHAT_PARTICIPANTS: Record<string, ChatParticipant> = {
  user: {
    id: 'user',
    label: 'User',
    aliases: ['user', '用户'],
    align: 'end',
    icon: 'person',
  },
  assistant: {
    id: 'assistant',
    label: 'Assistant',
    aliases: ['assistant', 'bot', '机器人'],
    align: 'start',
    icon: 'smart_toy',
  },
}

const DIVIDER_WAVE = /^[〰~～\s\uFE0F]+$/u
const DIVIDER_WAVE_LABEL = /^(?:[〰~～]\uFE0F?){3,}\s*(.+?)\s*(?:[〰~～]\uFE0F?){3,}$/u
const DIVIDER_DASH_LABEL = /^-{3,}\s*(.+?)\s*-{3,}$/
const VALID_HINT_KINDS = new Set<ChatHintKind>(['detail', 'tip', 'rule', 'limit'])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function resolveChatParticipants(
  custom?: ChatParticipantMap,
): Record<string, ChatParticipant> {
  const resolved: Record<string, ChatParticipant> = {}

  for (const [key, entry] of Object.entries(DEFAULT_CHAT_PARTICIPANTS)) {
    resolved[key] = {
      ...entry,
      aliases: entry.aliases ? [...entry.aliases] : [entry.id],
    }
  }

  if (custom) {
    for (const [rawId, entry] of Object.entries(custom)) {
      const id = (entry.id ?? rawId).trim()
      if (!id) {
        continue
      }
      const existing = resolved[id]
      const mergedAliases = new Set<string>([
        id,
        ...(existing?.aliases ?? []),
        ...(entry.aliases ?? []),
      ])
      resolved[id] = {
        id,
        label: entry.label ?? existing?.label ?? id,
        aliases: [...mergedAliases],
        align: entry.align ?? existing?.align ?? 'start',
        ...(entry.avatar !== undefined
          ? { avatar: entry.avatar }
          : existing?.avatar !== undefined
            ? { avatar: existing.avatar }
            : {}),
        ...(entry.icon !== undefined
          ? { icon: entry.icon }
          : existing?.icon !== undefined
            ? { icon: existing.icon }
            : {}),
      }
    }
  }

  return resolved
}

export function getChatParticipant(
  role: string,
  participants: Record<string, ChatParticipant>,
): ChatParticipant {
  const direct = participants[role]
  if (direct) {
    return direct
  }
  const normalized = role.trim().toLowerCase()
  for (const participant of Object.values(participants)) {
    if (participant.id.toLowerCase() === normalized) {
      return participant
    }
    if (participant.aliases?.some((alias) => alias.trim().toLowerCase() === normalized)) {
      return participant
    }
  }
  return {
    id: role || 'assistant',
    label: role || 'Assistant',
    align: 'start',
    icon: 'person',
  }
}

function buildPrefixMatchers(
  participants: Record<string, ChatParticipant>,
): Array<{ id: string; regex: RegExp }> {
  const pairs: Array<{ id: string; alias: string }> = []
  const seen = new Set<string>()

  for (const participant of Object.values(participants)) {
    const candidates = [participant.id, ...(participant.aliases ?? [])]
    for (const candidate of candidates) {
      const alias = candidate.trim()
      if (!alias) {
        continue
      }
      const key = `${participant.id}\0${alias.toLowerCase()}`
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      pairs.push({ id: participant.id, alias })
    }
  }

  // Match longer aliases first so e.g. "assistant-pro:" beats "assistant:".
  pairs.sort((a, b) => b.alias.length - a.alias.length)

  return pairs.map(({ id, alias }) => ({
    id,
    regex: new RegExp(`^${escapeRegExp(alias)}\\s*[：:]\\s*`, 'i'),
  }))
}

function parseDivider(line: string): string | null {
  const text = line.trim()
  if (DIVIDER_WAVE.test(text) && text.replace(/[\s\uFE0F]/gu, '').length >= 3) {
    return ''
  }
  const labeled = DIVIDER_WAVE_LABEL.exec(text) ?? DIVIDER_DASH_LABEL.exec(text)
  if (labeled) {
    const label = labeled[1]?.trim() ?? ''
    if (label && !/^[-\s]+$/.test(label)) {
      return label
    }
  }
  return null
}

function roleOf(
  line: string,
  matchers: Array<{ id: string; regex: RegExp }>,
): { role: string; text: string } | null {
  for (const matcher of matchers) {
    const match = matcher.regex.exec(line)
    if (match) {
      return { role: matcher.id, text: line.slice(match[0].length) }
    }
  }
  return null
}

function normalizeMessageRole(
  role: string,
  participants: Record<string, ChatParticipant>,
): string {
  const trimmed = role.trim()
  if (!trimmed) {
    return 'assistant'
  }
  if (trimmed === 'divider') {
    return 'divider'
  }
  const lower = trimmed.toLowerCase()
  for (const participant of Object.values(participants)) {
    if (participant.id.toLowerCase() === lower) {
      return participant.id
    }
    if (participant.aliases?.some((alias) => alias.trim().toLowerCase() === lower)) {
      return participant.id
    }
  }
  return trimmed
}

function normalizeHintItem(entry: ChatHintInput | null | undefined): ChatHintSpec | null {
  if (typeof entry === 'string') {
    const text = entry.trim()
    return text ? { text } : null
  }
  if (!entry || typeof entry !== 'object') {
    return null
  }
  const text = typeof entry.text === 'string' ? entry.text.trim() : ''
  if (!text) {
    return null
  }
  const label = typeof entry.label === 'string' ? entry.label.trim() : ''
  const title = typeof entry.title === 'string' ? entry.title.trim() : ''
  const kind =
    typeof entry.kind === 'string' && VALID_HINT_KINDS.has(entry.kind as ChatHintKind)
      ? (entry.kind as ChatHintKind)
      : undefined
  return {
    ...(label ? { label } : {}),
    ...(title ? { title } : {}),
    text,
    ...(kind ? { kind } : {}),
  }
}

function normalizeChatHints(
  hint?: ChatHintInput,
  hints?: readonly ChatHintInput[],
): ChatHintSpec[] {
  const result: ChatHintSpec[] = []
  if (hint !== undefined) {
    const normalized = normalizeHintItem(hint)
    if (normalized) {
      result.push(normalized)
    }
  }
  if (Array.isArray(hints)) {
    for (const item of hints) {
      const normalized = normalizeHintItem(item)
      if (normalized) {
        result.push(normalized)
      }
    }
  }
  return result
}

/**
 * Fold shorthand transcript lines or explicit message objects into bubbles.
 * Explicit `messages` take precedence over `log`.
 */
export function chatBubbles(
  log: readonly string[] = [],
  messages: readonly ChatMessage[] = [],
  customParticipants?: ChatParticipantMap,
): ChatBubble[] {
  const participants = resolveChatParticipants(customParticipants)

  if (messages.length) {
    return splitTrailingImages(
      messages
        .filter((message) => message.role === 'divider' || message.text.trim())
        .map((message) => {
          const hints = normalizeChatHints(message.hint, message.hints)
          const role = normalizeMessageRole(message.role, participants)
          return {
            role,
            text: role === 'divider' ? (message.text ?? '').trim() : message.text,
            ...(message.markdown === true ? { markdown: true } : {}),
            ...(hints.length ? { hints } : {}),
          }
        }),
    )
  }

  const matchers = buildPrefixMatchers(participants)
  const bubbles: ChatBubble[] = []
  for (const raw of log) {
    const line = raw.trimEnd()
    if (!line.trim()) {
      continue
    }
    const divider = parseDivider(line)
    if (divider !== null) {
      bubbles.push({ role: 'divider', text: divider })
      continue
    }
    const parsed = roleOf(line, matchers)
    if (parsed) {
      bubbles.push(parsed)
    } else if (bubbles.length && bubbles[bubbles.length - 1]!.role !== 'divider') {
      bubbles[bubbles.length - 1]!.text += `\n${line}`
    } else {
      bubbles.push({ role: 'assistant', text: line.trimStart() })
    }
  }
  return splitTrailingImages(bubbles)
}

/** Fold a button's reply (`reply` or `messages`) into transcript bubbles. */
export function chatButtonBubbles(
  button: ChatButton,
  customParticipants?: ChatParticipantMap,
): ChatBubble[] {
  const reply = typeof button.reply === 'string' ? [button.reply] : (button.reply ?? [])
  return chatBubbles(reply, button.messages ?? [], customParticipants)
}

/**
 * Split a message into plain text, inline code spans, and Markdown image tokens.
 * Delegates backtick code-span parsing to `parseInlineCode` from `../core`.
 */
export function chatSegments(text: string): ChatSegment[] {
  const segments: ChatSegment[] = []
  for (const part of parseInlineCode(text)) {
    if ('code' in part) {
      segments.push({ code: part.code })
      continue
    }
    const raw = part.text
    let index = 0
    while (index < raw.length) {
      const imageStart = raw.indexOf('![', index)
      if (imageStart < 0) {
        pushText(segments, raw.slice(index))
        break
      }
      if (imageStart > index) {
        pushText(segments, raw.slice(index, imageStart))
      }
      const image = parseImage(raw, imageStart)
      if (image) {
        segments.push({ image: image.image })
        index = image.end
        continue
      }
      pushText(segments, raw[imageStart] ?? '')
      index = imageStart + 1
    }
  }
  return mergeText(segments)
}

function segmentSource(segment: ChatSegment): string {
  if ('text' in segment) {
    return segment.text
  }
  if ('code' in segment) {
    return `\`${segment.code}\``
  }
  const marker = segment.image.natural ? '{natural}' : ''
  return `![${segment.image.alt}](${segment.image.src})${marker}`
}

function splitTrailingImages(bubbles: ChatBubble[]): ChatBubble[] {
  const split: ChatBubble[] = []
  for (const bubble of bubbles) {
    if (bubble.role === 'divider') {
      split.push(bubble)
      continue
    }
    const segments = chatSegments(bubble.text)
    let end = segments.length
    const images: ChatImage[] = []
    while (end > 0) {
      const segment = segments[end - 1]!
      if ('image' in segment) {
        images.unshift(segment.image)
        end -= 1
        continue
      }
      if ('text' in segment && !segment.text.trim() && images.length) {
        end -= 1
        continue
      }
      break
    }
    if (!images.length || end === 0) {
      split.push(bubble)
      continue
    }
    const text = segments.slice(0, end).map(segmentSource).join('').trimEnd()
    if (!text) {
      split.push(bubble)
      continue
    }
    split.push(
      {
        role: bubble.role,
        text,
        ...(bubble.markdown ? { markdown: true } : {}),
        ...(bubble.hints?.length ? { hints: bubble.hints } : {}),
      },
      {
        role: bubble.role,
        text: images
          .map((image) => `![${image.alt}](${image.src})${image.natural ? '{natural}' : ''}`)
          .join('\n'),
        ...(bubble.markdown ? { markdown: true } : {}),
      },
    )
  }
  return split
}

function mergeText(segments: ChatSegment[]): ChatSegment[] {
  const merged: ChatSegment[] = []
  for (const segment of segments) {
    const previous = merged[merged.length - 1]
    if ('text' in segment && previous && 'text' in previous) {
      previous.text += segment.text
    } else {
      merged.push(segment)
    }
  }
  return merged
}

function pushText(segments: ChatSegment[], text: string): void {
  if (text) {
    segments.push({ text })
  }
}

function parseImage(
  text: string,
  start: number,
): { image: ChatImage; end: number } | null {
  const closeAlt = text.indexOf('](', start + 2)
  if (closeAlt < 0) {
    return null
  }
  const closeSrc = text.indexOf(')', closeAlt + 2)
  if (closeSrc < 0) {
    return null
  }
  const src = text.slice(closeAlt + 2, closeSrc).trim()
  if (!src || /\s/.test(src)) {
    return null
  }
  let end = closeSrc + 1
  let natural = false
  if (text.startsWith('{natural}', end)) {
    natural = true
    end += '{natural}'.length
  }
  return {
    image: {
      src,
      alt: text.slice(start + 2, closeAlt).trim(),
      ...(natural ? { natural: true } : {}),
    },
    end,
  }
}
