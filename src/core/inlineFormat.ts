import { isExternalUrl, isSafeUrl } from './context'
import { formatTemplate } from './i18n'

export type InlineTextSegment = { text: string } | { code: string }

export interface InlineLinkNode {
  link: {
    href: string
    external: boolean
    children: InlineTextSegment[]
  }
}

export interface InlineImageNode {
  image: {
    src: string
    alt: string
    natural?: boolean
  }
}

export type InlineNode = InlineTextSegment | InlineLinkNode

export type RichInlineNode = InlineNode | InlineImageNode

export interface ParseInlineOptions {
  resolveUrl?: (href: string) => string
  allowRelativeMdNormalize?: boolean
}

function pushText(out: InlineTextSegment[], value: string): void {
  if (!value) return
  const last = out[out.length - 1]
  if (last && 'text' in last) {
    last.text += value
  } else {
    out.push({ text: value })
  }
}

/**
 * Splits text into plain text and inline code spans.
 * Preserves unclosed backticks as literal text and skips empty ```` `` ````
 * pairs without mis-pairing subsequent backticks.
 */
export function parseInlineCode(text: string): InlineTextSegment[] {
  const out: InlineTextSegment[] = []
  let i = 0
  let buffer = ''

  while (i < text.length) {
    if (text[i] === '`') {
      const close = text.indexOf('`', i + 1)
      if (close === -1) {
        buffer += text.slice(i)
        break
      }
      if (close === i + 1) {
        buffer += '``'
        i = close + 1
        continue
      }
      if (buffer) {
        pushText(out, buffer)
        buffer = ''
      }
      out.push({ code: text.slice(i + 1, close) })
      i = close + 1
      continue
    }
    buffer += text[i]
    i += 1
  }

  if (buffer) {
    pushText(out, buffer)
  }

  return out
}

function normalizeRelativeMdHref(href: string): string {
  if (isExternalUrl(href) || href.startsWith('#') || href.startsWith('?')) {
    return href
  }
  const suffixIdx = href.search(/[?#]/)
  const path = suffixIdx === -1 ? href : href.slice(0, suffixIdx)
  const suffix = suffixIdx === -1 ? '' : href.slice(suffixIdx)

  let normalizedPath = path
  if (/\/index\.md$/i.test(path)) {
    normalizedPath = path.replace(/index\.md$/i, '')
  } else if (/^index\.md$/i.test(path)) {
    normalizedPath = './'
  } else if (/\.md$/i.test(path)) {
    normalizedPath = path.slice(0, -3)
  }

  return `${normalizedPath}${suffix}`
}

function pushInlineNode(out: InlineNode[], node: InlineNode): void {
  if ('text' in node) {
    if (!node.text) return
    const last = out[out.length - 1]
    if (last && 'text' in last) {
      last.text += node.text
      return
    }
  }
  out.push(node)
}

function appendTextSegments(out: InlineNode[], raw: string): void {
  for (const seg of parseInlineCode(raw)) {
    pushInlineNode(out, seg)
  }
}

function parseLinkAt(text: string, start: number): { label: string; href: string; end: number } | null {
  if (text[start] !== '[') return null
  let i = start + 1
  while (i < text.length) {
    const ch = text[i]
    if (ch === '`') {
      const close = text.indexOf('`', i + 1)
      if (close === -1) {
        i += 1
        continue
      }
      i = close + 1
      continue
    }
    if (ch === '\\' && i + 1 < text.length) {
      i += 2
      continue
    }
    if (ch === ']') break
    i += 1
  }
  if (i >= text.length || text[i] !== ']' || text[i + 1] !== '(') {
    return null
  }
  const label = text.slice(start + 1, i)
  let j = i + 2
  let depth = 1
  while (j < text.length && depth > 0) {
    const ch = text[j]
    if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    if (depth === 0) break
    j += 1
  }
  if (depth !== 0 || j >= text.length) {
    return null
  }
  const href = text.slice(i + 2, j).trim()
  if (!href) return null
  return { label, href, end: j + 1 }
}

/**
 * Parses inline markdown links and backtick code spans into safe AST nodes.
 * Respects code spans, empty ```` `` ````, unclosed backticks, and validates
 * link URLs via `isSafeUrl()`.
 */
export function parseInlineNodes(text: string, options: ParseInlineOptions = {}): InlineNode[] {
  const out: InlineNode[] = []
  let i = 0
  let buffer = ''

  const flushBuffer = () => {
    if (!buffer) return
    appendTextSegments(out, buffer)
    buffer = ''
  }

  while (i < text.length) {
    const ch = text[i]

    if (ch === '`') {
      const close = text.indexOf('`', i + 1)
      if (close === -1) {
        buffer += text.slice(i)
        break
      }
      if (close === i + 1) {
        buffer += '``'
        i = close + 1
        continue
      }
      flushBuffer()
      out.push({ code: text.slice(i + 1, close) })
      i = close + 1
      continue
    }

    if (ch === '[') {
      const parsed = parseLinkAt(text, i)
      if (parsed && isSafeUrl(parsed.href)) {
        flushBuffer()
        const normalizedHref = options.allowRelativeMdNormalize
          ? normalizeRelativeMdHref(parsed.href)
          : parsed.href
        const external = isExternalUrl(normalizedHref)
        const href = options.resolveUrl && !external ? options.resolveUrl(normalizedHref) : normalizedHref
        out.push({
          link: {
            href,
            external,
            children: parseInlineCode(parsed.label),
          },
        })
        i = parsed.end
        continue
      }
    }

    buffer += ch
    i += 1
  }

  flushBuffer()
  return out
}

/**
 * Splits text on real newlines (`\r?\n`) and literal `\\n` sequences outside
 * inline code spans.
 */
export function splitInlineParagraphs(text: string): string[] {
  const paragraphs: string[] = []
  let current = ''
  let i = 0

  while (i < text.length) {
    const ch = text[i]

    if (ch === '`') {
      const close = text.indexOf('`', i + 1)
      if (close === -1) {
        current += text.slice(i)
        break
      }
      current += text.slice(i, close + 1)
      i = close + 1
      continue
    }

    if (ch === '\r' && text[i + 1] === '\n') {
      const trimmed = current.trim()
      if (trimmed) paragraphs.push(trimmed)
      current = ''
      i += 2
      continue
    }

    if (ch === '\n') {
      const trimmed = current.trim()
      if (trimmed) paragraphs.push(trimmed)
      current = ''
      i += 1
      continue
    }

    if (ch === '\\' && text[i + 1] === 'n') {
      const trimmed = current.trim()
      if (trimmed) paragraphs.push(trimmed)
      current = ''
      i += 2
      continue
    }

    current += ch
    i += 1
  }

  const tail = current.trim()
  if (tail) paragraphs.push(tail)

  return paragraphs
}

/** Formats a message template and parses inline code spans in the result. */
export function formatInlineSegments(
  template: string,
  params?: Readonly<Record<string, string | number>>,
): InlineTextSegment[] {
  return parseInlineCode(formatTemplate(template, params))
}
