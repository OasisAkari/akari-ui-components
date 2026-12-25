import { readFileSync } from 'node:fs'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'

import {
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  type AkariMessagesOverride,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import {
  CHAT_TRANSCRIPT_LOCALES,
  ChatTranscript,
  chatBubbles,
  chatButtonBubbles,
  chatSegments,
  resolveChatParticipants,
  type ChatTranscriptProps,
  type ChatTranscriptType,
} from '../../src/prose'

function renderChat(
  props: ChatTranscriptProps,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    messages?: AkariMessagesOverride
  },
): Promise<string> {
  const Root = defineComponent({
    setup() {
      if (options?.context) {
        provideUiContext(options.context)
      }
      if (options?.variants) {
        provideUiVariants(options.variants)
      }
      if (options?.messages) {
        provideUiMessages(options.messages)
      }
      return () => h(ChatTranscript, props)
    },
  })
  const app = createSSRApp(Root)
  app.component(
    'm3e-icon',
    defineComponent({
      props: { name: { type: String, default: '' } },
      setup(iconProps) {
        return () => h('span', { class: 'm3e-icon', 'data-name': iconProps.name })
      },
    }),
  )
  app.component(
    'm3e-rich-tooltip',
    defineComponent({
      setup(_, { slots }) {
        return () =>
          h('m3e-rich-tooltip', {}, [slots.subhead?.(), slots.default?.(), slots.actions?.()])
      },
    }),
  )
  return renderToString(app)
}

describe('chatBubbles (multi-participant parser)', () => {
  it('distinguishes default user and assistant roles and aliases', () => {
    expect(
      chatBubbles([
        '用户：~status',
        '机器人：All systems normal.',
        'user: thanks',
        'assistant: Happy to help!',
        'bot: Alias also maps to assistant.',
      ]),
    ).toEqual([
      { role: 'user', text: '~status' },
      { role: 'assistant', text: 'All systems normal.' },
      { role: 'user', text: 'thanks' },
      { role: 'assistant', text: 'Happy to help!' },
      { role: 'assistant', text: 'Alias also maps to assistant.' },
    ])
  })

  it('supports arbitrary custom participants and matches longer aliases first', () => {
    const participants = {
      alice: { label: 'Alice', aliases: ['A'], align: 'end' as const },
      bob: { label: 'Bob', align: 'start' as const },
      system: { label: 'System', aliases: ['sys'], align: 'start' as const },
      'assistant-pro': { label: 'Assistant Pro', align: 'start' as const },
    }
    expect(
      chatBubbles(
        [
          'A: Hello Bob!',
          'bob: Hi Alice!',
          'sys: Room created',
          'assistant-pro: Detailed response',
        ],
        [],
        participants,
      ),
    ).toEqual([
      { role: 'alice', text: 'Hello Bob!' },
      { role: 'bob', text: 'Hi Alice!' },
      { role: 'system', text: 'Room created' },
      { role: 'assistant-pro', text: 'Detailed response' },
    ])
  })

  it('keeps continuation lines with indentation and handles dividers', () => {
    expect(
      chatBubbles([
        'assistant: Items',
        '  * one',
        '    * two',
        '',
        '〰〰〰',
        'After divider',
        '〰〰〰 Monday 09:00 〰〰〰',
        '--- Joined ---',
        '-------',
        'Plain line',
      ]),
    ).toEqual([
      { role: 'assistant', text: 'Items\n  * one\n    * two' },
      { role: 'divider', text: '' },
      { role: 'assistant', text: 'After divider' },
      { role: 'divider', text: 'Monday 09:00' },
      { role: 'divider', text: 'Joined' },
      { role: 'assistant', text: '-------\nPlain line' },
    ])
  })

  it('gives explicit messages priority over log and normalizes hints & trailing images', () => {
    expect(
      chatBubbles(
        ['user: ignored'],
        [
          {
            role: 'bot',
            text: 'Result\n![Preview](a.png){natural}',
            markdown: true,
            hint: '  Single note  ',
            hints: [
              { label: 'Rule', title: 'Mode', text: 'Auto fallback.', kind: 'rule' },
              { text: '   ' },
            ],
          },
          {
            role: 'alice',
            text: '![Solo](b.png)',
            hint: { text: 'Original size', kind: 'tip' },
          },
        ],
      ),
    ).toEqual([
      {
        role: 'assistant',
        text: 'Result',
        markdown: true,
        hints: [
          { text: 'Single note' },
          { label: 'Rule', title: 'Mode', text: 'Auto fallback.', kind: 'rule' },
        ],
      },
      {
        role: 'assistant',
        text: '![Preview](a.png){natural}',
        markdown: true,
      },
      {
        role: 'alice',
        text: '![Solo](b.png)',
        hints: [{ text: 'Original size', kind: 'tip' }],
      },
    ])
  })

  it('resolves button replies and segments inline code and images', () => {
    expect(
      chatButtonBubbles({
        label: 'Show',
        reply: ['assistant: Done', '![Chart](/chart.png)'],
      }),
    ).toEqual([
      { role: 'assistant', text: 'Done' },
      { role: 'assistant', text: '![Chart](/chart.png)' },
    ])

    expect(chatSegments('Run `ls -la` ![Output](/out.png){natural} ok')).toEqual([
      { text: 'Run ' },
      { code: 'ls -la' },
      { text: ' ' },
      { image: { src: '/out.png', alt: 'Output', natural: true } },
      { text: ' ok' },
    ])

    const defaults = resolveChatParticipants()
    expect(defaults.user?.align).toBe('end')
    expect(defaults.assistant?.align).toBe('start')
  })
})

