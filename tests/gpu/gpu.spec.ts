import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import {
  AKARI_GPU_KEY,
  nextLayoutFrame,
  provideGpuTier,
  useGpuTier,
  whenHostReady,
} from '../../src/core'
import {
  configureGpuDetector,
  detectGpuTier,
  getGpuTier,
  hasUsableGpu,
  probeGpuEnvironment,
  resetGpuTierCache,
  type GpuProbeSnapshot,
} from '../../src/gpu'

type GpuStub = {
  renderer: string
  vendor?: string
  userAgent?: string
  navVendor?: string
  webgpu?: boolean
  webgl1?: boolean
  webgl2?: boolean
}

function stubBrowser({
  renderer,
  vendor = 'Google Inc. (Intel)',
  userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36',
  navVendor = 'Google Inc.',
  webgpu = false,
  webgl1 = true,
  webgl2 = true,
}: GpuStub) {
  const loseContext = vi.fn()
  const debugInfo = { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 }
  const gl = {
    VENDOR: 0x1f00,
    RENDERER: 0x1f01,
    getExtension: (name: string) => {
      if (name === 'WEBGL_debug_renderer_info') return debugInfo
      if (name === 'WEBGL_lose_context') return { loseContext }
      return null
    },
    getParameter: (param: number) => {
      if (param === 0x1f00 || param === 0x9245) return vendor
      return renderer
    },
  }
  const getContext = vi.fn((type: string) => {
    if (type === 'webgl') return webgl1 ? gl : null
    if (type === 'webgl2') return webgl2 ? gl : null
    return null
  })
  const canvas = { getContext }
  const createElement = vi.fn(() => canvas)
  const dataset: Record<string, string> = {}
  const attributes = new Set<string>()
  const listeners = new Map<string, Set<() => void>>()

  const doc = {
    documentElement: {
      dataset,
      hasAttribute: (name: string) => attributes.has(name),
      setAttribute: (name: string, value: string) => {
        attributes.add(name)
        if (name.startsWith('data-')) {
          const key = name.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
          dataset[key] = value
        }
      },
    },
    createElement,
  }

  const win = {
    WebGLRenderingContext: webgl1 ? {} : undefined,
    WebGL2RenderingContext: webgl2 ? {} : undefined,
    navigator: { userAgent, vendor: navVendor },
    addEventListener: (name: string, cb: () => void) => {
      let set = listeners.get(name)
      if (!set) {
        set = new Set()
        listeners.set(name, set)
      }
      set.add(cb)
    },
    removeEventListener: (name: string, cb: () => void) => {
      listeners.get(name)?.delete(cb)
    },
    dispatchEvent: (name: string) => {
      const set = listeners.get(name)
      if (!set) return
      for (const cb of Array.from(set)) {
        cb()
      }
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }

  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', win)
  vi.stubGlobal('navigator', {
    userAgent,
    vendor: navVendor,
    gpu: webgpu ? { requestAdapter: async () => ({}) } : undefined,
  })

  return { doc, win, dataset, attributes, createElement, getContext, loseContext }
}

async function tierOf(stub: GpuStub) {
  stubBrowser(stub)
  const result = await detectGpuTier({ undecided: 'BAD' })
  return { tier: result.tier, reason: result.reason }
}

describe('detectGpuTier classification', () => {
  beforeEach(() => {
    resetGpuTierCache()
    configureGpuDetector({
      datasetKey: 'akariGpuTier',
      forceTier: null,
      warnOnBad: true,
      rules: undefined,
      probe: undefined,
      onDetected: undefined,
      undecided: 'BAD',
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('rates Panther Lake Arc B390 (ANGLE + PCI id) as GOOD', async () => {
    await expect(
      tierOf({
        renderer:
          'ANGLE (Intel, Intel(R) Arc(TM) B390 GPU (0x0000B080) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Good Intel Xe3 GPU (Panther Lake)' })
  })

  it('rates a de-branded Panther Lake iGPU (plain Intel Graphics + PCI id) as GOOD', async () => {
    await expect(
      tierOf({
        renderer:
          'ANGLE (Intel, Intel(R) Graphics (0x0000B0A0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Good Intel Xe3 GPU (Panther Lake)' })
  })

  it("rates Mesa's Panther Lake renderer string as GOOD", async () => {
    await expect(tierOf({ renderer: 'Mesa Intel(R) Graphics (PTL)' })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Good Intel Xe3 GPU (Panther Lake)',
    })
  })

  it('rates Lunar Lake Xe2 as GOOD', async () => {
    await expect(
      tierOf({
        renderer: 'ANGLE (Intel, Intel(R) Arc(TM) 140V Graphics (LNL), D3D11)',
      }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Good Intel Xe2 GPU (Lunar/Meteor Lake)' })
  })

  it('keeps old Intel UHD graphics on BAD', async () => {
    await expect(
      tierOf({
        renderer:
          'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      }),
    ).resolves.toEqual({ tier: 'BAD', reason: 'Old or low-performance Intel GPU' })
  })

  it('rates Mali-G925 Immortalis as GOOD', async () => {
    await expect(
      tierOf({ renderer: 'ANGLE (ARM, Mali-G925-Immortalis MC12, OpenGL ES 3.2)', vendor: 'ARM' }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Good Mali/Immortalis GPU' })
  })

  it('rates Mali-G78 as GOOD', async () => {
    await expect(
      tierOf({ renderer: 'ANGLE (ARM, Mali-G78 MP20, OpenGL ES 3.2)', vendor: 'ARM' }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Decent Mali GPU' })
  })

  it('rejects software renderers', async () => {
    await expect(
      tierOf({
        renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)',
      }),
    ).resolves.toEqual({ tier: 'BAD', reason: 'Software renderer' })
  })

  it('falls back to WebGPU support for unknown GPUs', async () => {
    await expect(tierOf({ renderer: 'Some Unknown GPU', webgpu: true })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Supporting WebGPU',
    })
  })

  it('returns the undecided fallback when nothing matches', async () => {
    await expect(tierOf({ renderer: 'Some Unknown GPU' })).resolves.toEqual({
      tier: 'BAD',
      reason: 'Unknown device, forcing to be BAD',
    })
  })

  it('handles WebGL1/2 absence, Quest headsets, Apple Safari versions, Adreno, Xclipse, and PowerVR', async () => {
    await expect(tierOf({ renderer: 'NVIDIA RTX', webgl1: false, webgl2: false })).resolves.toEqual({
      tier: 'BAD',
      reason: 'Not supporting WebGL',
    })
    await expect(tierOf({ renderer: 'NVIDIA RTX', webgl2: false })).resolves.toEqual({
      tier: 'BAD',
      reason: 'Not supporting WebGL 2.0',
    })
    await expect(tierOf({ renderer: 'Adreno', userAgent: 'Mozilla Quest 3' })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Meta Quest 3/3s',
    })
    await expect(tierOf({ renderer: 'Adreno', userAgent: 'Mozilla Quest 2' })).resolves.toEqual({
      tier: 'BAD',
      reason: 'Meta Quest 2',
    })
    await expect(tierOf({ renderer: 'Adreno', userAgent: 'Mozilla (Quest)' })).resolves.toEqual({
      tier: 'BAD',
      reason: 'Meta Quest 1',
    })
    await expect(
      tierOf({
        renderer: 'Apple GPU',
        navVendor: 'Apple Computer, Inc.',
        userAgent: 'Mozilla/5.0 Version/15.6 Safari/605.1.15',
      }),
    ).resolves.toEqual({ tier: 'BAD', reason: 'Old or non-updated Apple device' })
    await expect(
      tierOf({
        renderer: 'Apple M3',
        navVendor: 'Apple Computer, Inc.',
        userAgent: 'Mozilla/5.0 Version/18.0 Safari/605.1.15',
      }),
    ).resolves.toEqual({ tier: 'GOOD', reason: 'Apple device' })
    await expect(tierOf({ renderer: 'Adreno (TM) 750' })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Adreno GPU',
    })
    await expect(tierOf({ renderer: 'Samsung Xclipse 940' })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Samsung Xclipse GPU',
    })
    await expect(tierOf({ renderer: 'PowerVR DXT-48-1536' })).resolves.toEqual({
      tier: 'GOOD',
      reason: 'Good PowerVR GPU',
    })
  })

  it('runs custom rules before built-in rules (first non-null wins)', async () => {
    stubBrowser({ renderer: 'SwiftShader Device' })
    const result = await detectGpuTier({
      rules: [
        () => null,
        async (snap: GpuProbeSnapshot) =>
          snap.renderer.includes('SwiftShader') ? { tier: 'GOOD', reason: 'Custom override' } : null,
        () => ({ tier: 'BAD', reason: 'Should not run' }),
      ],
    })
    expect(result.tier).toBe('GOOD')
    expect(result.reason).toBe('Custom override')
  })

  it('allocates at most one canvas when WebGL2 succeeds and loses context immediately', () => {
    const env = stubBrowser({ renderer: 'NVIDIA GeForce RTX 4090' })
    const snapshot = probeGpuEnvironment()
    expect(snapshot.webgl1).toBe(true)
    expect(snapshot.webgl2).toBe(true)
    expect(snapshot.renderer).toBe('NVIDIA GeForce RTX 4090')
    expect(env.createElement).toHaveBeenCalledTimes(1)
    expect(env.getContext).toHaveBeenCalledTimes(1)
    expect(env.getContext).toHaveBeenCalledWith('webgl2', { failIfMajorPerformanceCaveat: true })
    expect(env.loseContext).toHaveBeenCalledTimes(1)
  })
})

describe('gpu tier service', () => {
  beforeEach(() => {
    resetGpuTierCache()
    configureGpuDetector({
      datasetKey: 'akariGpuTier',
      forceTier: null,
      warnOnBad: true,
      rules: undefined,
      probe: undefined,
      onDetected: undefined,
      undecided: 'BAD',
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('caches detected tier, writes dataset, and warns for BAD devices', async () => {
    const { dataset } = stubBrowser({ renderer: 'SwiftShader Device' })
    const probe = vi.fn<() => GpuProbeSnapshot>(() => ({
      webgl1: true,
      webgl2: true,
      vendor: 'Google',
      renderer: 'SwiftShader Device',
      userAgent: 'Test',
      isSafari: false,
      safariMajorVersion: 0,
      checkWebGpu: async () => false,
    }))
    const onDetected = vi.fn()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    configureGpuDetector({ probe, onDetected })

    const first = await getGpuTier()
    const usable = await hasUsableGpu()

    expect(first.tier).toBe('BAD')
    expect(first.reason).toBe('Software renderer')
    expect(usable).toBe(false)
    expect(dataset.akariGpuTier).toBe('bad')
    expect(probe).toHaveBeenCalledTimes(1)
    expect(onDetected).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(
      '[akari] No usable GPU detected (Software renderer); expensive WebGL effects are disabled.',
    )
  })

  it('keeps WebGL enabled when detection throws', async () => {
    stubBrowser({ renderer: 'Unknown' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    configureGpuDetector({
      probe: () => {
        throw new Error('GPU detection unavailable')
      },
    })

    await expect(hasUsableGpu()).resolves.toBe(true)
    expect(warn).toHaveBeenCalledWith(
      '[akari] GPU detection failed, keeping WebGL enabled.',
      expect.any(Error),
    )
  })

  it('supports forceTier and skips probing', async () => {
    const { dataset } = stubBrowser({ renderer: 'SwiftShader Device' })
    const probe = vi.fn<() => GpuProbeSnapshot>()
    configureGpuDetector({ probe, forceTier: 'GOOD', datasetKey: 'customGpu' })

    const result = await getGpuTier()
    expect(result).toEqual({ tier: 'GOOD', reason: 'Forced by configuration' })
    expect(dataset.customGpu).toBe('good')
    expect(probe).not.toHaveBeenCalled()
  })

  it('disables DOM dataset mutation when datasetKey is false', async () => {
    const { dataset } = stubBrowser({ renderer: 'NVIDIA GeForce RTX 4090' })
    configureGpuDetector({ datasetKey: false })

    const result = await getGpuTier()
    expect(result.tier).toBe('GOOD')
    expect(dataset).toEqual({})
  })

  it('does not cache SSR results across requests', async () => {
    vi.stubGlobal('window', undefined)
    vi.stubGlobal('document', undefined)

    const ssr = await getGpuTier()
    expect(ssr).toEqual({ tier: 'BAD', reason: 'SSR environment' })

    stubBrowser({ renderer: 'NVIDIA GeForce RTX 4090' })
    const browser = await getGpuTier()
    expect(browser.tier).toBe('GOOD')
    expect(browser.reason).toBe('NVIDIA/AMD graphics')
  })

  it('flags software renderer when failIfMajorPerformanceCaveat rejects WebGL context', async () => {
    const loseContext = vi.fn()
    const debugInfo = { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 }
    const gl = {
      VENDOR: 0x1f00,
      RENDERER: 0x1f01,
      getExtension: (name: string) => {
        if (name === 'WEBGL_debug_renderer_info') return debugInfo
        if (name === 'WEBGL_lose_context') return { loseContext }
        return null
      },
      getParameter: (param: number) =>
        param === 0x1f00 || param === 0x9245
          ? 'Google Inc. (Masked)'
          : 'ANGLE (Masked Renderer)',
    }
    const getContext = vi.fn((type: string, attrs?: WebGLContextAttributes) => {
      if (attrs?.failIfMajorPerformanceCaveat) return null
      return type === 'webgl2' ? gl : null
    })
    const createElement = vi.fn(() => ({ getContext }))
    const dataset: Record<string, string> = {}

    vi.stubGlobal('document', { documentElement: { dataset }, createElement })
    vi.stubGlobal('window', {
      WebGLRenderingContext: {},
      WebGL2RenderingContext: {},
      navigator: { userAgent: 'Chrome/140.0.0.0', vendor: 'Google Inc.' },
    })
    vi.stubGlobal('navigator', { userAgent: 'Chrome/140.0.0.0', vendor: 'Google Inc.' })

    const snapshot = probeGpuEnvironment()
    expect(snapshot.webgl1).toBe(true)
    expect(snapshot.webgl2).toBe(true)
    expect(snapshot.hardwareAccelerated).toBe(false)
    expect(snapshot.vendor).toBe('Google Inc. (Masked)')
    expect(snapshot.renderer).toBe('ANGLE (Masked Renderer)')
    expect(loseContext).toHaveBeenCalledTimes(1)

    const result = await detectGpuTier({ undecided: 'GOOD' })
    expect(result.tier).toBe('BAD')
    expect(result.reason).toContain('major performance caveat')
    expect(result.vendor).toBe('Google Inc. (Masked)')
    expect(result.renderer).toBe('ANGLE (Masked Renderer)')
  })

  it.each([
    'Microsoft WARP',
    'softpipe',
    'Apple Software Renderer',
    'Mesa OffScreen',
  ])('classifies expanded software renderer "%s" as BAD', async (renderer) => {
    const result = await tierOf({ renderer })
    expect(result.tier).toBe('BAD')
    expect(result.reason).toBe('Software renderer')
  })
})

describe('core host lifecycle and Vue GPU state', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    resetGpuTierCache()
  })

  it('whenHostReady resolves immediately if attribute is set, on event, or on timeout', async () => {
    const env = stubBrowser({ renderer: 'NVIDIA' })

    // Already ready via attribute
    env.attributes.add('data-akari-ready')
    await expect(whenHostReady({ timeoutMs: 50 })).resolves.toBeUndefined()

    // Event dispatch
    env.attributes.clear()
    const eventPromise = whenHostReady({ timeoutMs: 500, event: 'custom-ready' })
    env.win.dispatchEvent('custom-ready')
    await expect(eventPromise).resolves.toBeUndefined()

    // Timeout fallback
    const timeoutPromise = whenHostReady({ timeoutMs: 10, attribute: 'data-never', event: 'never' })
    await expect(timeoutPromise).resolves.toBeUndefined()
  })

  it('nextLayoutFrame waits for two animation frames and is SSR-safe', async () => {
    vi.stubGlobal('window', undefined)
    vi.stubGlobal('requestAnimationFrame', undefined)
    await expect(nextLayoutFrame()).resolves.toBeUndefined()

    let frames = 0
    vi.stubGlobal('window', {})
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
      frames += 1
      cb()
      return frames
    })
    await nextLayoutFrame()
    expect(frames).toBe(2)
  })

  it('provideGpuTier and useGpuTier share reactive state via AKARI_GPU_KEY', async () => {
    expect(AKARI_GPU_KEY).toBe(Symbol.for('akari:gpu'))
    stubBrowser({ renderer: 'NVIDIA GeForce RTX 4090' })
    configureGpuDetector({ datasetKey: false, forceTier: null, warnOnBad: false })

    let childState!: ReturnType<typeof useGpuTier>
    let providedState!: ReturnType<typeof provideGpuTier>

    const Child = defineComponent({
      setup() {
        childState = useGpuTier()
        return () => h('div')
      },
    })
    const Root = defineComponent({
      setup() {
        providedState = provideGpuTier({ datasetKey: false })
        return () => h(Child)
      },
    })

    await renderToString(createSSRApp(Root))
    expect(childState).toBe(providedState)

    await childState.refresh({ forceTier: 'GOOD', datasetKey: false })
    expect(childState.ready.value).toBe(true)
    expect(childState.tier.value).toBe('GOOD')
    expect(childState.usable.value).toBe(true)
    expect(childState.info.value?.reason).toBe('Forced by configuration')
  })
})
