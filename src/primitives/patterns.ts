export type AkariPatternName = 'dots' | 'grid' | 'plus' | 'diagonal' | 'waves'
export type AkariPatternOption = AkariPatternName | 'none' | 'auto'

export const PATTERN_NAMES = [
  'dots',
  'grid',
  'plus',
  'diagonal',
  'waves',
] as const satisfies readonly AkariPatternName[]

export const PATTERN_TILES: Record<AkariPatternName, { tile: string; size: string }> = {
  dots: {
    tile: "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='18'%20height='18'%3E%3Ccircle%20cx='9'%20cy='9'%20r='1.25'/%3E%3C/svg%3E\")",
    size: '18px',
  },
  grid: {
    tile: "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='24'%20height='24'%20fill='none'%20stroke='black'%3E%3Cpath%20d='M0%20.5H24M.5%200V24'/%3E%3C/svg%3E\")",
    size: '24px',
  },
  plus: {
    tile: "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='28'%20height='28'%20fill='none'%20stroke='black'%20stroke-linecap='round'%3E%3Cpath%20d='M14%2010v8M10%2014h8'/%3E%3C/svg%3E\")",
    size: '28px',
  },
  diagonal: {
    tile: "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='14'%20height='14'%20fill='none'%20stroke='black'%3E%3Cpath%20d='M-1%2015%2015-1M-1%201l2-2M13%2015l2-2'/%3E%3C/svg%3E\")",
    size: '14px',
  },
  waves: {
    tile: "url(\"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='32'%20height='16'%20fill='none'%20stroke='black'%20stroke-linecap='round'%3E%3Cpath%20d='M0%208q4-5%208%200t8%200%208%200%208%200'/%3E%3C/svg%3E\")",
    size: '32px 16px',
  },
}

const PATTERN_NAME_SET = new Set<string>(PATTERN_NAMES)

export function isPatternName(value: unknown): value is AkariPatternName {
  return typeof value === 'string' && PATTERN_NAME_SET.has(value)
}

export function randomPattern(random: () => number = Math.random): AkariPatternName {
  const index = Math.floor(random() * PATTERN_NAMES.length)
  return PATTERN_NAMES[Math.max(0, Math.min(index, PATTERN_NAMES.length - 1))] ?? 'dots'
}
