// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { provideUiContext } from '../../src/core'
import { AkariLogo } from '../../src/primitives'
import {
  BackBox,
  FoldBox,
  ManualAnchor,
  NoticeBox,
  TextFocus,
} from '../../src/prose'

beforeAll(() => {
  if (typeof HTMLElement.prototype.attachInternals !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setFormValue() {},
          setValidity() {},
          checkValidity: () => true,
          reportValidity: () => true,
        }
      },
    })
  }
})

function mountComp(
  renderFn: () => unknown,
  setupContext?: () => void,
) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({
    setup() {
      setupContext?.()
      return renderFn
    },
  })
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(host)
  return {
    el: host,
    unmount() {
      app.unmount()
      host.remove()
    },
  }
}

describe('extracted reusable components', () => {
  it('AkariLogo renders unique gradient IDs across multiple instances in the same app', () => {
    const { el, unmount } = mountComp(() => h('div', [h(AkariLogo), h(AkariLogo)]))
    try {
      const svgs = el.querySelectorAll('svg.akari-logo')
      expect(svgs.length).toBe(2)
      const idsA = [...svgs[0]!.querySelectorAll('defs [id]')].map((node) => node.id)
      const idsB = [...svgs[1]!.querySelectorAll('defs [id]')].map((node) => node.id)
      expect(idsA.length).toBeGreaterThan(0)
      expect(idsA.filter((id) => idsB.includes(id))).toEqual([])
    } finally {
      unmount()
    }
  })

  it('FoldBox renders nested semantic details/summary and toggles open state', async () => {
    const { el, unmount } = mountComp(() =>
      h(
        FoldBox,
        { title: 'Outer Fold', subtitle: 'Details' },
        { default: () => h(FoldBox, { title: 'Inner Fold' }, { default: () => 'Body' }) },
      ),
    )
    try {
      const details = el.querySelector('details.akari-fold-box') as HTMLDetailsElement
      expect(details).not.toBeNull()
      expect(el.querySelector('summary.akari-fold-box__header')?.getAttribute('data-akari-lit-mode')).toBe('soft')
      details.open = true
      details.dispatchEvent(new Event('toggle'))
      await nextTick()
      expect(details.open).toBe(true)
      expect(el.querySelectorAll('details.akari-fold-box').length).toBe(2)
    } finally {
      unmount()
    }
  })

  it('NoticeBox maps error/warn/success aliases to CalloutBox kinds', async () => {
    const { el, unmount } = mountComp(() =>
      h(NoticeBox, { type: 'error', title: 'Oops' }, { default: () => 'Boom' }),
    )
    try {
      await nextTick()
      expect(el.querySelector('.callout-box')?.getAttribute('data-kind')).toBe('danger')
    } finally {
      unmount()
    }
  })

  it('BackBox delegates fallback navigation via onNavigate and resolveUrl when history length <= 1', async () => {
    const origLength = window.history.length
    Object.defineProperty(window.history, 'length', { value: 1, configurable: true })
    const onNavigate = vi.fn()
    const { el, unmount } = mountComp(
      () => h(BackBox, { fallback: '/archive/', onNavigate }, { default: () => 'Back' }),
      () => provideUiContext({ resolveUrl: (href) => `/docs${href}` }),
    )
    try {
      ;(el.querySelector('button.akari-back-box') as HTMLButtonElement).click()
      await nextTick()
      expect(onNavigate).toHaveBeenCalledWith('/docs/archive/')
    } finally {
      Object.defineProperty(window.history, 'length', { value: origLength, configurable: true })
      unmount()
    }
  })

  it('TextFocus marks is-focused when IntersectionObserver is unavailable', async () => {
    const origIO = globalThis.IntersectionObserver
    ;(globalThis as Record<string, unknown>).IntersectionObserver = undefined
    const { el, unmount } = mountComp(() =>
      h(TextFocus, { emphasis: 'accent' }, { default: () => 'Highlight' }),
    )
    try {
      await nextTick()
      const span = el.querySelector('.akari-text-focus')
      expect(span?.classList.contains('is-focused')).toBe(true)
      expect(span?.classList.contains('akari-text-focus--accent')).toBe(true)
    } finally {
      ;(globalThis as Record<string, unknown>).IntersectionObserver = origIO
      unmount()
    }
  })

  it('ManualAnchor derives id from slot text when omitted and honors explicit id', async () => {
    const derived = mountComp(() => h(ManualAnchor, {}, { default: () => 'section-alpha' }))
    const explicit = mountComp(() => h(ManualAnchor, { id: 'custom-id' }, { default: () => 'Label' }))
    try {
      await nextTick()
      expect(derived.el.querySelector('.akari-manual-anchor')?.id).toBe('section-alpha')
      expect(explicit.el.querySelector('.akari-manual-anchor')?.id).toBe('custom-id')
    } finally {
      derived.unmount()
      explicit.unmount()
    }
  })
})
