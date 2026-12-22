# akari-ui-components

Reusable, zero-coupling Vue 3 UI components, composables, and an optional VitePress bridge.

## Subpath Exports

The root entry (`.`) stays lightweight and re-exports only `./core`, `./primitives`, and `./prose`. Heavy or specialized subpackages (`./reference`, `./fluid`, `./review`, `./pixel-preview`, `./vitepress`) are opt-in subpaths; `./gpu` is framework-agnostic with zero Vue dependency.

| Subpath | Contents |
| --- | --- |
| `akari-ui-components` (`.`) | Lightweight bundle: `core` + `primitives` + `prose` |
| `akari-ui-components/core` | Injection symbols (incl. `AKARI_GPU_KEY`), UI context, 4-tier variant resolution, 6-locale i18n, host lifecycle (`whenHostReady`, `nextLayoutFrame`), reactive GPU state (`provideGpuTier`/`useGpuTier` + `./gpu` re-exports), host plugin & hero backdrop registry |
| `akari-ui-components/gpu` | Framework-agnostic GPU detection & tier service (zero Vue imports): `detectGpuTier`, `probeGpuEnvironment`, `configureGpuDetector`, `getGpuTier`, `hasUsableGpu`, `resetGpuTierCache` |
| `akari-ui-components/primitives` | `DocHint`, `ImagePreview`, geometry helpers, 6-locale bundles |
| `akari-ui-components/prose` | `CalloutBox`, `LinkCard`, `ChatTranscript` (plus `DocHint`/`ImagePreview` re-exports), chat parser, 6-locale bundles |
| `akari-ui-components/reference` | `AliasBar`, `FactLine`, `InlineTagList`, `EntityMeta`, `CommandSpec`, `CliOptionsTable`, `ConfigSchemaTable`, `CapabilityMatrix`, `ApiCatalog`, `DependencyList`, `provideReferenceData`/`useReferenceData`, command parser |
| `akari-ui-components/fluid` | `FluidWall`, `FluidWallPlayground`, `VineSeedControl`, `createFluidPlugin`, lazy `three`-backed vine simulation |
| `akari-ui-components/review` | `ReviewTool`, `ReviewSettings`, `createReviewPlugin`, `provideReview`/`useReview` |
| `akari-ui-components/pixel-preview` | `PixelPreview`, `providePixelPreviewConfig`/`usePixelPreviewConfig`, worker helpers |
| `akari-ui-components/vitepress` | `provideVitePressUiBridge`, `createVitePressUiPlugin` (sole importer of `vitepress`) |
| `akari-ui-components/dist/*` | Direct access to built JS, DTS, and CSS assets |

Optional peer dependencies: `three` (lazy-loaded only by `fluid` vine 3D chunks) and `vitepress` (used only by `./vitepress`).

## Zero-Coupling Architecture

1. **Framework isolation** — Only `src/vitepress/index.ts` imports `vitepress`. All components consume `useUiContext()`.
2. **No virtual modules** — Data and metadata flow through props, `provide`/`inject` keys, or context callbacks (`resolveMediaMeta`, `provideReferenceData`, `providePixelPreviewConfig`).
3. **Self-owned CSS & tokens** — Components ship scoped/owned styles built on `--md-sys-*` (with sensible fallbacks) and `--akari-ui-*` custom properties. Dark-mode tweaks target `:is([scheme="dark"], [data-theme="dark"])`.
4. **Domain-agnostic copy** — Built-in labels support 6 locales (`en`, `zh`, `ja`, `ko`, `fr`, `ar`) via `useComponentI18n()` with English fallback and namespace overrides via `provideUiMessages()`.
5. **Explicit dependency self-imports** — Each component imports only the exact `@m3e/web/*` controls and `@m3e/icons/outlined/*` icons it uses, and externals are preserved for tree-shaking.
6. **Preset-safe `type` props** — Components never declare a `withDefaults` fallback for `type`; defaults are resolved via `useUiVariant()`.

### Shared Protocols

Global `Symbol.for()` injection keys exported from `akari-ui-components/core`:

- `AKARI_UI_CONTEXT_KEY` (`Symbol.for("akari:ui-context")`)
- `AKARI_UI_VARIANTS_KEY` (`Symbol.for("akari:ui-variants")`)
- `AKARI_UI_MESSAGES_KEY` (`Symbol.for("akari:ui-messages")`)
- `AKARI_HERO_BACKDROPS_KEY` (`Symbol.for("akari:hero-backdrops")`)
- `AKARI_REFERENCE_DATA_KEY` (`Symbol.for("akari:reference-data")`)
- `AKARI_PIXEL_PREVIEW_CONFIG_KEY` (`Symbol.for("akari:pixel-preview-config")`)
- `AKARI_GPU_KEY` (`Symbol.for("akari:gpu")`)

DOM layout/media protocol attributes:

