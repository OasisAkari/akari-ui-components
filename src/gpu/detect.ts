export type GpuTier = 'GOOD' | 'BAD' | (string & {})

export interface GpuProbeSnapshot {
  webgl1: boolean
  webgl2: boolean
  vendor: string
  renderer: string
  userAgent: string
  isSafari: boolean
  safariMajorVersion: number
  checkWebGpu: () => Promise<boolean>
}

export interface GpuClassifierMatch {
  tier: GpuTier
  reason: string
}

export type GpuClassifierRule = (
  snapshot: GpuProbeSnapshot,
) => GpuClassifierMatch | null | Promise<GpuClassifierMatch | null>

export interface GpuDetectOptions {
  undecided?: GpuTier
  rules?: readonly GpuClassifierRule[]
  probe?: () => GpuProbeSnapshot | Promise<GpuProbeSnapshot>
  debug?: boolean
}

export interface GpuDetectionResult {
  tier: GpuTier
  reason: string
  vendor?: string
  renderer?: string
  webgl1?: boolean
  webgl2?: boolean
}

function logDebug(msg: string, debug: boolean): void {
  if (debug) {
    console.log(msg)
  }
}

function checkWebGL1(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function checkWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGL2RenderingContext && canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

function getWebGLInfo(): { vendor: string; renderer: string } {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) {
      return { vendor: '', renderer: '' }
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
    if (/Firefox/.test(ua)) {
      return {
        vendor: String(gl.getParameter(gl.VENDOR) ?? ''),
        renderer: String(gl.getParameter(gl.RENDERER) ?? ''),
      }
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    if (debugInfo != null) {
      return {
        vendor: String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) ?? ''),
        renderer: String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? ''),
      }
    }
    return { vendor: '', renderer: '' }
  } catch {
    return { vendor: '', renderer: '' }
  }
}

async function checkWebGpuSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown> }
  }
  if (!nav.gpu) return false
  try {
    const adapter = await nav.gpu.requestAdapter()
    return Boolean(adapter)
  } catch {
    return false
  }
}

function detectSafari(vendor: string, userAgent: string): boolean {
  return Boolean(
    vendor && vendor.includes('Apple') && !userAgent.includes('CriOS') && !userAgent.includes('FxiOS'),
  )
}

function parseSafariMajorVersion(userAgent: string): number {
  const match = userAgent.match(/Version\/(\d+)/)
  return match?.[1] ? Number.parseInt(match[1], 10) : 0
}

export function probeGpuEnvironment(): GpuProbeSnapshot {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webgl1: false,
      webgl2: false,
      vendor: '',
      renderer: '',
      userAgent: '',
      isSafari: false,
      safariMajorVersion: 0,
      checkWebGpu: async () => false,
    }
  }

  const nav = typeof navigator !== 'undefined' ? navigator : window.navigator
  const userAgent = nav?.userAgent ?? ''
  const navVendor = nav?.vendor ?? ''
  const webgl1 = checkWebGL1()
  const webgl2 = webgl1 ? checkWebGL2() : false
  const { vendor, renderer } = webgl1 && webgl2 ? getWebGLInfo() : { vendor: '', renderer: '' }

  return {
    webgl1,
    webgl2,
    vendor,
    renderer,
    userAgent,
    isSafari: detectSafari(navVendor, userAgent),
    safariMajorVersion: parseSafariMajorVersion(userAgent),
    checkWebGpu: checkWebGpuSupport,
  }
}

function withSnapshot(
  match: GpuClassifierMatch,
  snapshot: GpuProbeSnapshot,
): GpuDetectionResult {
  return {
    tier: match.tier,
    reason: match.reason,
    vendor: snapshot.vendor,
    renderer: snapshot.renderer,
    webgl1: snapshot.webgl1,
    webgl2: snapshot.webgl2,
  }
}

