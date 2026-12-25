// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, createSSRApp, defineComponent, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { provideUiContext } from '../../src/core'
import {
  CalloutBox,
  ChatTranscript,
  preloadChatMarkdown,
  type ChatTranscriptProps,
} from '../../src/prose'

const cleanups: Array<() => void> = []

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
          role: null,
          ariaDisabled: null,
        }
      },
    })
  }
})

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()?.()
  }
  document.body.innerHTML = ''
  vi.useRealTimers()
})

function mountComponent<T extends object>(
  component: unknown,
  props: T,
  setupContext?: () => void,
): HTMLElement {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp(
    defineComponent({
      setup() {
        setupContext?.()
        return () => h(component as never, props)
      },
    }),
  )
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(host)
  cleanups.push(() => app.unmount())
  return host
}

describe('prose DOM interactions (happy-dom)', () => {
  it('toggles CalloutBox collapsible body visibility and aria-expanded', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render() {
          return h(
            CalloutBox,
            { collapsible: true, defaultOpen: false, title: 'More info' },
            { default: () => h('p', 'Hidden details') },
          )
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(host)
    cleanups.push(() => app.unmount())

    const box = host.querySelector<HTMLElement>('.callout-box')
    const toggle = host.querySelector<HTMLButtonElement>('.callout-box__toggle')
    const bodyShell = host.querySelector<HTMLElement>('.callout-box__body-shell')
    expect(box).not.toBeNull()
    expect(toggle).not.toBeNull()
    expect(bodyShell).not.toBeNull()
    expect(box!.classList.contains('callout-box--collapsed')).toBe(true)
    expect(toggle!.getAttribute('aria-expanded')).toBe('false')
    expect(bodyShell!.getAttribute('aria-hidden')).toBe('true')
    expect(bodyShell!.hasAttribute('inert')).toBe(true)

    toggle!.click()
    await nextTick()
    expect(box!.classList.contains('callout-box--collapsed')).toBe(false)
    expect(toggle!.getAttribute('aria-expanded')).toBe('true')
    expect(bodyShell!.getAttribute('aria-hidden')).toBeNull()
    expect(bodyShell!.hasAttribute('inert')).toBe(false)

    toggle!.click()
    await nextTick()
    expect(box!.classList.contains('callout-box--collapsed')).toBe(true)
    expect(toggle!.getAttribute('aria-expanded')).toBe('false')
    expect(bodyShell!.getAttribute('aria-hidden')).toBe('true')
    expect(bodyShell!.hasAttribute('inert')).toBe(true)
  })

  it('handles ChatTranscript button reply, oneShot disabling, dismiss, and reset', async () => {
    vi.useFakeTimers()

    const host = mountComponent<ChatTranscriptProps>(ChatTranscript, {
      log: ['user: start', 'assistant: choose an option'],
      oneShot: true,
      buttons: [
        {
          label: 'Option A',
          reply: ['assistant: Loaded A'],
          buttons: [{ label: 'Dismiss', dismiss: true }],
        },
        {
          label: 'Option B',
          reply: ['assistant: Loaded B'],
        },
      ],
    })

    const initialButtons = host.querySelectorAll<HTMLButtonElement>('.chat-transcript__button')
    expect(initialButtons).toHaveLength(2)
    expect(host.textContent).not.toContain('Loaded A')

    const resetBtn = host.querySelector<HTMLButtonElement>('.chat-transcript__reset')
    expect(resetBtn).not.toBeNull()
    expect(resetBtn!.disabled).toBe(true)

    initialButtons[0]!.click()
    await vi.advanceTimersByTimeAsync(400)
    await nextTick()

    expect(host.textContent).toContain('Loaded A')
    // Sibling button disabled under oneShot mode
    const afterClickButtons = host.querySelectorAll<HTMLButtonElement>('.chat-transcript__button')
    expect(afterClickButtons[0]!.disabled).toBe(true)
    expect(afterClickButtons[1]!.disabled).toBe(true)
    expect(resetBtn!.disabled).toBe(false)

    // Reset restores initial state and re-enables buttons
    resetBtn!.click()
    await nextTick()
    expect(resetBtn!.disabled).toBe(true)
    expect(host.textContent).not.toContain('Loaded A')
    const resetButtons = host.querySelectorAll<HTMLButtonElement>('.chat-transcript__button')
    expect(resetButtons[0]!.disabled).toBe(false)
    expect(resetButtons[1]!.disabled).toBe(false)

    // Clicking Option A again and dismissing removes the appended group
    resetButtons[0]!.click()
    await vi.advanceTimersByTimeAsync(400)
    await nextTick()
    expect(host.textContent).toContain('Loaded A')
    const dismissBtn = host.querySelectorAll<HTMLButtonElement>('.chat-transcript__button')[2]!
    expect(dismissBtn.textContent?.trim()).toBe('Dismiss')
    dismissBtn.click()
    await nextTick()
    expect(host.textContent).not.toContain('Loaded A')
    expect(resetBtn!.disabled).toBe(true)
  })

  it('lazily loads markdown-it only for markdown bubbles and sanitizes output', async () => {
    const host = mountComponent<ChatTranscriptProps>(
      ChatTranscript,
      {
        messages: [
          {
            role: 'assistant',
            markdown: true,
            text:
              '**Bold text**\n' +
              '<script>alert(1)</script>\n' +
              '[Evil](javascript:alert(2))\n' +
              '[Docs](https://example.com)\n' +
              '[Local](/guide)\n' +
              '![Bad](javascript:alert(3))\n' +
              '![Shot](/img/shot.png){natural}',
          },
        ],
      },
      () => {
        provideUiContext({ resolveUrl: (href) => `/base${href}` })
      },
    )

    // Allow dynamic import('markdown-it') to settle and re-render reactively.
    await vi.waitFor(
      () => {
        expect(host.querySelector('.chat-transcript__markdown strong')?.textContent).toBe('Bold text')
      },
      { timeout: 3000 },
    )

    const markdownBlocks = host.querySelectorAll('.chat-transcript__markdown')
    expect(markdownBlocks).toHaveLength(2)
    const html = Array.from(markdownBlocks)
      .map((el) => el.innerHTML)
      .join('\n')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('src="javascript:')
    expect(html).toContain('href="https://example.com"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noreferrer noopener"')
    expect(html).toContain('href="/base/guide"')
    expect(html).toContain('chat-transcript__image--natural')
    expect(html).toContain('data-akari-media="managed"')
    expect(html).toContain('src="/base/img/shot.png"')
  })

  it('hydrates SSR-rendered markdown bubbles with zero mismatch warnings when preloaded', async () => {
    const props: ChatTranscriptProps = {
      messages: [{ role: 'assistant', markdown: true, text: '**Bold** [Guide](/guide)' }],
    }

    const ssrApp = createSSRApp(
      defineComponent({
        render: () => h(ChatTranscript, props),
      }),
    )
    ssrApp.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    const ssrHtml = await renderToString(ssrApp)
    expect(ssrHtml).toContain('<strong>Bold</strong>')
    expect(ssrHtml).toContain('href="/guide"')

    const host = document.createElement('div')
    host.innerHTML = ssrHtml
    document.body.appendChild(host)

    await preloadChatMarkdown()

    const warnings: string[] = []
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args) => {
      warnings.push(args.map(String).join(' '))
    })

    const clientApp = createSSRApp(
      defineComponent({
        render: () => h(ChatTranscript, props),
      }),
    )
    clientApp.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    clientApp.config.warnHandler = (msg) => {
      warnings.push(msg)
    }
    clientApp.mount(host)
    cleanups.push(() => {
      warnSpy.mockRestore()
      clientApp.unmount()
    })

    await nextTick()
    expect(warnings.filter((w) => /hydrat|mismatch/i.test(w))).toEqual([])
    expect(host.querySelector('.chat-transcript__markdown strong')?.textContent).toBe('Bold')
    expect(host.querySelector('.chat-transcript__markdown a')?.getAttribute('href')).toBe('/guide')
  })

  it('keeps luminous CalloutBox toggle header background transparent on hover/active with oklab chevron pill', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/prose/CalloutBox.vue'), 'utf8')
    expect(css).toMatch(
      /\.callout-box--type-luminous\s+\.callout-box__toggle:hover,\s*\.callout-box--type-luminous\s+\.callout-box__toggle:active\s*\{\s*background-color:\s*transparent;\s*\}/,
    )
    expect(css).toMatch(
      /\.callout-box--type-luminous\s+\.callout-box__toggle:hover\s+\.callout-box__chevron\s*\{\s*background-color:\s*color-mix\(in oklab,\s*var\(--akari-energy-shift\)\s*16%,\s*transparent\);\s*\}/,
    )
    expect(css).toMatch(
      /\.callout-box__toggle:hover\s*\{\s*background-color:\s*color-mix\(in oklab,/,
    )
  })
})
