# akari-ui-components

Reusable, zero-coupling, framework-agnostic Vue 3 UI components, composables, and GPU detection.

## Requirements & Optional Peer Dependencies

- **Node.js** `>= 20.0.0`
- **Required peer**: `vue` (`^3.5.0`)
- **Optional peers** (install only what your subpaths use):
  - `@m3e/web` (`^2.10.3`) & `@m3e/icons` (`^1.0.21 || ^2.0.0`) — Material 3 Expressive controls & outlined icons used by UI components.
  - `markdown-it` (`^14.3.3 || ^15.0.0`) — Lazy-loaded only by `ChatTranscript` when a bubble sets `markdown: true` and no custom `renderMarkdown` prop is passed.
  - `three` (`>= 0.170.0`) — Lazy-loaded only by `fluid` vine 3D chunks.

Wrap your app root in `<m3e-theme>` (or define matching `--md-sys-*` CSS variables) so M3E components and tokens resolve consistently.

### Custom Icons

For built-in icon names, components import the exact `@m3e/icons/outlined/*` modules they need. If you pass custom string icon names to `EntityMeta`, `CommandSpec`, or `ChatTranscript`, register those icon modules dynamically in your host app (e.g. `import('@m3e/icons/outlined/<name>')`), or pass a Vue `Component` directly via `icon?: string | Component`, or use the component slots (`#badge-icon` on `EntityMeta`/`CommandSpec`, `#avatar` on `ChatTranscript`).

## Subpath Exports

The root entry (`.`) stays lightweight and re-exports only `./core`, `./primitives`, and `./prose`. Specialized subpackages are opt-in subpaths; `./gpu` is framework-agnostic with zero Vue dependency.

| Subpath | Contents |
| --- | --- |
| `akari-ui-components` (`.`) | Lightweight bundle: `core` + `primitives` + `prose` |
| `akari-ui-components/core` | Injection symbols (`AKARI_GPU_KEY`, `AKARI_HOST_REGISTRY_KEY`, `AKARI_HOST_BRIDGE_DEFAULTS_KEY`, etc.), UI context, `createUiPlugin`, `createNavigationGuardRegistry`, 4-tier variant resolution, locale-scoped i18n, shared `inlineFormat` helpers, host lifecycle (`whenHostReady`, `nextLayoutFrame`, `acquireScrollLock`), reactive GPU state (`provideGpuTier`/`useGpuTier`), host registry (`createHostRegistry`/`provideHostRegistry`/`useHost*`), `useMediaQuery`, `useScrolledUnder`, `useTabScroll` |
| `akari-ui-components/gpu` | Framework-agnostic GPU detection & tier service (zero Vue imports, single-canvas WebGL2-first probe with `loseContext()`): `detectGpuTier`, `probeGpuEnvironment`, `configureGpuDetector`, `getGpuTier`, `hasUsableGpu`, `resetGpuTierCache` |
| `akari-ui-components/motion` | `MorphDialog`, `createMorphDialog`, `useContainerTransform`, `useCompositedDrawer`, `useTabIndicator`, `usePointerLight`, `tween`/`springAt`/`springSettle`/`readFlightMotion`, `computeRevealMorph`/`prefersReducedMotion`, `--akari-ui-elevation-level1..5` |
| `akari-ui-components/primitives` | `DocHint`, `ImagePreview`, `WavyDivider`, `LoadingBar`, `SocialIcon`, `useLazyMedia`, pattern & loading helpers, geometry helpers, 6-locale bundles |
| `akari-ui-components/prose` | `CalloutBox`, `LinkCard`, `ChatTranscript` (plus `DocHint`/`ImagePreview` re-exports), chat parser, 6-locale bundles |
| `akari-ui-components/reading` | `TocRail`, `TocSheet`, `PagePager`, `PageHero`, `toc` & `hero` pure helpers, 6-locale bundles |
| `akari-ui-components/reference` | `AliasBar`, `FactLine`, `InlineTagList`, `EntityMeta`, `CommandSpec`, `CliOptionsTable`, `ConfigSchemaTable`, `CapabilityMatrix`, `ApiCatalog`, `DependencyList`, `AKARI_REFERENCE_DATA_KEY`, `provideReferenceData`/`useReferenceData`, command parser |
| `akari-ui-components/fluid` | `FluidWall`, `FluidWallPlayground`, `VineSeedControl`, `createFluidPlugin`, lazy `three`-backed vine simulation |
| `akari-ui-components/review` | `ReviewTool`, `ReviewSettings`, `createReviewPlugin`, `provideReview`/`useReview` |
| `akari-ui-components/search` | `SearchTrigger`, `SearchDock`, `SearchDockField`, `SearchDockLayer`, `SearchDialog`, `provideSearch`/`useSearch`, `provideSearchDock`/`useSearchDock`, `createSearchPlugin`, `splitHighlight`, dock helpers, 6-locale bundles |
| `akari-ui-components/settings` | `ThemeSettingsPanel`, `ThemeSettingsSection`, pure settings/scheme helpers, `schemeScript`, 6-locale bundles |
| `akari-ui-components/dist/*` | Direct access to built JS, DTS, and CSS assets |