export async function detectGpuTier(options: GpuDetectOptions = {}): Promise<GpuDetectionResult> {
  const undecided: GpuTier = options.undecided ?? 'BAD'
  const debug = Boolean(options.debug)
  const snapshot = options.probe ? await options.probe() : probeGpuEnvironment()

  if (options.rules && options.rules.length > 0) {
    for (const rule of options.rules) {
      const customMatch = await rule(snapshot)
      if (customMatch) {
        return withSnapshot(customMatch, snapshot)
      }
    }
  }

  if (!snapshot.webgl1) {
    return withSnapshot({ tier: 'BAD', reason: 'Not supporting WebGL' }, snapshot)
  }

  if (snapshot.webgl1 && !snapshot.webgl2) {
    return withSnapshot({ tier: 'BAD', reason: 'Not supporting WebGL 2.0' }, snapshot)
  }

  const model = snapshot.renderer
  const userAgent = snapshot.userAgent

  logDebug(snapshot.vendor, debug)
  logDebug(model, debug)
  logDebug(userAgent, debug)

  if (/(SwiftShader|Basic Render|llvmpipe)/i.test(model)) {
    return withSnapshot({ tier: 'BAD', reason: 'Software renderer' }, snapshot)
  }

  if (/Quest 3/i.test(userAgent)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Meta Quest 3/3s' }, snapshot)
  }
  if (/Quest 2/i.test(userAgent)) {
    return withSnapshot({ tier: 'BAD', reason: 'Meta Quest 2' }, snapshot)
  }
  if (/Quest\)/i.test(userAgent)) {
    return withSnapshot({ tier: 'BAD', reason: 'Meta Quest 1' }, snapshot)
  }

  if (/(NVIDIA|AMD|Radeon)/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'NVIDIA/AMD graphics' }, snapshot)
  }

  if (/Intel/i.test(model)) {
    // Xe3 "Panther Lake" (Core Ultra 300 series / Arc B390, B370)
    if (/(PTL|Panther Lake|Xe3)/i.test(model) || /0x0000B0[89A][0-9A-F]/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Intel Xe3 GPU (Panther Lake)' }, snapshot)
    }

    // Lunar Lake (Xe2, Arc 130V/140V) and Meteor Lake (Xe-LPG)
    if (/(LNL|Lunar Lake|MTL|Meteor Lake|Xe2)/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Good Intel Xe2 GPU (Lunar/Meteor Lake)' },
        snapshot,
      )
    }

    if (/Xe Graphics/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Intel Iris Xe GPU' }, snapshot)
    }
    if (/Arc/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Intel Arc GPU' }, snapshot)
    }
    if (/ADL GT2/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Decent Intel Alder Lake GPU (Xe Graphics)' },
        snapshot,
      )
    }
    if (/RPL-U/i.test(model) || /RPL-P/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Decent Intel Raptor Lake-P/U GPU (Xe Graphics)' },
        snapshot,
      )
    }

    return withSnapshot({ tier: 'BAD', reason: 'Old or low-performance Intel GPU' }, snapshot)
  }

  if (/Apple/i.test(model)) {
    if (snapshot.isSafari) {
      const version = snapshot.safariMajorVersion
      logDebug(`Safari major version: ${version}`, debug)
      if (version > 0 && version < 16) {
        return withSnapshot({ tier: 'BAD', reason: 'Old or non-updated Apple device' }, snapshot)
      }
    }
    return withSnapshot({ tier: 'GOOD', reason: 'Apple device' }, snapshot)
  }

  if (/Adreno/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Adreno GPU' }, snapshot)
  }

  if (/Xclipse/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Samsung Xclipse GPU' }, snapshot)
  }

  if (/Mali/i.test(model)) {
    if (/(Mali-G57|Mali-G68)/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Mali GPU' }, snapshot)
    }
    if (/Mali-G78/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Mali GPU' }, snapshot)
    }
    if (/Mali-G7\d\d/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Mali GPU' }, snapshot)
    }
    if (/(Mali-G9\d\d|Immortalis)/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Mali/Immortalis GPU' }, snapshot)
    }
  }

  if (/PowerVR/i.test(model)) {
    if (/DXT-/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good PowerVR GPU' }, snapshot)
    }
  }

  if (await snapshot.checkWebGpu()) {
    return withSnapshot({ tier: 'GOOD', reason: 'Supporting WebGPU' }, snapshot)
  }

  return withSnapshot(
    { tier: undecided, reason: `Unknown device, forcing to be ${undecided}` },
    snapshot,
  )
}