- `data-akari-block="flow"` — Marks self-contained block components inside prose flows.
- `data-akari-media="managed"` — Marks components that manage their own media loading, sizing, or overlay lifecycle.
- `data-type="<resolved-variant>"` — Reflects the active `useUiVariant()` `type` on the component root.

## Variant Resolution (`type` Switches)

`useUiVariant(componentName, props, defaults)` resolves each key with 4-tier priority:

1. **Explicit prop** (`props[k] !== undefined`)
2. **Page variant** (`uiContext.pageVariants[componentName]?.[k]`)
3. **Preset variant** (`provideUiVariants(...)` map)
4. **Component default**

| Subpath | Component | `type` Values | Default |
| --- | --- | --- | --- |
| `primitives` | `DocHint` | `'pill' \| 'icon' \| 'underline'` | `'pill'` |
| `primitives` | `ImagePreview` | `'tinted' \| 'neutral'` | `'tinted'` |
| `prose` | `CalloutBox` | `'tonal' \| 'outlined' \| 'accent-bar'` | `'tonal'` |
| `prose` | `LinkCard` | `'compact' \| 'cover' \| 'post'` | `'compact'` |
| `prose` | `ChatTranscript` | `'im' \| 'minimal' \| 'terminal'` | `'im'` |
| `reference` | `FactLine` | `'subtle' \| 'tinted'` | `'subtle'` |
| `reference` | `InlineTagList` | `'conjunction' \| 'chips'` | `'conjunction'` |
| `reference` | `EntityMeta` | `'card' \| 'inline'` | `'card'` |
| `reference` | `CommandSpec` | `'cli' \| 'prefix' \| 'pattern'` | `'cli'` |
| `reference` | `CliOptionsTable` | `'table' \| 'list'` | `'table'` |
| `reference` | `ConfigSchemaTable` | `'table' \| 'cards'` | `'table'` |
| `reference` | `CapabilityMatrix` | `'auto' \| 'matrix' \| 'single'` | `'auto'` |
| `reference` | `ApiCatalog` | `'detailed' \| 'compact'` | `'detailed'` |
| `reference` | `DependencyList` | `'auto' \| 'collapsible' \| 'pills'` | `'auto'` |
| `fluid` | `FluidWall` | `'interactive' \| 'ambient' \| 'static'` | `'interactive'` |
| `review` | `ReviewTool` | `'floating' \| 'compact'` | `'floating'` |
| `pixel-preview` | `PixelPreview` | `'studio' \| 'stage-only'` | `'studio'` |

## Usage

### Standalone Vue 3

```ts
import { provideUiContext, provideUiVariants, provideUiMessages } from 'akari-ui-components/core'

provideUiContext({
  lang: 'en-US',
  base: '/',
  resolveUrl: (href) => href,
})

provideUiVariants({
  CalloutBox: { type: 'accent-bar' },
  DocHint: { type: 'underline' },
})

provideUiMessages({
  callout: { copy: 'Copy note' },
})
```

### VitePress Bridge

```ts
// .vitepress/theme/index.ts
import { createVitePressUiPlugin } from 'akari-ui-components/vitepress'
import { createFluidPlugin } from 'akari-ui-components/fluid'
import { createReviewPlugin } from 'akari-ui-components/review'

const uiPlugin = createVitePressUiPlugin({
  plugins: [createFluidPlugin(), createReviewPlugin()],
})

export default {
  enhanceApp({ app }) {
    app.use(uiPlugin)
  },
}
```

Inside your root layout component's `setup()`:

```ts
import { provideVitePressUiBridge } from 'akari-ui-components/vitepress'

provideVitePressUiBridge({
  contentSelector: '.vp-doc',
})
```

### Framework-Agnostic GPU Detection (`./gpu`)

`akari-ui-components/gpu` has zero Vue, `@m3e/*`, or VitePress dependencies and can be used in any browser runtime. SSR calls return `{ tier: 'BAD', reason: 'SSR environment' }` without caching across requests.

```ts
import {
  configureGpuDetector,
  getGpuTier,
  hasUsableGpu,
} from 'akari-ui-components/gpu'

configureGpuDetector({
  // Custom rules run BEFORE built-in hardware rules; first non-null match wins.
  rules: [
    (snapshot) =>
      snapshot.renderer.includes('MyVirtualGpu')
        ? { tier: 'BAD', reason: 'Blocked virtual GPU' }
        : null,
  ],
  datasetKey: 'akariGpuTier', // set false to disable <html> dataset mutation
  // forceTier: 'GOOD', // bypass probing and force a tier immediately
})

const info = await getGpuTier()
const usable = await hasUsableGpu()
```

### Reference Data Provider

```ts
import { provideReferenceData } from 'akari-ui-components/reference'

provideReferenceData({
  taxonomies: {
    cli: { label: 'CLI', tone: 'primary' },
  },
})
```

## Development

```bash
npm run typecheck
npm test
npm run build
```