## CSS Setup

Built `.js` files contain **no** raw `.css` imports so Node ESM and bundlers stay clean and tree-shakeable. Import either the aggregate stylesheet or only the subpaths you use:

```ts
// All styles:
import 'akari-ui-components/style.css'

// Or per-subpath (prose/reference import primitives; search imports motion; reading imports motion & primitives):
import 'akari-ui-components/motion/style.css'
import 'akari-ui-components/primitives/style.css'
import 'akari-ui-components/prose/style.css'
import 'akari-ui-components/reading/style.css'
import 'akari-ui-components/reference/style.css'
import 'akari-ui-components/fluid/style.css'
import 'akari-ui-components/review/style.css'
import 'akari-ui-components/search/style.css'
import 'akari-ui-components/settings/style.css'
```

Dark-mode styles match `:is([scheme="dark"], [data-theme="dark"], .dark)`. Z-index layers are customizable via `--akari-ui-z-popover`, `--akari-ui-z-sheet`, and `--akari-ui-z-modal`.

## Zero-Coupling Architecture

1. **Framework isolation** — Zero meta-framework dependencies (`vitepress`, `nuxt`, etc.). Host bridges belong in the consuming theme or app repository and feed `useUiContext()` via `provideUiContext()`.
2. **No virtual modules** — Data and metadata flow through props, `provide`/`inject` keys, or context callbacks (`resolveMediaMeta`, `provideReferenceData`).
3. **Self-owned scoped CSS & tokens** — Components ship scoped styles built on `--md-sys-*` (with fallbacks) and `--akari-ui-*` custom properties.
4. **Locale-aware copy** — Built-in labels cover 6 locales (`en`, `zh`, `ja`, `ko`, `fr`, `ar`) via `useComponentI18n()`, with exact/primary/wildcard override support via `provideUiMessages()`.
5. **Explicit dependency self-imports** — Each component imports only the exact `@m3e/web/*` controls and `@m3e/icons/outlined/*` icons it uses; `preserveModules` keeps JS tree-shakeable.
6. **Preset-safe `type` props** — Components never declare a `withDefaults` fallback for `type`; defaults and allowed lists are validated via `useUiVariant()`.

### Shared Protocols

Global `Symbol.for()` injection keys:

- From `akari-ui-components/core`: `AKARI_UI_CONTEXT_KEY`, `AKARI_UI_VARIANTS_KEY`, `AKARI_UI_MESSAGES_KEY`, `AKARI_HERO_BACKDROPS_KEY`, `AKARI_HOST_REGISTRY_KEY`, `AKARI_HOST_BRIDGE_DEFAULTS_KEY`, `AKARI_GPU_KEY`
- From `akari-ui-components/reference`: `AKARI_REFERENCE_DATA_KEY`
- From `akari-ui-components/search`: `AKARI_SEARCH_KEY`, `AKARI_SEARCH_DOCK_KEY`

DOM layout/media protocol attributes:

- `data-akari-block="flow"` — Marks self-contained block components inside prose flows.
- `data-akari-media="managed"` — Marks components that manage their own media loading, sizing, or overlay lifecycle.
- `data-type="<resolved-variant>"` — Reflects the active `useUiVariant()` `type` on the component root.

## Variant Resolution (`type` Switches)

`useUiVariant(componentName, props, defaults, allowed)` resolves each key with 4-tier priority:

1. **Explicit prop** (`props[k] !== undefined`; omitted `Boolean` props checked against `vnode.props` so default `false` never shadows overrides)
2. **Page variant** (`uiContext.pageVariants[componentName]?.[k]`)
3. **Preset variant** (`provideUiVariants(...)` map)
4. **Component default**

Invalid values outside `allowed` are skipped cleanly.

