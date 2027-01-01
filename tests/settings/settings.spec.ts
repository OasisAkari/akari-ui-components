// @vitest-environment happy-dom
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { provideUiContext, provideUiVariants, type AkariVariantMap } from '../../src/core'
import {
  DEFAULT_SETTINGS,
  NESTED_THEME_SYNC_ATTR,
  NIGHT_ENDS_AT,
  NIGHT_STARTS_AFTER,
  SETTINGS_LOCALES,
  ThemeSettingsPanel,
  applySchemeBeforePaint,
  isNightHour,
  mergeSettings,
  nextScheme,
  normalizeSettings,
  parseStoredSettings,
  readStoredSettings,
  resolveScheme,
  schemeScript,
  syncNestedThemeSchemes,
  systemScheme,
  usesClock,
  writeStoredSettings,
  type AkariThemeSettings,
} from '../../src/settings'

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

afterEach(() => {
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('settings pure helpers', () => {
  it('normalizes valid and invalid values and lowercases hex colors', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(
      normalizeSettings({
        color: '#ABCDEF',
        variant: 'expressive',
        scheme: 'dark',
        contrast: 'high',
        motion: 'standard',
        direction: 'rtl',
        textSize: '24px',
      }),
    ).toEqual({
      color: '#abcdef',
      variant: 'expressive',
      scheme: 'dark',
      contrast: 'high',
      motion: 'standard',
      direction: 'rtl',
      textSize: '24px',
    })

    expect(
      normalizeSettings({
        color: 'red',
        variant: 'unknown',
        scheme: 'sunset',
        contrast: 'ultra',
        motion: 'warp',
        direction: 'diagonal',
        textSize: '99px',
      }),
    ).toEqual(DEFAULT_SETTINGS)
  })

  it('merges, parses, reads, and writes storage defensively', () => {
    const base = mergeSettings(DEFAULT_SETTINGS, { variant: 'vibrant', textSize: '32px' })
    expect(base.variant).toBe('vibrant')
    expect(base.textSize).toBe('32px')
    expect(base.color).toBe(DEFAULT_SETTINGS.color)

    expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseStoredSettings('{bad-json')).toEqual(DEFAULT_SETTINGS)
    expect(parseStoredSettings(JSON.stringify({ scheme: 'time' })).scheme).toBe('time')

    const map = new Map<string, string>()
    const mem = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v)
      },
    }
    writeStoredSettings(mem, 'akari-test', base)
    expect(readStoredSettings(mem, 'akari-test')).toEqual(base)
    expect(readStoredSettings(undefined, 'akari-test')).toEqual(DEFAULT_SETTINGS)
    expect(() => writeStoredSettings(undefined, 'akari-test', base)).not.toThrow()

    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(readStoredSettings(broken, 'k')).toEqual(DEFAULT_SETTINGS)
    expect(() => writeStoredSettings(broken, 'k', base)).not.toThrow()
  })
})

