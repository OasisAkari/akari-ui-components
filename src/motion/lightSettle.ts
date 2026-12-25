import { prefersReducedMotion } from './reveal'

/** Set on `document.documentElement` while a View Transition or FLIP capture runs. */
export const VT_CAPTURING_ATTRIBUTE = 'data-akari-vt-capturing'

/** Set on `document.documentElement` to coordinate post-morph light suppression and fade-in. */
export const LIGHT_SETTLE_ATTRIBUTE = 'data-akari-light-settling'

/** CSS custom property holding the active post-morph light fade-in duration (e.g. `380ms`). */
export const LIGHT_SETTLE_FADE_MS_VAR = '--akari-light-settle-fade-ms'

/** Default hold buffer (ms) after a morph finishes before ambient lights begin fading in. */
export const DEFAULT_LIGHT_SETTLE_HOLD_MS = 100

/** Default fade-in duration (ms) for ambient lights and pointer excitation after the hold buffer. */
export const DEFAULT_LIGHT_SETTLE_FADE_MS = 380

export type LightSettlePhase = 'flight' | 'hold' | 'fade'

export interface LightSettleOptions {
  holdMs?: number
  fadeMs?: number
}

let activeOwner: symbol | null = null
let holdTimer: ReturnType<typeof setTimeout> | null = null
let fadeTimer: ReturnType<typeof setTimeout> | null = null

function clearTimers(): void {
  if (holdTimer !== null) {
    clearTimeout(holdTimer)
    holdTimer = null
  }
  if (fadeTimer !== null) {
    clearTimeout(fadeTimer)
    fadeTimer = null
  }
}

/** Reads the current post-morph light settle phase from `document.documentElement`. */
export function getLightSettlePhase(): LightSettlePhase | null {
  if (typeof document === 'undefined') return null
  const value = document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)
  return value === 'flight' || value === 'hold' || value === 'fade' ? value : null
}

/** True while lights must stay completely suppressed (capturing, FLIP flight, or post-morph hold). */
export function isLightSuppressed(): boolean {
  if (typeof document === 'undefined') return false
  if (document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)) return true
  const phase = getLightSettlePhase()
  return phase === 'flight' || phase === 'hold'
}

/** Reads the active fade-in duration in ms from `--akari-light-settle-fade-ms`. */
export function getLightSettleFadeMs(): number {
  if (typeof document === 'undefined') return DEFAULT_LIGHT_SETTLE_FADE_MS
  const raw = document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)
  if (!raw) return DEFAULT_LIGHT_SETTLE_FADE_MS
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_LIGHT_SETTLE_FADE_MS
}

/** Marks the beginning of a FLIP animation flight while lights stay suppressed. */
export function beginLightFlight(ownerToken: symbol): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  clearTimers()
  activeOwner = ownerToken
  document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'flight')
}

/** Schedules the post-morph `hold -> fade -> clear` light settle envelope. */
export function scheduleLightSettle(
  ownerToken: symbol,
  options?: LightSettleOptions,
): void {
  clearTimers()
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    clearLightSettle()
    return
  }

  const holdMs = Math.max(0, options?.holdMs ?? DEFAULT_LIGHT_SETTLE_HOLD_MS)
  const fadeMs = Math.max(0, options?.fadeMs ?? DEFAULT_LIGHT_SETTLE_FADE_MS)
  if (holdMs <= 0 && fadeMs <= 0) {
    clearLightSettle()
    return
  }

  activeOwner = ownerToken
  const root = document.documentElement
  root.style.setProperty(LIGHT_SETTLE_FADE_MS_VAR, `${fadeMs}ms`)

  const enterFade = (): void => {
    if (activeOwner !== ownerToken) return
    if (fadeMs <= 0) {
      clearLightSettle(ownerToken)
      return
    }
    root.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    fadeTimer = setTimeout(() => {
      fadeTimer = null
      clearLightSettle(ownerToken)
    }, fadeMs)
  }

  if (holdMs > 0) {
    root.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    holdTimer = setTimeout(() => {
      holdTimer = null
      enterFade()
    }, holdMs)
  } else {
    enterFade()
  }
}

/** Clears timers and settle attributes when called without an owner or by the active owner. */
export function clearLightSettle(ownerToken?: symbol): void {
  if (ownerToken !== undefined && activeOwner !== ownerToken) return
  clearTimers()
  activeOwner = null
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.removeAttribute(LIGHT_SETTLE_ATTRIBUTE)
    root.style.removeProperty(LIGHT_SETTLE_FADE_MS_VAR)
  }
}