| Subpath | Component | `type` Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `primitives` | `DocHint` | `'pill' \| 'badge' \| 'icon' \| 'underline'` | `'pill'` | Uses `uiContext.contentSelector` |
| `primitives` | `ImagePreview` | `'tinted' \| 'neutral'` | `'tinted'` | `teleportTo` prop or `uiContext.teleportTarget` |
| `primitives` | `WavyDivider` | `'wavy' \| 'hairline'` | `'wavy'` | `color` prop or `--akari-wavy-divider-color` |
| `reading` | `TocRail` | `'indicator' \| 'minimal'` | `'indicator'` | |
| `reading` | `PagePager` | `'cards' \| 'minimal'` | `'cards'` | |
| `reading` | `PageHero` | `'split' \| 'banner' \| 'minimal'` | `'split'` | `data-scheme` / root dark selector safe |
| `prose` | `CalloutBox` | `'tonal' \| 'outlined' \| 'accent-bar'` | `'tonal'` | Collapsible toggle |
| `prose` | `LinkCard` | `'compact' \| 'cover' \| 'post'` | `'compact'` | `imageFit?: 'contain' \| 'cover' \| 'pixelated'` |
| `prose` | `ChatTranscript` | `'im' \| 'minimal' \| 'terminal'` | `'im'` | Lazy `markdown-it`, `#avatar` slot, per-card `type` |
| `reference` | `AliasBar` | `'inline' \| 'pills'` | `'inline'` | |
| `reference` | `FactLine` | `'subtle' \| 'tinted'` | `'subtle'` | Safe inline `[label](url)` links |
| `reference` | `InlineTagList` | `'conjunction' \| 'chips'` | `'conjunction'` | |
| `reference` | `EntityMeta` | `'card' \| 'inline'` | `'card'` | `#badge-icon` slot |
| `reference` | `CommandSpec` | `'card' \| 'inline'` | `'card'` | Separate `syntax?: 'cli' \| 'prefix' \| 'pattern'` |
| `reference` | `CliOptionsTable` | `'table' \| 'list'` | `'table'` | |
| `reference` | `ConfigSchemaTable` | `'table' \| 'cards'` | `'table'` | |
| `reference` | `CapabilityMatrix` | `'auto' \| 'matrix' \| 'single'` | `'auto'` | |
| `reference` | `ApiCatalog` | `'detailed' \| 'compact'` | `'detailed'` | |
| `reference` | `DependencyList` | `'auto' \| 'collapsible' \| 'pills'` | `'auto'` | |
| `fluid` | `FluidWall` | `'interactive' \| 'ambient' \| 'static'` | `'interactive'` | `debug`, `teleportTo`, `seedStorageKey`, `popoutStorageKey` |
| `review` | `ReviewTool` | `'floating' \| 'compact'` | `'floating'` | `highlightName` (default `'akari-ui-review'`) |
| `search` | `SearchDock` | `variant`: `'bar' \| 'pill' \| 'icon' \| 'hero'`, `align`: `'start' \| 'center' \| 'end'` | `'bar'`, `'start'` | 4-tier resolved via `useUiVariant('SearchDock', ...)` |

## Usage

### Standalone Vue 3

```ts
import {
  provideHostRegistry,
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
} from 'akari-ui-components/core'

provideUiContext({
  lang: 'en-US',
  base: '/',
  contentSelector: 'main',
  teleportTarget: 'body',
  resolveUrl: (href) => href,
})

provideUiVariants({
  CalloutBox: { type: 'accent-bar' },
  CommandSpec: { type: 'card', syntax: 'cli' },
  AliasBar: { type: 'pills' },
  DocHint: { type: 'underline' },
})

provideUiMessages({
  // Global wildcard override across locales
  callout: { info: 'Note' },
  // Locale-scoped overrides (exact tag > primary tag > global > bundle)
  locales: {
    'zh-TW': {
      callout: { warning: '注意' },
    },
    de: {
      callout: { warning: 'Warnung' },
    },
  },
})

// Optional app-scoped registry for overlays, settingsPanels, layouts, and heroBackdrops
const registry = provideHostRegistry()
// Read anywhere underneath with useHostOverlays(), useHostSettingsPanels(), useHostLayouts(), useHeroBackdrops()
```

### Vue 3 Plugin & Host Integration

`akari-ui-components` is purely Vue 3. Host or meta-framework bridges (e.g. VitePress, Nuxt, Vue Router) belong in the host theme or app repository.