describe('scheme pure helpers', () => {
  it('evaluates night hours, system scheme, clock usage, resolution, and cycle order', () => {
    expect(NIGHT_ENDS_AT).toBe(7)
    expect(NIGHT_STARTS_AFTER).toBe(18)
    expect(isNightHour(6)).toBe(true)
    expect(isNightHour(7)).toBe(false)
    expect(isNightHour(18)).toBe(false)
    expect(isNightHour(19)).toBe(true)

    expect(systemScheme((q) => q.includes('dark'))).toBe('dark')
    expect(systemScheme((q) => q.includes('light'))).toBe('light')
    expect(systemScheme(() => false)).toBeNull()

    expect(usesClock('time', 'light')).toBe(true)
    expect(usesClock('auto', null)).toBe(true)
    expect(usesClock('auto', 'light')).toBe(false)
    expect(usesClock('dark', null)).toBe(false)

    expect(resolveScheme('light', 'dark', 2)).toBe('light')
    expect(resolveScheme('dark', 'light', 12)).toBe('dark')
    expect(resolveScheme('auto', 'dark', 12)).toBe('dark')
    expect(resolveScheme('auto', null, 2)).toBe('dark')
    expect(resolveScheme('auto', null, 12)).toBe('light')
    expect(resolveScheme('time', 'light', 22)).toBe('dark')
    expect(resolveScheme('time', 'dark', 10)).toBe('light')

    expect(nextScheme('auto')).toBe('light')
    expect(nextScheme('light')).toBe('dark')
    expect(nextScheme('dark')).toBe('time')
    expect(nextScheme('time')).toBe('auto')
  })

  it('executes applySchemeBeforePaint and serialized schemeScript accurately', () => {
    localStorage.setItem('akari-scheme-key', JSON.stringify({ scheme: 'dark' }))
    applySchemeBeforePaint('akari-scheme-key', 'light', NIGHT_ENDS_AT, NIGHT_STARTS_AFTER)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')

    localStorage.setItem('akari-scheme-key', JSON.stringify({ scheme: 'light' }))
    const script = schemeScript('akari-scheme-key', 'dark')
    expect(script).toContain('akari-scheme-key')
    // eslint-disable-next-line no-new-func
    new Function(script)()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('syncs unpinned nested m3e-theme elements and preserves explicitly pinned schemes', () => {
    expect(NESTED_THEME_SYNC_ATTR).toBe('data-akari-sync-scheme')
    expect(syncNestedThemeSchemes(null, 'dark')).toEqual([])
    expect(syncNestedThemeSchemes(undefined, 'light')).toEqual([])

    const container = document.createElement('div')
    const unattributed = document.createElement('m3e-theme')
    const autoTheme = document.createElement('m3e-theme')
    autoTheme.setAttribute('scheme', 'auto')
    const pinnedLight = document.createElement('m3e-theme')
    pinnedLight.setAttribute('scheme', 'light')
    const pinnedDark = document.createElement('m3e-theme')
    pinnedDark.setAttribute('scheme', 'dark')
    container.append(unattributed, autoTheme, pinnedLight, pinnedDark)

    expect(syncNestedThemeSchemes(container, null)).toEqual([])
    expect(unattributed.hasAttribute('scheme')).toBe(false)

    const first = syncNestedThemeSchemes(container, 'dark')
    expect(first).toEqual([unattributed, autoTheme])
    expect(unattributed.getAttribute('scheme')).toBe('dark')
    expect(unattributed.hasAttribute(NESTED_THEME_SYNC_ATTR)).toBe(true)
    expect(autoTheme.getAttribute('scheme')).toBe('dark')
    expect(autoTheme.hasAttribute(NESTED_THEME_SYNC_ATTR)).toBe(true)
    expect(pinnedLight.getAttribute('scheme')).toBe('light')
    expect(pinnedLight.hasAttribute(NESTED_THEME_SYNC_ATTR)).toBe(false)
    expect(pinnedDark.getAttribute('scheme')).toBe('dark')
    expect(pinnedDark.hasAttribute(NESTED_THEME_SYNC_ATTR)).toBe(false)

    // Re-syncing the same scheme skips redundant attribute writes
    const setAttrSpy = vi.spyOn(unattributed, 'setAttribute')
    expect(syncNestedThemeSchemes(container, 'dark')).toEqual([unattributed, autoTheme])
    expect(setAttrSpy).not.toHaveBeenCalled()
    setAttrSpy.mockRestore()

    // Flipping scheme updates previously managed elements without touching pinned ones
    const second = syncNestedThemeSchemes(container, 'light')
    expect(second).toEqual([unattributed, autoTheme])
    expect(unattributed.getAttribute('scheme')).toBe('light')
    expect(autoTheme.getAttribute('scheme')).toBe('light')
    expect(pinnedLight.getAttribute('scheme')).toBe('light')
    expect(pinnedDark.getAttribute('scheme')).toBe('dark')
  })
})

describe('ThemeSettingsPanel', () => {
  it('renders all 6 sections across all 6 locales in SSR and supports custom sections/labels/idPrefix', async () => {
    expect(Object.keys(SETTINGS_LOCALES)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])

    for (const [lang, messages] of Object.entries(SETTINGS_LOCALES)) {
      if (!messages) throw new Error(`Missing locale bundle: ${lang}`)
      const html = await renderToString(
        createSSRApp(
          defineComponent({
            setup() {
              provideUiContext({ lang })
              return () =>
                h(
                  defineComponent({
                    render: () => h(ThemeSettingsPanel, { modelValue: DEFAULT_SETTINGS }),
                  }),
                )
            },
          }),
        ),
      )
      expect(html).toContain(messages.color)
      expect(html).toContain(messages.variant)
      expect(html).toContain(messages.contrast)
      expect(html).toContain(messages.motion)
      expect(html).toContain(messages.direction)
      expect(html).toContain(messages.textSize)
    }

    const custom = await renderToString(
      createSSRApp(
        defineComponent({
          render: () =>
            h(ThemeSettingsPanel, {
              modelValue: DEFAULT_SETTINGS,
              sections: ['color', 'motion'],
              labels: { color: 'Accent' },
              idPrefix: 'prefs',
            }),
        }),
      ),
    )
    expect(custom).toContain('id="prefs-color"')
    expect(custom).toContain('Accent')
    expect(custom).toContain('id="prefs-motion"')
    expect(custom).not.toContain('id="prefs-variant"')
  })

  it('emits normalized updates across all 6 sections, rejects invalid hex, and guards empty variant chip set', async () => {
    const emitted: AkariThemeSettings[] = []
    const changes: Array<[string, unknown]> = []

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render: () =>
          h(ThemeSettingsPanel, {
            modelValue: { ...DEFAULT_SETTINGS, variant: 'vibrant' },
            'onUpdate:modelValue': (val: AkariThemeSettings) => emitted.push(val),
            onChange: (key: string, val: unknown) => changes.push([key, val]),
          }),
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(host)

    // Color valid & invalid
    const colorInput = host.querySelector<HTMLInputElement>('input[type="color"]')!
    Object.defineProperty(colorInput, 'value', { value: '#1234AB', configurable: true })
    colorInput.dispatchEvent(new Event('change'))
    expect(emitted.at(-1)?.color).toBe('#1234ab')
    expect(changes.at(-1)).toEqual(['color', '#1234ab'])

    const countBeforeInvalid = emitted.length
    Object.defineProperty(colorInput, 'value', { value: 'not-hex', configurable: true })
    colorInput.dispatchEvent(new Event('change'))
    expect(emitted.length).toBe(countBeforeInvalid)

    // Variant valid & empty guard
    const chipSet = host.querySelector('m3e-filter-chip-set') as HTMLElement
    const setControlValue = (el: HTMLElement, val: string | null) => {
      Object.defineProperty(el, 'value', { value: val, configurable: true })
    }
    setControlValue(chipSet, 'expressive')
    chipSet.dispatchEvent(new Event('change'))
    expect(emitted.at(-1)?.variant).toBe('expressive')

    const chips = [...chipSet.querySelectorAll('m3e-filter-chip')] as Array<
      HTMLElement & { selected: boolean; value: string }
    >
    for (const c of chips) c.selected = false
    setControlValue(chipSet, null)
    chipSet.dispatchEvent(new Event('change'))
    await nextTick()
    const restored = chips.find((c) => c.value === 'vibrant')
    expect(restored?.selected).toBe(true)

    // Segmented buttons: contrast, motion, direction, textSize
    const segs = [...host.querySelectorAll('m3e-segmented-button')] as HTMLElement[]
    expect(segs).toHaveLength(4)
    const cases: Array<[number, string, keyof AkariThemeSettings]> = [
      [0, 'high', 'contrast'],
      [1, 'standard', 'motion'],
      [2, 'rtl', 'direction'],
      [3, '32px', 'textSize'],
    ]
    for (const [idx, val, key] of cases) {
      setControlValue(segs[idx]!, val)
      segs[idx]!.dispatchEvent(new Event('change'))
      expect(emitted.at(-1)?.[key]).toBe(val)
      expect(changes.at(-1)).toEqual([key, val])
    }

    app.unmount()
    host.remove()
  })

  it('resolves surface via 4-tier useUiVariant and toggles luminous energy attrs reactively', async () => {
    const preset = ref<AkariVariantMap>({})
    const pageVariants = ref<AkariVariantMap>({})
    const explicitSurface = ref<'default' | 'luminous' | undefined>(undefined)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext(() => ({ pageVariants: pageVariants.value }))
          provideUiVariants(preset)
          return () =>
            h(ThemeSettingsPanel, {
              modelValue: DEFAULT_SETTINGS,
              surface: explicitSurface.value,
            })
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(host)

    const root = host.querySelector('.akari-settings')!
    // Default tier
    expect(root.getAttribute('data-surface')).toBe('default')
    expect(root.hasAttribute('data-akari-energy')).toBe(false)
    expect(root.hasAttribute('data-akari-energy-m3e')).toBe(false)

    // Preset tier (future-era)
    preset.value = { ThemeSettingsPanel: { surface: 'luminous' } }
    await nextTick()
    expect(root.getAttribute('data-surface')).toBe('luminous')
    expect(root.hasAttribute('data-akari-energy')).toBe(true)
    expect(root.hasAttribute('data-akari-energy-m3e')).toBe(true)

    // Page variant overrides preset
    pageVariants.value = { ThemeSettingsPanel: { surface: 'default' } }
    await nextTick()
    expect(root.getAttribute('data-surface')).toBe('default')
    expect(root.hasAttribute('data-akari-energy')).toBe(false)
    expect(root.hasAttribute('data-akari-energy-m3e')).toBe(false)

    // Explicit prop overrides page & preset
    explicitSurface.value = 'luminous'
    await nextTick()
    expect(root.getAttribute('data-surface')).toBe('luminous')
    expect(root.hasAttribute('data-akari-energy')).toBe(true)
    expect(root.hasAttribute('data-akari-energy-m3e')).toBe(true)

    // Switching back to non-luminous preset clears energy attrs cleanly
    explicitSurface.value = undefined
    pageVariants.value = {}
    preset.value = {}
    await nextTick()
    expect(root.getAttribute('data-surface')).toBe('default')
    expect(root.hasAttribute('data-akari-energy')).toBe(false)
    expect(root.hasAttribute('data-akari-energy-m3e')).toBe(false)

    app.unmount()
    host.remove()
  })
})
