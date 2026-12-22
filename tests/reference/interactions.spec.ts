// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { CommandSpec, DependencyList } from '../../src/reference'

beforeAll(() => {
  if (typeof HTMLElement !== 'undefined' && !('attachInternals' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setFormValue() {},
          setValidity() {},
        }
      },
    })
  }
})

const cleanups: Array<() => void> = []

function mount(node: ReturnType<typeof h>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(
    defineComponent({
      render: () => node,
    }),
  )
  app.component(
    'm3e-icon',
    defineComponent({
      props: { name: { type: String, default: '' } },
      setup(iconProps) {
        return () => h('span', { class: 'm3e-icon', 'data-name': iconProps.name })
      },
    }),
  )
  app.mount(container)
  cleanups.push(() => {
    app.unmount()
    container.remove()
  })
  return container
}

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()?.()
  }
})

describe('CommandSpec DOM interactions', () => {
  it('activates and clears parameter tooltips on mouseenter/mouseleave and focus/blur', async () => {
    const container = mount(
      h(CommandSpec, {
        usage: 'deploy <env> [--dry-run]',
        params: { env: 'Target environment' },
        options: [{ flag: '--dry-run', description: 'Preview changes only.' }],
      }),
    )

    const paramEl = container.querySelector<HTMLElement>('.akari-command-spec__param')
    const optionEl = container.querySelector<HTMLElement>('.akari-command-spec__option')
    expect(paramEl).not.toBeNull()
    expect(optionEl).not.toBeNull()

    const paramTip = paramEl!.querySelector<HTMLElement>('.akari-command-spec__tip')
    expect(paramTip?.getAttribute('aria-hidden')).toBe('true')

    paramEl!.dispatchEvent(new MouseEvent('mouseenter'))
    await nextTick()
    expect(paramEl!.classList.contains('is-active')).toBe(true)
    expect(paramTip?.getAttribute('aria-hidden')).toBe('false')

    paramEl!.dispatchEvent(new MouseEvent('mouseleave'))
    await nextTick()
    expect(paramEl!.classList.contains('is-active')).toBe(false)
    expect(paramTip?.getAttribute('aria-hidden')).toBe('true')

    const optionTip = optionEl!.querySelector<HTMLElement>('.akari-command-spec__tip')
    optionEl!.dispatchEvent(new FocusEvent('focus'))
    await nextTick()
    expect(optionEl!.classList.contains('is-active')).toBe(true)
    expect(optionTip?.getAttribute('aria-hidden')).toBe('false')

    optionEl!.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
    expect(optionEl!.classList.contains('is-active')).toBe(false)
    expect(optionTip?.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('DependencyList DOM interactions', () => {
  it('toggles collapsible card state and accessibility attributes on click', async () => {
    const container = mount(
      h(DependencyList, {
        items: ['alpha ^1.0.0', 'beta ^2.0.0', 'gamma ^3.0.0'],
        collapseThreshold: 2,
      }),
    )

    const card = container.querySelector<HTMLElement>('.akari-dependency-list__card')
    const trigger = container.querySelector<HTMLButtonElement>('.akari-dependency-list__trigger')
    const panel = container.querySelector<HTMLElement>('.akari-dependency-list__collapse')
    expect(card).not.toBeNull()
    expect(trigger).not.toBeNull()
    expect(panel).not.toBeNull()

    expect(card!.classList.contains('is-open')).toBe(false)
    expect(trigger!.getAttribute('aria-expanded')).toBe('false')
    expect(panel!.getAttribute('aria-hidden')).toBe('true')
    expect(panel!.hasAttribute('inert')).toBe(true)
    expect(trigger!.textContent).toContain('Expand')

    trigger!.click()
    await nextTick()
    expect(card!.classList.contains('is-open')).toBe(true)
    expect(trigger!.getAttribute('aria-expanded')).toBe('true')
    expect(panel!.getAttribute('aria-hidden')).toBe('false')
    expect(panel!.hasAttribute('inert')).toBe(false)
    expect(trigger!.textContent).toContain('Collapse')

    trigger!.click()
    await nextTick()
    expect(card!.classList.contains('is-open')).toBe(false)
    expect(trigger!.getAttribute('aria-expanded')).toBe('false')
    expect(panel!.getAttribute('aria-hidden')).toBe('true')
    expect(panel!.hasAttribute('inert')).toBe(true)
  })
})
