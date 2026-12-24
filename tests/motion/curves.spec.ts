// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  M3_SCHEME_SPRINGS,
  compileCurveToCssLinear,
  compileSpringCurve,
  resolveMotionCurve,
  supportsCssLinearEasing,
} from '../../src/motion/curves'
import { parseEasing } from '../../src/motion/tween'

afterEach(() => {
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('data-akari-gpu-tier')
  vi.restoreAllMocks()
})

describe('motion curves compiler', () => {
  it('exposes exact @m3e/web spring tokens and separates expressive, standard, and effects', () => {
    expect(M3_SCHEME_SPRINGS.standard['fast-spatial']).toMatchObject({
      dampingRatio: 0.9,
      stiffness: 1400,
      durationMs: 350,
    })
    expect(M3_SCHEME_SPRINGS.standard['default-spatial']).toMatchObject({
      dampingRatio: 0.9,
      stiffness: 700,
      durationMs: 500,
    })
    expect(M3_SCHEME_SPRINGS.standard['slow-spatial']).toMatchObject({
      dampingRatio: 0.9,
      stiffness: 300,
      durationMs: 750,
    })
    expect(M3_SCHEME_SPRINGS.expressive['fast-spatial']).toMatchObject({
      dampingRatio: 0.6,
      stiffness: 800,
      durationMs: 350,
    })
    expect(M3_SCHEME_SPRINGS.expressive['default-spatial']).toMatchObject({
      dampingRatio: 0.8,
      stiffness: 380,
      durationMs: 500,
    })
    expect(M3_SCHEME_SPRINGS.expressive['slow-spatial']).toMatchObject({
      dampingRatio: 0.8,
      stiffness: 200,
      durationMs: 650,
    })
    expect(M3_SCHEME_SPRINGS.expressive['default-effects']).toMatchObject({
      dampingRatio: 1,
      stiffness: 1600,
      durationMs: 200,
    })

    const expressive = resolveMotionCurve('m3-expressive', { preferLinear: true })
    const standard = resolveMotionCurve('m3-standard', { preferLinear: true })
    const effects = resolveMotionCurve('m3-effects', { preferLinear: true })
    const calm = resolveMotionCurve('m3-calm')

    expect(expressive.durationMs).toBe(500)
    expect(expressive.overshoots).toBe(true)

    expect(standard.durationMs).toBe(500)
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => standard.evaluate(i / 49)))).toBeLessThan(
      Math.max(...Array.from({ length: 50 }, (_, i) => expressive.evaluate(i / 49))),
    )

    expect(effects.durationMs).toBe(200)
    expect(effects.overshoots).toBe(false)

    expect(calm.durationMs).toBe(300)
    expect(calm.cssEasing).toBe('cubic-bezier(0.05, 0.7, 0.1, 1)')
    expect(calm.overshoots).toBe(false)
  })

  it('compiles a custom underdamped spring to valid CSS linear() within 0.015 error including peak overshoot', () => {
    const resolved = compileSpringCurve({
      dampingRatio: 0.55,
      stiffness: 420,
      preferLinear: true,
    })

    expect(resolved.overshoots).toBe(true)
    expect(resolved.durationMs).toBeGreaterThan(200)
    expect(resolved.linearEasing).toMatch(/^linear\(0, .+, 1\)$/)
    expect(resolved.cssEasing).toBe(resolved.linearEasing)

    const parsed = parseEasing(resolved.linearEasing)
    let maxError = 0
    let peakSample = 0
    for (let i = 0; i <= 50; i++) {
      const t = i / 50
      const expected = resolved.evaluate(t)
      const actual = parsed(t)
      maxError = Math.max(maxError, Math.abs(expected - actual))
      peakSample = Math.max(peakSample, actual)
    }
    expect(maxError).toBeLessThanOrEqual(0.015)
    expect(peakSample).toBeGreaterThan(1.05)
  })

  it('compiles custom easing functions with compileCurveToCssLinear and type: "fn"', () => {
    const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
    const resolved = resolveMotionCurve(
      { type: 'fn', ease: easeOutCubic, durationMs: 420, samples: 48 },
      { preferLinear: true },
    )

    expect(resolved.durationMs).toBe(420)
    expect(resolved.overshoots).toBe(false)
    expect(resolved.linearEasing).toMatch(/^linear\(0, .+, 1\)$/)
    expect(resolved.evaluate(0)).toBe(0)
    expect(resolved.evaluate(1)).toBe(1)

    const parsed = parseEasing(compileCurveToCssLinear(easeOutCubic, { samples: 48 }))
    expect(Math.abs(parsed(0.5) - easeOutCubic(0.5))).toBeLessThanOrEqual(0.01)
  })

  it('reads --md-sys-motion-spring-default-spatial from <m3e-theme> and falls back when absent', () => {
    const fallback = resolveMotionCurve('theme', { preferLinear: true })
    expect(fallback.durationMs).toBe(500)
    expect(fallback.overshoots).toBe(true)

    const host = document.createElement('m3e-theme')
    host.setAttribute('motion', 'standard')
    host.style.setProperty(
      '--md-sys-motion-spring-default-spatial',
      '620ms cubic-bezier(0.2, 0.9, 0.1, 1)',
    )
    document.body.appendChild(host)

    const themed = resolveMotionCurve('theme', { host })
    expect(themed.durationMs).toBe(620)
    expect(themed.cssEasing).toBe('cubic-bezier(0.2, 0.9, 0.1, 1)')
    expect(Number.isFinite(themed.evaluate(0.5))).toBe(true)

    // Without CSS token, falls back to host `motion` attribute.
    const standardHost = document.createElement('m3e-theme')
    standardHost.setAttribute('motion', 'standard')
    document.body.appendChild(standardHost)
    const fromAttr = resolveMotionCurve('theme', { host: standardHost, preferLinear: true })
    expect(fromAttr.durationMs).toBe(500)
    expect(fromAttr.fallbackEasing).toBe('cubic-bezier(0.2, 0, 0, 1)')
  })

  it('handles degenerate inputs, none preset, and reduced motion without NaN or Infinity', () => {
    const degenerate = resolveMotionCurve({
      type: 'spring',
      dampingRatio: -1,
      stiffness: 0,
      mass: 0,
      durationMs: -10,
    })
    expect(degenerate.durationMs).toBe(0)
    expect(Number.isFinite(degenerate.evaluate(0))).toBe(true)
    expect(Number.isFinite(degenerate.evaluate(0.5))).toBe(true)
    expect(Number.isFinite(degenerate.evaluate(1))).toBe(true)
    expect(degenerate.cssEasing).not.toContain('NaN')
    expect(degenerate.linearEasing).not.toContain('Infinity')

    const none = resolveMotionCurve('none')
    expect(none.durationMs).toBe(0)
    expect(none.cssEasing).toBe('linear')
    expect(none.overshoots).toBe(false)

    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    const reduced = resolveMotionCurve('m3-expressive', { respectReducedMotion: true })
    expect(reduced.durationMs).toBe(0)
    expect(reduced.overshoots).toBe(false)

    expect(typeof supportsCssLinearEasing()).toBe('boolean')
  })

  it('supports bezier and raw css curves cleanly', () => {
    const bezier = resolveMotionCurve({
      type: 'bezier',
      points: [0.2, 0, 0, 1],
      durationMs: 280,
    })
    expect(bezier.durationMs).toBe(280)
    expect(bezier.cssEasing).toBe('cubic-bezier(0.2, 0, 0, 1)')
    expect(bezier.overshoots).toBe(false)

    const rawCss = resolveMotionCurve({
      type: 'css',
      easing: 'ease-in-out',
      durationMs: 250,
    })
    expect(rawCss.durationMs).toBe(250)
    expect(rawCss.cssEasing).toBe('ease-in-out')
  })
})
