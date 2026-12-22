/**
 * Pure parsing and formatting helpers for technical reference blocks.
 */

export type FactSegment = { text: string } | { code: string }

export type UsageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'param'; text: string; name: string; required: boolean }
  | { kind: 'option'; text: string; name: string; required: boolean }

export type ParamSpec = Record<string, string> | string[]

export interface ParamDoc {
  name: string
  symbol: string
  description: string
  required: boolean
}

const OPTION_FLAG_AT_START = /^-{1,2}[A-Za-z][A-Za-z0-9-]*(?=$|[\s\])|/,=])/
const OPTION_FLAG_BOUNDARY = /[\s\[(|/,]/

/**
 * Splits a string containing inline backtick spans into plain text and code segments.
 */
export function templateSegments(rendered: string): FactSegment[] {
  if (!rendered) {
    return []
  }
  const segments: FactSegment[] = []
  const pattern = /`([^`]+)`/g
  let cursor = 0
  for (const match of rendered.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > cursor) {
      segments.push({ text: rendered.slice(cursor, start) })
    }
    const code = match[1]
    if (code !== undefined) {
      segments.push({ code })
    }
    cursor = start + match[0].length
  }
  if (cursor < rendered.length) {
    segments.push({ text: rendered.slice(cursor) })
  }
  return segments
}

/**
 * Interpolates `{key}` placeholders and splits inline backtick spans into FactSegments.
 */
export function formatFactSegments(
  template: string,
  params: Readonly<Record<string, string | number>> = {},
): FactSegment[] {
  if (!template) {
    return []
  }
  const rendered = template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  )
  return templateSegments(rendered)
}

/**
 * Normalizes a comma-separated string or string array into trimmed non-empty alias names.
 */
export function aliasNames(names?: string | string[]): string[] {
  if (!names) {
    return []
  }
  const items = Array.isArray(names) ? names : names.split(',')
  return items.map((item) => item.trim()).filter(Boolean)
}

/**
 * Extracts flag tokens from an option declaration (e.g. `"-l, --lang <lang>"` -> `["-l", "--lang"]`).
 */
export function optionFlagTokens(flag: string): string[] {
  const tokens: string[] = []
  for (let index = 0; index < flag.length; index += 1) {
    if (flag[index] !== '-') {
      continue
    }
    if (index > 0) {
      const prev = flag[index - 1]
      if (!prev || !OPTION_FLAG_BOUNDARY.test(prev)) {
        continue
      }
    }
    const match = OPTION_FLAG_AT_START.exec(flag.slice(index))
    if (!match) {
      continue
    }
    const token = match[0]
    if (!tokens.includes(token)) {
      tokens.push(token)
    }
    index += token.length - 1
  }
  return tokens
}

/**
 * Parses a command usage string into plain text, parameter placeholders (`<req>` / `[<opt>]`),
 * and option flags (`-x` / `--flag`). Brackets may be nested and stay in text segments.
 */
export function usageSegments(usage: string): UsageSegment[] {
  const segments: UsageSegment[] = []
  let depth = 0
  let buffer = ''
  const flush = () => {
    if (buffer) {
      segments.push({ kind: 'text', text: buffer })
      buffer = ''
    }
  }
  for (let index = 0; index < usage.length; index += 1) {
    const char = usage[index]
    if (char === '[') {
      depth += 1
      buffer += char
      continue
    }
    if (char === ']') {
      depth = Math.max(0, depth - 1)
      buffer += char
      continue
    }
    if (char === '<') {
      const end = usage.indexOf('>', index + 1)
      const name = end > index + 1 ? usage.slice(index + 1, end).trim() : ''
      if (name && !/\s/.test(name)) {
        flush()
        segments.push({
          kind: 'param',
          text: usage.slice(index, end + 1),
          name,
          required: depth === 0,
        })
        index = end
        continue
      }
    }
    if (char === '-') {
      const prev = index > 0 ? usage[index - 1] : undefined
      if (index === 0 || (prev !== undefined && OPTION_FLAG_BOUNDARY.test(prev))) {
        const match = OPTION_FLAG_AT_START.exec(usage.slice(index))
        if (match) {
          flush()
          segments.push({
            kind: 'option',
            text: match[0],
            name: match[0],
            required: depth === 0,
          })
          index += match[0].length - 1
          continue
        }
      }
    }
    buffer += char ?? ''
  }
  flush()
  return segments
}

function normalizeParamSpec(specs?: ParamSpec): Record<string, string> {
  if (!specs) {
    return {}
  }
  if (!Array.isArray(specs)) {
    return { ...specs }
  }
  const map: Record<string, string> = {}
  for (const entry of specs) {
    const separator = entry.indexOf('=')
    if (separator <= 0) {
      continue
    }
    const name = entry.slice(0, separator).trim()
    const description = entry.slice(separator + 1).trim()
    if (name && description) {
      map[name] = description
    }
  }
  return map
}

/**
 * Aggregates parameters in appearance order across one or more usage lines.
 * If a parameter is required in any usage line, it is marked required overall.
 */
export function paramDocs(usages: string[], specs?: ParamSpec): ParamDoc[] {
  const descriptions = normalizeParamSpec(specs)
  const order: string[] = []
  const required = new Map<string, boolean>()
  for (const usage of usages) {
    for (const segment of usageSegments(usage)) {
      if (segment.kind !== 'param') {
        continue
      }
      if (!required.has(segment.name)) {
        order.push(segment.name)
        required.set(segment.name, false)
      }
      required.set(segment.name, Boolean(required.get(segment.name) || segment.required))
    }
  }
  return order.map((name) => {
    const isRequired = required.get(name) === true
    return {
      name,
      symbol: isRequired ? `<${name}>` : `[${name}]`,
      description: descriptions[name] ?? '',
      required: isRequired,
    }
  })
}