describe('ChatTranscript', () => {
  it('renders im variant with avatars, inline code, and flow/media attributes', async () => {
    const html = await renderChat({
      assistantAvatar: '/avatar.jpg',
      log: ['user: ping', 'assistant: `pong`'],
    })
    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="im"')
    expect(html).toContain('chat-transcript--type-im')
    expect(html).toContain('chat-transcript__row--user')
    expect(html).toContain('chat-transcript__row--assistant')
    expect(html).toContain('chat-transcript__row--align-end')
    expect(html).toContain('chat-transcript__row--align-start')
    expect(html).toContain('src="/avatar.jpg"')
    expect(html).toMatch(/<code[^>]*>pong<\/code>/)
    expect(html).toContain('name="person"')
  })

  it('supports minimal and terminal variants', async () => {
    for (const type of ['im', 'minimal', 'terminal'] as ChatTranscriptType[]) {
      const html = await renderChat({
        type,
        log: ['user: help', 'assistant: ok'],
      })
      expect(html).toContain(`data-type="${type}"`)
      expect(html).toContain(`chat-transcript--type-${type}`)
    }

    const minimal = await renderChat({
      type: 'minimal',
      log: ['user: What is this?', 'assistant: A minimal transcript.'],
    })
    expect(minimal).toContain('chat-transcript__speaker')
    expect(minimal).toContain('User')
    expect(minimal).toContain('Assistant')
    expect(minimal).not.toContain('chat-transcript__avatar')

    const terminal = await renderChat({
      type: 'terminal',
      caption: 'REPL session',
      log: ['user: status', 'assistant: ready'],
    })
    expect(terminal).toContain('name="terminal"')
    expect(terminal).toContain('name="chevron_right"')
    expect(terminal).toContain('assistant$')
    expect(terminal).toContain('REPL session')
    expect(terminal).not.toContain('chat-transcript__avatar')
  })

  it('renders custom multi-actor participants with labels and avatars', async () => {
    const html = await renderChat({
      participants: {
        alice: { label: 'Alice', align: 'end', icon: 'person' },
        bob: { label: 'Bob', align: 'start', avatar: '/bob.png' },
      },
      log: ['alice: Ready?', 'bob: Yes!'],
    })
    expect(html).toContain('data-role="alice"')
    expect(html).toContain('data-role="bob"')
    expect(html).toContain('Alice')
    expect(html).toContain('Bob')
    expect(html).toContain('src="/bob.png"')
  })

  it('renders sanitized Markdown during SSR via onServerPrefetch and supports custom renderMarkdown', async () => {
    const ssrHtml = await renderChat(
      {
        messages: [
          {
            role: 'assistant',
            markdown: true,
            text:
              '**Bold** <script>alert(1)</script>\n' +
              '[Evil](javascript:alert(2))\n' +
              '[Guide](/guide)\n' +
              '[Docs](https://example.com)\n' +
              '![Bad](javascript:alert(3))',
          },
        ],
      },
      { context: { resolveUrl: (href) => `/base${href}` } },
    )
    expect(ssrHtml).toContain('<strong>Bold</strong>')
    expect(ssrHtml).toContain('href="/base/guide"')
    expect(ssrHtml).toContain('href="https://example.com"')
    expect(ssrHtml).toContain('target="_blank"')
    expect(ssrHtml).toContain('rel="noreferrer noopener"')
    expect(ssrHtml).not.toContain('<script>alert(1)</script>')
    expect(ssrHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(ssrHtml).not.toContain('href="javascript:')
    expect(ssrHtml).not.toContain('src="javascript:')

    // Custom renderMarkdown prop executes synchronously in SSR.
    const customHtml = await renderChat({
      renderMarkdown: (text) => `<em class="custom-md">${text}</em>`,
      messages: [{ role: 'assistant', markdown: true, text: 'hello' }],
    })
    expect(customHtml).toContain('<em class="custom-md">hello</em>')
  })

  it('keeps embedded LinkCard compact even when global preset sets LinkCard to post', async () => {
    const html = await renderChat(
      {
        log: ['user: link please'],
        card: { title: 'Doc', url: 'https://example.com' },
      },
      { variants: { LinkCard: { type: 'post' } } },
    )
    expect(html).toContain('data-type="compact"')
    expect(html).not.toContain('link-card--type-post')

    const explicitPost = await renderChat(
      {
        log: ['user: post please'],
        card: { title: 'Article', type: 'post' },
      },
      { variants: { LinkCard: { type: 'compact' } } },
    )
    expect(explicitPost).toContain('link-card--type-post')
  })

  it('supports Component participant icons and #avatar slot override', async () => {
    const CustomBadge = defineComponent({
      render() {
        return h('span', { class: 'custom-participant-icon' }, '★')
      },
    })
    const iconHtml = await renderChat({
      participants: {
        guide: { label: 'Guide', align: 'start', icon: CustomBadge },
      },
      log: ['guide: Welcome!'],
    })
    expect(iconHtml).toContain('class="custom-participant-icon"')

    const Root = defineComponent({
      setup() {
        return () =>
          h(
            ChatTranscript,
            { log: ['assistant: hello'] },
            {
              avatar: ({ role }: { role: string }) =>
                h('span', { class: 'slot-avatar' }, role),
            },
          )
      },
    })
    const slotHtml = await renderToString(createSSRApp(Root))
    expect(slotHtml).toContain('<span class="slot-avatar"')
    expect(slotHtml).toContain('>assistant</span>')
  })

  it('keeps shorthand log as plain text without markdown parsing', async () => {
    const html = await renderChat({
      log: ['assistant: **bold** [link](https://example.com)'],
    })
    expect(html).toContain('**bold**')
    expect(html).not.toContain('<strong>')
  })

  it('renders buttons only after start-aligned tail message, dividers, card, hints, and imageWidth', async () => {
    const html = await renderChat({
      imageWidth: 320,
      log: [
        'user: inspect',
        '--- Later ---',
        'assistant: Result ![Diagram](/d.png)',
      ],
      buttons: [{ label: 'Expand', reply: 'assistant: Hidden until click' }],
      card: {
        title: 'Reference',
        description: 'Linked resource',
        url: 'https://example.com/ref',
      },
    })
    expect(html).toContain('chat-transcript--fixed-image-width')
    expect(html).toContain('--chat-transcript-image-width:320px')
    expect(html).toContain('role="separator"')
    expect(html).toContain('Later')
    expect(html).toContain('chat-transcript__buttons')
    expect(html).toContain('Expand')
    expect(html).not.toContain('Hidden until click')
    expect(html).toContain('link-card')
    expect(html).toContain('Reference')

    const userTail = await renderChat({
      log: ['user: hello'],
      buttons: [{ label: 'Nope' }],
    })
    expect(userTail).not.toContain('chat-transcript__buttons')

    const hinted = await renderChat({
      messages: [
        { role: 'user', text: 'hi', hint: 'User hint' },
        { role: 'assistant', text: 'hey', hints: [{ label: 'Tip', text: 'Reply hint', kind: 'tip' }] },
      ],
    })
    expect(hinted).toContain('chat-transcript__hints--end')
    expect(hinted).toContain('chat-transcript__hints--start')
    expect(hinted).toContain('User hint')
    expect(hinted).toContain('Reply hint')
  })

  it('aligns DocHint position and expandDirection by bubble alignment in im mode only', async () => {
    const messages = [
      { role: 'user', text: 'hi', hint: 'User hint' },
      { role: 'assistant', text: 'hey', hint: 'Reply hint' },
    ]

    const imHtml = await renderChat({ type: 'im', messages })
    const imEndSlice = imHtml.slice(
      imHtml.indexOf('chat-transcript__hints--end'),
      imHtml.indexOf('chat-transcript__row--assistant'),
    )
    const imStartSlice = imHtml.slice(imHtml.indexOf('chat-transcript__hints--start'))
    expect(imEndSlice).toContain('doc-hint--align-end')
    expect(imEndSlice).toContain('position="above-after"')
    expect(imStartSlice).not.toContain('doc-hint--align-end')
    expect(imStartSlice).toContain('position="above-before"')

    for (const type of ['minimal', 'terminal'] as const) {
      const html = await renderChat({ type, messages })
      expect(html).not.toContain('doc-hint--align-end')
      expect(html).not.toContain('position="above-after"')
      expect(html).not.toContain('position="above-before"')
      expect(html.match(/position="above"/g)?.length).toBe(2)
    }
  })

  it('resolves variant via 4-tier priority and supports 6 locales + overrides', async () => {
    const fromPreset = await renderChat(
      { log: ['assistant: hi'] },
      { variants: { ChatTranscript: { type: 'minimal' } } },
    )
    expect(fromPreset).toContain('data-type="minimal"')

    const fromPage = await renderChat(
      { log: ['assistant: hi'] },
      {
        variants: { ChatTranscript: { type: 'minimal' } },
        context: { pageVariants: { ChatTranscript: { type: 'terminal' } } },
      },
    )
    expect(fromPage).toContain('data-type="terminal"')

    const fromProp = await renderChat(
      { log: ['assistant: hi'], type: 'im' },
      {
        variants: { ChatTranscript: { type: 'minimal' } },
        context: { pageVariants: { ChatTranscript: { type: 'terminal' } } },
      },
    )
    expect(fromProp).toContain('data-type="im"')

    const expectedLabels: Record<string, string> = {
      en: 'Conversation transcript',
      zh: '对话记录',
      ja: '会話ログ',
      ko: '대화 기록',
      fr: 'Transcription de conversation',
      ar: 'نص المحادثة',
      xx: 'Conversation transcript',
    }
    for (const [lang, label] of Object.entries(expectedLabels)) {
      const html = await renderChat({ log: ['assistant: hi'] }, { context: { lang } })
      expect(html).toContain(`aria-label="${label}"`)
    }

    const overridden = await renderChat(
      { log: ['assistant: hi'] },
      {
        context: { lang: 'en' },
        messages: { chat: { label: 'Custom log' } },
      },
    )
    expect(overridden).toContain('aria-label="Custom log"')
    expect(Object.keys(CHAT_TRANSCRIPT_LOCALES)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])
  })

  it('marks chat-transcript root as managed media for lazy-media opt-out', async () => {
    const html = await renderChat({
      assistantAvatar: '/avatar.jpg',
      log: ['assistant: hi'],
    })
    expect(html).toMatch(/<section[^>]*class="chat-transcript\b[^"]*"[^>]*data-akari-media="managed"/)
  })

  it('resets margin and border-radius on avatar images including #avatar slot content', () => {
    const source = readFileSync(
      new URL('../../src/prose/ChatTranscript.vue', import.meta.url),
      'utf-8',
    )
    const rule = source.match(
      /\.chat-transcript__avatar img,\s*\.chat-transcript__avatar :deep\(img\)\s*\{([^}]*)\}/,
    )
    expect(rule).not.toBeNull()
    const body = rule?.[1] ?? ''
    expect(body).toContain('margin: 0;')
    expect(body).toContain('border-radius: 0;')
  })

  it('supports luminous variant sharing IM alignment and luminous LinkCard surface', async () => {
    const html = await renderChat({
      type: 'luminous',
      messages: [
        { role: 'user', text: 'hi', hint: 'User hint' },
        { role: 'assistant', text: 'hey', hint: 'Reply hint' },
      ],
      card: {
        title: 'Energy Card',
        url: 'https://example.com/energy',
      },
    })
    expect(html).toContain('data-type="luminous"')
    expect(html).toContain('data-akari-energy')
    expect(html).toContain('chat-transcript__avatar')
    expect(html).toContain('position="above-after"')
    expect(html).toContain('position="above-before"')
    expect(html).toContain('data-surface="luminous"')
    expect(html).toContain('data-akari-energy-surface')
    expect(html).toContain('data-akari-lit="custom"')

    // Image-only bubble omits energy-surface and lit attributes so corners stay transparent
    const imageHtml = await renderChat({
      type: 'luminous',
      messages: [
        { role: 'user', text: 'look' },
        { role: 'assistant', text: '![Preview](/shot.png)' },
      ],
    })
    const imgBubbleMatch = imageHtml.match(/<div[^>]*chat-transcript__bubble--image[^>]*>/)
    expect(imgBubbleMatch).not.toBeNull()
    expect(imgBubbleMatch![0]).not.toContain('data-akari-energy-surface')
    expect(imgBubbleMatch![0]).not.toContain('data-akari-lit')

    // Static CSS checks: image bubbles guarded with :not(.chat-transcript__bubble--image) and luminous button avoids gradient-to-solid snap
    const source = readFileSync(
      new URL('../../src/prose/ChatTranscript.vue', import.meta.url),
      'utf-8',
    )
    expect(source).toContain(':not(.chat-transcript__bubble--image)')
    expect(source).toMatch(
      /\.chat-transcript--type-luminous\s+\.chat-transcript__button\s*\{[^}]*background-color:/s,
    )
    expect(source).not.toMatch(
      /\.chat-transcript--type-luminous\s+\.chat-transcript__button\s*\{[^}]*background:\s*linear-gradient/s,
    )
    expect(source).toMatch(
      /\.chat-transcript--type-luminous\s+\.chat-transcript__button::before\s*\{[^}]*opacity:\s*0;/s,
    )
    expect(source).not.toMatch(/\.chat-transcript__button:hover:not\(:disabled\)[^}]*background:\s/s)
  })
})