```ts
import { createApp } from 'vue'
import { createNavigationGuardRegistry, createUiPlugin } from 'akari-ui-components/core'
import { createFluidPlugin } from 'akari-ui-components/fluid'
import { createReviewPlugin } from 'akari-ui-components/review'

const guards = createNavigationGuardRegistry()

const uiPlugin = createUiPlugin({
  defaults: {
    contentSelector: 'main',
    teleportTarget: 'body',
    resolveMediaMeta: () => null,
  },
  variants: {
    CalloutBox: { type: 'accent-bar' },
    CommandSpec: { type: 'card', syntax: 'cli' },
    AliasBar: { type: 'pills' },
  },
  messages: {
    callout: { info: 'Note' },
    locales: {
      'zh-TW': { callout: { warning: '注意' } },
      de: { callout: { warning: 'Warnung' } },
    },
  },
  plugins: [createFluidPlugin(), createReviewPlugin()],
})

const app = createApp(App)
app.use(uiPlugin)
// uiPlugin exposes: registry, heroBackdrops, overlays, settingsPanels, layouts
```

In your root layout component's `setup()`, wire your router's data and navigation hook into `provideUiContext(...)`:

```ts
import { createNavigationGuardRegistry, provideUiContext } from 'akari-ui-components/core'

const guards = createNavigationGuardRegistry()

provideUiContext(() => ({
  lang: route.lang,
  base: '/',
  pagePath: route.path,
  pageTitle: route.title,
  pageVariants: route.meta.variants,
  resolveUrl: (href) => href,
  onBeforeNavigate: (guard) => guards.register(guard),
}))

// Inside your host router hook:
// router.beforeEach((to) => guards.run(to.fullPath))
```

### Framework-Agnostic GPU Detection (`./gpu`)

`akari-ui-components/gpu` has zero Vue or `@m3e/*` dependencies and can be used in any browser runtime. SSR calls return `{ tier: 'BAD', reason: 'SSR environment' }` without caching across requests.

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
  commandPrefix: '~',
  taxonomies: {
    kind: {
      cli: { label: 'CLI', tone: 'primary' },
    },
  },
})
```

### Review & Fluid Options

- `ReviewTool`: customize the CSS Custom Highlight API name via `highlightName` (default `'akari-ui-review'`). Highlights are cleared automatically on disable, rename, and unmount.
- `FluidWall`: debug logging and `window.__akariFluidSeeds` are off unless `debug` is `true`; customize teleport target via `teleportTo` and persistence keys via `seedStorageKey` / `popoutStorageKey` (`storageKey` on `FluidWallPlayground`).

### Motion & Search (`./motion`, `./search`)

```ts
import { createMorphDialog, useContainerTransform, springAt, useCompositedDrawer } from 'akari-ui-components/motion'
import { createSearchPlugin, provideSearch, provideSearchDock } from 'akari-ui-components/search'
import 'akari-ui-components/motion/style.css'
import 'akari-ui-components/search/style.css'

// In root layout setup():
const search = provideSearch({
  search: async (query, { limit, signal, lang }) => {
    return []
  },
  shortcut: 'k',
  motion: 'expressive',
})

provideSearchDock(search, {
  pageSelector: 'main',
  obstacleSelectors: ['.app-bar'],
  homeContainerSelector: '.app-bar-actions',
})

// Or register SearchDock / SearchTrigger and overlays (SearchDockLayer, SearchDialog) via createUiPlugin:
// plugins: [createSearchPlugin()]
```

## Interactive Workbench

A standalone Vite workbench lives under `playground/` for previewing every component, M3E seed color, light/dark scheme, locale/RTL direction, global style preset, GPU override, and plugin panel live (excluded from the published npm package).

```bash
npm run dev
npm run build:playground
npm run preview:playground
```

## Publishing (GitHub Actions)

CI runs on every push to `main` and every pull request (`.github/workflows/ci.yml`). Releases publish to npm via `.github/workflows/publish.yml` with provenance enabled.

### Authentication Options

- **OIDC Trusted Publishing (recommended)**: Configure `OasisAkari/akari-ui-components` and `publish.yml` as a Trusted Publisher in npmjs package settings. No secret token is required.
- **`NPM_TOKEN` fallback**: Alternatively, add an `NPM_TOKEN` repository secret with publish permission. The workflow writes `_authToken` to a temporary `NPM_CONFIG_USERCONFIG` only when `NPM_TOKEN` is non-empty, so empty tokens never interfere with OIDC.

### Releasing a New Version

```bash
npm version patch   # or minor / major / prerelease
git push origin main --follow-tags
```

Both `vX.Y.Z` (e.g. from `npm version`) and bare `X.Y.Z` semver tags trigger `publish.yml`, which verifies the tag matches `package.json#version`, runs `typecheck`, clean `build`, `test`, and `npm pack --dry-run`, and publishes to `latest` (or `next` for prerelease versions).

## Development

```bash
npm run typecheck
npm run build
npm test
```
