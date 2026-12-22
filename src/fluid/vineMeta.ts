import type { FluidRgb } from './fluid'

/** A safe zone on the wall, in plan px centred on the wall, y up. */
export interface VineRect {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

/** How far the canvas reaches past each edge of the wall, in CSS pixels. */
export type VineBleed = {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** A surface layer of the vine whose colour can be set on its own. */
export type VinePart = 'fill' | 'tint' | 'halo' | 'edge' | 'fine'

/** A botanical part of the vine, coloured independently from the other parts. */
export type VineBotanicalPart = 'leaf' | 'flower' | 'bud' | 'flowerStem' | 'leafStem'

export type VinePartColor = { readonly color: FluidRgb; readonly alpha?: number }

/** Per-part colours; a part left out follows the base colour. `base` sets that base colour. */
export type VinePalette = Partial<Record<VinePart | VineBotanicalPart, VinePartColor>> & {
  base?: VinePartColor
}

export type VineUnderlayBlend = 'normal' | 'additive' | 'screen' | 'multiply' | 'subtractive'
export type VineMoteBlend = VineUnderlayBlend

export const VINE_DEFAULT_SEED = 20261116
export const BOARD_SEED_EVENT = 'akari-board-seed-change'
export const VINE_SEED_STORAGE_KEY = 'akari-vine-seed'
export const VINE_SEED_EVENT = BOARD_SEED_EVENT
export const VINE_POPOUT_STORAGE_KEY = 'akari-vine-popout'
export const VINE_POPOUT_EVENT = 'akari-vine-popout-change'

/** Most ripples one wall draws; one per pop-out shoot, outward and inward. */
export const VINE_MAX_RIPPLES = 12
/** Most click pulses the vine shader carries at once. */
export const VINE_MAX_PRESSES = 6
/** Most safe-zone rects the shader fades vines out of. */
export const VINE_MAX_KEEP = 6
/**
 * Rings across one ripple's radius, and rings passing a point per second of wall
 * time. The wall shader shares both, so its rings and the vines' sway stay in step.
 */
export const VINE_RIPPLE_RINGS = 2.2
export const VINE_RIPPLE_SPEED = 0.16

/** Every edge open to pop-out shoots; edge `e` is bit `1 << e` (left, top, right, bottom). */
export const VINE_POP_ALL = 0b1111

/** Room the canvas leaves past each edge for pop-out shoots, as a share of the unit. */
const POP_BLEED = 0.3

/** Room the canvas needs past each open edge of a `width` × `height` wall for its pop-out shoots. */
export function vinePopBleed(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return 0
  const min = Math.min(width, height)
  const unit = 280 * Math.pow(Math.max(min, 140) / 280, 0.6)
  return Math.ceil(unit * POP_BLEED)
}

export function normalizeVineSeed(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value), 10)
  if (!Number.isFinite(parsed)) return VINE_DEFAULT_SEED
  return Math.min(0x7fffffff, Math.max(1, Math.trunc(parsed)))
}

/**
 * Derives the vine sequence from the board seed. The board seed is the public
 * input; vines never get an independent random seed, so one value reproduces
 * the whole wall.
 */
export function deriveVineSeed(boardSeed: number): number {
  let hash = normalizeVineSeed(boardSeed) >>> 0
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  hash ^= hash >>> 16
  return (hash & 0x7fffffff) || 1
}

let pageBoardSeed: number | null = null

export function readBoardSeed(): number {
  if (typeof window === 'undefined') return VINE_DEFAULT_SEED
  if (pageBoardSeed === null) {
    pageBoardSeed = normalizeVineSeed(Math.floor(Math.random() * 0x7fffffff))
  }
  return pageBoardSeed
}

/** Legacy alias; the page seed is now the board seed. */
export function readVineSeed(): number {
  return readBoardSeed()
}

export function readVinePopout(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(VINE_POPOUT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeVinePopout(value: boolean): boolean {
  const next = Boolean(value)
  if (typeof window === 'undefined') return next
  try {
    window.localStorage.setItem(VINE_POPOUT_STORAGE_KEY, next ? '1' : '0')
  } catch {
    // Storage can be blocked; the walls on this page still follow the switch.
  }
  window.dispatchEvent(new CustomEvent<boolean>(VINE_POPOUT_EVENT, { detail: next }))
  return next
}

export function writeBoardSeed(value: unknown): number {
  const seed = normalizeVineSeed(value)
  if (typeof window === 'undefined') return seed
  pageBoardSeed = seed
  window.dispatchEvent(new CustomEvent<number>(BOARD_SEED_EVENT, { detail: seed }))
  return seed
}

/** Legacy alias; the page seed is now the board seed. */
export function writeVineSeed(value: unknown): number {
  return writeBoardSeed(value)
}
