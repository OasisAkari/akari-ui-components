<script lang="ts">
import type { FluidBlendMode, FluidScheme } from "./fluid";
import type { VineBotanicalPart, VinePart } from "./vineMeta";

export type FluidWallType = "interactive" | "ambient" | "static";
export type FluidWallSurface = "card" | "backdrop";

export interface FluidWallProps {
  /** Height of the wall, as any CSS length. */
  height?: string;
  /**
   * The board seed. The flow, lace, texture and vine sequence all derive from
   * it. Omit it to follow the page seed, so every load differs; a fixed value
   * reproduces the whole board.
   */
  seed?: number | string;
  /** Which end of the wall the virtual light sits at. */
  light?: "start" | "center" | "end";
  /**
   * The shape of the wall. Each variant is a starting point: the props below
   * override whatever it sets, so `silk` with another `scale` is still silk.
   */
  variant?: string;
  /** Multiplies the speed of the flow; 1 is the variant's own drift. */
  speed?: number | string;
  /** How large a slice of the noise field is shown; larger means finer folds. */
  scale?: number | string;
  /** How hard the curl term drags the field; 0 is a plain, undirected flow. */
  curl?: number | string;
  /** 0 is the designed contrast, 1 washes the wall out into its surface. */
  tone?: number | string;
  /** How far the warped noise drags the field; lower is softer and quieter. */
  warp?: number | string;
  /** Cell of the grid laid over the flow, in px; 0 draws no grid. */
  grid?: number | string;
  /** Strength of the soft light that follows the pointer; 0 turns it off. */
  glow?: number | string;
  /**
   * How far the folds curl into petal arms; 0 keeps the plain flow, 1 is the
   * strongest the blossoms get before they read as a drawn flower.
   */
  petal?: number | string;
  /** Overlay drawn above the flow. */
  texture?: string;
  /** Cell of that overlay, in px. */
  textureSize?: number | string;
  /** Density multiplier of generated texture units; lower values are sparser. */
  textureDensity?: number | string;
  /** Density multiplier of the vine layer; lower values grow fewer vines. */
  vineDensity?: number | string;
  /** Whether wall vines may grow across the safe zones; false keeps them clear. */
  wallVinesInSafeZone?: boolean;
  /** Alpha of the overlay, 0..1; the variant picks a starting value. */
  textureOpacity?: number | string;
  /** Whether the overlay is drawn as ink or as light; `auto` follows the scheme. */
  textureTone?: "auto" | "ink" | "light";
  /** Colour of the overlay and the vine, as any CSS colour; overrides `textureTone`. */
  textureColor?: string;
  /** Per-part vine colours; any part left out follows `textureColor`. */
  vineColors?: Partial<Record<VinePart | VineBotanicalPart | "base", string>>;
  /** How the vine layer composites with the flow, as CSS `mix-blend-mode`. */
  vineBlend?: FluidBlendMode;
  /** Blend mode for the pop-out shoots beyond their portal; defaults to `vineBlend`. */
  vinePopoutBlend?: FluidBlendMode;
  /** Per-part colours of the pop-out shoots beyond their portal. */
  vinePopoutColors?: Partial<Record<VinePart | VineBotanicalPart | "base", string>>;
  /** Strength of the ripple at each pop-out portal; 0 turns it off. */
  ripple?: number | string;
  /** Animation speed multiplier of that ripple; 1 keeps the default. */
  rippleSpeed?: number | string;
  /** Radius multiplier of that ripple. */
  rippleSize?: number | string;
  /** Rings across one ripple's radius; higher values pack more waves into the same reach. */
  rippleRings?: number | string;
  /** How far a passing ripple pushes the vines; 1 keeps the designed sway. */
  rippleSway?: number | string;
  /** Strength of the pointer glow on the vines; 0 turns it off. */
  vineGlow?: number | string;
  /** Opacity multiplier for the cast shadow of the pop-out shoots. */
  shadow?: number | string;
  /** Size multiplier for the cast shadow of the pop-out shoots. */
  shadowSize?: number | string;
  /** Colour of the cast shadow; derived from the vine fill when omitted. */
  shadowColor?: string;
  /** Direction of the cast shadow in degrees; 0 is +x, 90 is +y. */
  shadowAngle?: number | string;
  /** Blur radius of the cast shadow, in CSS pixels. */
  shadowBlur?: number | string;
  /** Opacity multiplier for the shadow cast by vines that stay on the wall. */
  wallShadow?: number | string;
  /** Size multiplier for the shadow cast by vines that stay on the wall. */
  wallShadowSize?: number | string;
  /** Colour of the shadow cast by vines that stay on the wall. */
  wallShadowColor?: string;
  /** Direction offset of the wall shadow, in degrees. */
  wallShadowAngle?: number | string;
  /** Blur radius of the wall shadow, in CSS pixels. */
  wallShadowBlur?: number | string;
  /** Colour of the additive wash beneath the vine fill. */
  underlayColor?: string;
  /** Opacity of the additive wash beneath the vine fill. */
  underlayOpacity?: number | string;
  /** Blend mode of the wash beneath the vine fill. */
  underlayBlend?: string;
  /** Multiplier for the number of drifting motes. */
  mote?: number | string;
  /** Colour of the drifting motes. */
  moteColor?: string;
  /** Blend mode of the drifting motes: auto, normal, additive, screen, multiply or subtractive. */
  moteBlend?: string;
  /** Interaction mode: full flow + pointer, ambient flow only, or static still frame. */
  type?: FluidWallType;
  /** Where the slotted content sits across the wall. */
  placement?: "start" | "center" | "end";
  /**
   * Lets a few vine shoots grow out past the wall's edge. `auto`
   * follows the switch in `<VineSeedControl>`, which every wall shares.
   */
  popout?: boolean | "auto";
  /**
   * Pop-out inward as well: a few shoots come up through the wall inside it and
   * arch toward the viewer. `auto` goes along with `popout`.
   */
  inward?: boolean | "auto";
  /**
   * Safe zone rects the vines keep clear of.
   */
  safeZone?: boolean | string | readonly string[];
  /**
   * Outside safe zone rects that pop-out shoots keep clear of.
   */
  outsideSafeZone?: boolean | string | readonly string[];
  /** Selector for Teleport target of pop-out vine layers. Falls back to uiContext.teleportTarget || "body". */
  teleportTo?: string;
  /** Optional localStorage key for persisting the board seed. */
  seedStorageKey?: string;
  /** Optional localStorage key for reading the pop-out switch. */
  popoutStorageKey?: string;
  /** Expose window.__akariFluidSeeds and log seeds to console.info. Defaults to false. */
  debug?: boolean;
  /** Render as standalone card or full-bleed background plate inside a hero container. */
  surface?: FluidWallSurface;
  /** Optional explicit colour scheme override before falling back to DOM attributes. */
  scheme?: FluidScheme;
  /** Optional seed colour override (e.g. hero image dominant hex) for deriving fluid tokens. */
  color?: string;
}
</script>

<script setup lang="ts">
import { useUiContext, useUiVariant, whenHostReady } from "../core";
import { hasUsableGpu } from "../gpu";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useSlots, watch, type StyleValue } from "vue";

import {
  buildFluidRibbons,
  FLUID_FALLBACK_TOKENS,
  FLUID_LOOPS,
  FLUID_TEXTURE_SIZES,
  FLUID_TEXTURE_WEIGHTS,
  fluidBlendMode,
  fluidCurtain,
  fluidLoopOffsets,
  fluidNumber,
  fluidPalette,
  fluidRenderSize,
  fluidSeedOffset,
  fluidTextureTone,
  fluidTokensFromSeed,
  resolveFluid,
  ribbonBandPath,
  ribbonLacePath,
  ribbonScallopAmplitude,
  ribbonScallopPath,
  type FluidPalette,
  type FluidRgb,
  type FluidRibbon,
  type FluidTexture,
  type FluidTokens,
} from "./fluid";
import {
  BOARD_SEED_EVENT,
  deriveVineSeed,
  normalizeVineSeed,
  readBoardSeed,
  readVinePopout,
  VINE_DEFAULT_SEED,
  VINE_MAX_KEEP,
  VINE_MAX_RIPPLES,
  VINE_POP_ALL,
  VINE_POPOUT_EVENT,
  VINE_POPOUT_STORAGE_KEY,
  VINE_RIPPLE_RINGS,
  VINE_RIPPLE_SPEED,
  vinePopBleed,
  type VineMoteBlend,
  type VinePalette,
  type VineRect,
  type VineUnderlayBlend,
} from "./vineMeta";
import type { Vine3dController } from "./vine3d";

/** Every overlay except the empty one, which is drawn by nothing at all. */
type OverlayKind = Exclude<FluidTexture, "none">;

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<FluidWallProps>(),
  {
    height: "clamp(220px, 34vh, 380px)",
    seed: undefined,
    light: "end",
    variant: "silk",
    speed: undefined,
    scale: undefined,
    curl: undefined,
    tone: undefined,
    warp: undefined,
    grid: undefined,
    glow: undefined,
    petal: undefined,
    texture: undefined,
    textureSize: undefined,
    textureDensity: undefined,
    vineDensity: undefined,
    wallVinesInSafeZone: true,
    textureOpacity: undefined,
    textureTone: "auto",
    textureColor: undefined,
    vineColors: undefined,
    vineBlend: "normal",
    vinePopoutBlend: undefined,
    vinePopoutColors: undefined,
    ripple: undefined,
    rippleSpeed: undefined,
    rippleSize: undefined,
    shadow: undefined,
    shadowSize: undefined,
    shadowColor: undefined,
    shadowAngle: undefined,
    shadowBlur: undefined,
    wallShadow: undefined,
    wallShadowSize: undefined,
    wallShadowColor: undefined,
    wallShadowAngle: undefined,
    wallShadowBlur: undefined,
    underlayColor: undefined,
    underlayOpacity: undefined,
    underlayBlend: undefined,
    mote: undefined,
    moteColor: undefined,
    moteBlend: "auto",
    placement: "start",
    popout: "auto",
    inward: "auto",
    safeZone: "auto",
    teleportTo: undefined,
    seedStorageKey: undefined,
    popoutStorageKey: VINE_POPOUT_STORAGE_KEY,
    debug: false,
    surface: "card",
    scheme: undefined,
    color: undefined,
  },
);

const uiContext = useUiContext();
const resolvedVariant = useUiVariant(
  "FluidWall",
  props,
  { type: "interactive" },
  { type: ["interactive", "ambient", "static"] },
);
const teleportTarget = computed(() => props.teleportTo || uiContext.value.teleportTarget || "body");
const hostReadyEvent = computed(() => uiContext.value.hostReady.event ?? "akari-ready");
const wallType = computed(() => resolvedVariant.value.type);
const interactive = computed(() => wallType.value === "interactive");
const animated = computed(() => wallType.value !== "static");

const rawAttrs = useAttrs();
const passthroughAttrs = computed(() => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawAttrs)) {
    if (
      key === "id" ||
      key === "role" ||
      key === "tabindex" ||
      key.startsWith("aria-") ||
      key.startsWith("data-") ||
      /^on[A-Z]/.test(key)
    ) {
      out[key] = value;
    }
  }
  return out;
});
const mergedClass = computed(() => [
  rawAttrs.class,
  {
    "is-painted": painted.value,
    "is-popout": vinePopEdges.value > 0,
    "is-vine-pop-split": vinePopSplit.value,
  },
]);
const mergedStyle = computed<StyleValue>(() => [
  {
    "--_wall-height": props.height,
    "--_vine-blend": vineBlendMode.value,
    "--_vine-pop-blend": vinePopoutBlendMode.value,
    "--_wall-light-x": `${wallLightX.value}%`,
    ...seedCssVars.value,
    ...vineBloomStyle.value,
  },
  rawAttrs.style as StyleValue,
]);

const slots = useSlots();
const hasContent = computed(() => Boolean(slots.default || slots.top || slots.bottom));

/** What the wall actually runs with: the variant's table, then this tag. */
const spec = computed(() =>
  resolveFluid(props.variant, {
    scale: props.scale,
    curl: props.curl,
    tone: props.tone,
    warp: props.warp,
    grid: props.grid,
    glow: props.glow,
    speed: props.speed,
    petal: props.petal,
    texture: props.texture,
    textureOpacity: props.textureOpacity,
  }),
);
/** The grid keeps whole pixels, so its lines stay one device pixel sharp. */
const gridSize = computed(() => Math.round(spec.value.grid));
/** The overlay the wall draws, once the variant and the tag are merged. */
const overlay = computed(() => spec.value.texture);
const vineBlendMode = computed(() => fluidBlendMode(props.vineBlend));
const vinePopoutBlendMode = computed(() =>
  props.vinePopoutBlend ? fluidBlendMode(props.vinePopoutBlend) : vineBlendMode.value,
);

function paletteHasColors(source?: Partial<Record<VinePart | VineBotanicalPart | "base", string>>): boolean {
  return Boolean(source && Object.values(source).some((value) => Boolean(value?.trim())));
}

const vinePopSplit = computed(
  () =>
    vinePopEdges.value > 0 &&
    (props.vinePopoutBlend !== undefined ||
      paletteHasColors(props.vinePopoutColors)),
);
const overlayKind = computed<OverlayKind>(() =>
  overlay.value === "none" ? "sakura" : overlay.value,
);
/** The overlay follows the variant unless the tag says otherwise. */
const textureOpacity = computed(() =>
  fluidNumber(props.textureOpacity, 0, 1, spec.value.textureOpacity),
);
const textureSize = computed(() =>
  Math.round(fluidNumber(props.textureSize, 80, 640, FLUID_TEXTURE_SIZES[overlay.value])),
);
const textureDensity = computed(() =>
  fluidNumber(props.textureDensity, 0, 3, overlay.value === "sakura" ? 0.55 : 1),
);
const vineDensity = computed(() => fluidNumber(props.vineDensity, 0.2, 2, 0.7));
/** Denser overlays need less alpha than sparse ones to read at the same weight. */
const textureAlpha = computed(
  () => textureOpacity.value * FLUID_TEXTURE_WEIGHTS[overlay.value],
);
const rippleStrength = computed(() => fluidNumber(props.ripple, 0, 3, 1));
/** The wall must not ripple before the vine has had time to fade in. */
const liveRippleStrength = computed(() => rippleStrength.value * rippleGain.value * leavingGain.value);
const rippleSpeed = computed(() => fluidNumber(props.rippleSpeed, 0, 4, 1) * VINE_RIPPLE_SPEED);
const rippleSize = computed(() => fluidNumber(props.rippleSize, 0.25, 3, 1));
const rippleRings = computed(() => fluidNumber(props.rippleRings, 0.5, 6, VINE_RIPPLE_RINGS));
const rippleSway = computed(() => fluidNumber(props.rippleSway, 0, 3, 1));
const vineGlow = computed(() => fluidNumber(props.vineGlow, 0, 2, 1));
const shadowStrength = computed(() => fluidNumber(props.shadow, 0, 3, 1));
const shadowSize = computed(() => fluidNumber(props.shadowSize, 0.3, 3, 1));
const shadowBlur = computed(() => fluidNumber(props.shadowBlur, 0, 24, 6));
const shadowAngle = computed(() => fluidNumber(props.shadowAngle, 0, 360, 303.5));
const shadowColorRgb = computed<FluidRgb | null>(() => {
  const custom = props.shadowColor?.trim();
  if (!custom) return null;
  const parsed = readColor(custom);
  return parsed ? [parsed[0], parsed[1], parsed[2]] : null;
});
const wallShadowStrength = computed(() => fluidNumber(props.wallShadow, 0, 3, 1));
const wallShadowSize = computed(() => fluidNumber(props.wallShadowSize, 0.3, 3, 1));
const wallShadowBlur = computed(() => fluidNumber(props.wallShadowBlur, 0, 24, 6));
const wallShadowAngle = computed(() => fluidNumber(props.wallShadowAngle, 0, 360, 180));
const wallShadowColorRgb = computed<FluidRgb | null>(() => {
  const custom = props.wallShadowColor?.trim();
  if (!custom) return null;
  const parsed = readColor(custom);
  return parsed ? [parsed[0], parsed[1], parsed[2]] : null;
});
const underlayColorRgb = computed<FluidRgb | null>(() => {
  const custom = props.underlayColor?.trim();
  if (!custom) return [1, 1, 1];
  const parsed = readColor(custom);
  return parsed ? [parsed[0], parsed[1], parsed[2]] : [1, 1, 1];
});
const underlayOpacity = computed(() => fluidNumber(props.underlayOpacity, 0, 1, 0.18));
const mote = computed(() => fluidNumber(props.mote, 0, 3, 1));
const moteColorRgb = computed(() => {
  void probeVersion.value;
  const value = props.moteColor?.trim();
  if (!value) return null;
  const parsed = readColor(value);
  return parsed ? ([parsed[0], parsed[1], parsed[2]] as FluidRgb) : null;
});
const moteBlend = computed<VineMoteBlend>(() => {
  const value = props.moteBlend?.trim();
  if (value && value !== "auto") return value as VineMoteBlend;
  return "additive";
});
const underlayBlend = computed<VineUnderlayBlend>(() => {
  const value = props.underlayBlend?.trim();
  return value === "normal" || value === "screen" || value === "multiply" || value === "subtractive" ? value : "additive";
});
const scheme = ref<FluidScheme>(props.scheme === "dark" || props.scheme === "light" ? props.scheme : "light");
const seedCssVars = ref<Record<string, string>>({});

const probeVersion = ref(0);
const textureTone = computed(() => fluidTextureTone(props.textureTone, scheme.value));
const textureInk = computed(() => {
  const custom = props.textureColor?.trim();
  if (custom) return custom;
  if (props.textureTone === "light") return "#ffffff";
  if (props.textureTone === "ink") return "#1d1b20";
  return scheme.value === "dark"
    ? "var(--md-sys-color-on-surface, #e6e0e9)"
    : "var(--md-sys-color-on-surface, #1d1b20)";
});
const VINE_PARTS = ["fill", "tint", "halo", "edge", "fine"] as const;
const VINE_BOTANICAL_PARTS = ["leaf", "flower", "bud", "flowerStem", "leafStem"] as const;
const VINE_PALETTE_KEYS = [...VINE_PARTS, ...VINE_BOTANICAL_PARTS, "base"] as const;

function resolveVinePalette(source?: Partial<Record<VinePart | VineBotanicalPart | "base", string>>): VinePalette {
  void probeVersion.value;
  const out: VinePalette = {};
  if (!source) return out;
  for (const part of VINE_PALETTE_KEYS) {
    const raw = source[part]?.trim();
    if (!raw) continue;
    const rgba = readColor(raw);
    if (rgba) out[part] = { color: [rgba[0], rgba[1], rgba[2]], alpha: rgba[3] };
  }
  return out;
}

const vinePalette = computed<VinePalette>(() => resolveVinePalette(props.vineColors));
const vinePopoutPalette = computed<VinePalette>(() => resolveVinePalette(props.vinePopoutColors));
const textureEmphasis = computed(
  () =>
    Boolean(props.textureColor?.trim()) ||
    props.textureTone !== "auto" ||
    (overlay.value === "vine" &&
      (paletteHasColors(props.vineColors) ||
        paletteHasColors(props.vinePopoutColors))),
);
/** A coloured vine has to read as that colour, not as a tint over the wall. */
const vineOpacity = computed(() =>
  textureEmphasis.value ? Math.max(textureOpacity.value, 0.9) : textureOpacity.value,
);

const wall = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const vineCanvas = ref<HTMLCanvasElement | null>(null);
const vineBloomLayer = ref<HTMLElement | null>(null);
const vineBudLayer = ref<HTMLElement | null>(null);
const vinePopBloomLayer = ref<HTMLElement | null>(null);
const vinePopBudLayer = ref<HTMLElement | null>(null);
const vinePopBloomStyle = computed(() => {
  const portal = vinePopPortal.value;
  if (!portal) return undefined;
  // The pop-out layer is teleported to body, so the wall's CSS variable never
  // reaches it; carry the bloom strength on the element itself.
  return {
    left: `${portal.left}px`,
    right: "auto",
    top: `${portal.top}px`,
    width: `${portal.width}px`,
    height: `${portal.height}px`,
    "--_bloom-alpha": Math.min(1, bloomAlpha.value).toFixed(2),
  };
});
const vinePopBudStyle = computed(() => {
  const portal = vinePopPortal.value;
  if (!portal) return undefined;
  return {
    left: `${portal.left}px`,
    right: "auto",
    top: `${portal.top}px`,
    width: `${portal.width}px`,
    height: `${portal.height}px`,
    "--_bloom-alpha": Math.min(1, budAlpha.value).toFixed(2),
  };
});
// 临时调试：泛光强度/半径滑块，确认观感后删除。
const BLOOM_DEBUG = false;
const bloomAlpha = ref(0.28);
const bloomRadius = ref(1.4);
const budAlpha = ref(0.44);
const budRadius = ref(1.6);
const bloomScale = { value: 1 };
watch([scheme, bloomRadius], () => {
  bloomScale.value = bloomRadius.value;
});
watch(scheme, () => {
  const light = scheme.value === "light";
  bloomAlpha.value = light ? 0.14 : 0.28;
  budAlpha.value = light ? 0.22 : 0.44;
  bloomRadius.value = light ? 0.8 : 1.4;
  budRadius.value = light ? 0.9 : 1.6;
}, { immediate: true });
// Two additive layers: blossoms and buds carry their own opacity, so either
// slider moves its own dots without being capped by the other kind.
const vineBloomStyle = computed(() => ({
  "--_bloom-alpha": Math.min(1, bloomAlpha.value).toFixed(2),
}));
const vineBudBloomStyle = computed(() => ({
  "--_bloom-alpha": Math.min(1, budAlpha.value).toFixed(2),
}));
const vinePopOutsideCanvas = ref<HTMLCanvasElement | null>(null);
const vineGhost = ref<HTMLCanvasElement | null>(null);
const litGrid = ref<HTMLElement | null>(null);
const litTexture = ref<HTMLElement | null>(null);
const texturePressLayers = ref<HTMLElement[]>([]);
const vineHalo = ref<HTMLElement | null>(null);
const litRibbons = ref<SVGElement | null>(null);
const ribbonPressLayers = ref<SVGElement[]>([]);
const ribbonSvg = ref<SVGElement | null>(null);

function setRibbonPressLayer(element: unknown, index: number): void {
  if (element instanceof SVGElement) ribbonPressLayers.value[index] = element;
}
/** Set once a frame has been drawn, so the card is never shown empty. */
const painted = ref(false);
/** Horizontal origin of the wall's light, kept in sync with its aspect. */
const wallLightX = ref(80);
/** Set after the first vine frame, so the garden fades in as a whole. */
const vineReady = ref(false);
/** Ripple waits until the vine's 900 ms fade-in has finished. */
const rippleReady = ref(false);
/** Ramp from 0 to 1 once the vine is visible, so the ripple eases in instead of popping. */
const rippleGain = ref(0);
/** Drops to 0 while the page is leaving, so the ripple fades with the vines. */
const leavingGain = ref(1);

/** Shape fragments used by the generated overlays. */
const LEAF_PATH =
  "M0 0 C -7 -10 -11 -24 -9 -35 C -8 -44 -3 -47 0 -43 C 3 -47 8 -44 9 -35 C 11 -24 7 -10 0 0 Z";

const PETAL_PATH =
  "M0 -6 C -13 -14 -20 -30 -15 -40 C -11 -47 -4 -46 0 -39 C 4 -46 11 -47 15 -40 C 20 -30 13 -14 0 -6 Z";

/**
 * One texture tile, painted as a mask. Every motif belongs to a cell of a
 * grid anchored at the wall's centre and is drawn from that cell's own hash,
 * so the layout does not depend on the wall's size: a resize only reveals or
 * crops at the edges. Crowding is settled per cell as well (Matérn III): a
 * motif survives unless a surviving neighbour of higher rank covers it.
 */
type TextureCandidate = {
  x: number;
  y: number;
  radius: number;
};

type TextureCell = TextureCandidate & {
  rank: number;
  random: () => number;
};

function textureRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    state = Math.imul(state ^ (state >>> 15), 0x735a2d97);
    state ^= state >>> 15;
    return (state >>> 0) / 0x100000000;
  };
}

function textureCellHash(seed: number, column: number, row: number): number {
  let hash = Math.imul(seed ^ column, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13) ^ row, 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function textureOverlapRatio(first: TextureCandidate, second: TextureCandidate): number {
  const distance = Math.hypot(first.x - second.x, first.y - second.y);
  const firstRadius = first.radius;
  const secondRadius = second.radius;
  if (distance >= firstRadius + secondRadius) return 0;
  if (distance <= Math.abs(firstRadius - secondRadius)) return 1;
  const firstAngle = Math.acos(
    Math.min(
      1,
      Math.max(-1, (distance ** 2 + firstRadius ** 2 - secondRadius ** 2) / (2 * distance * firstRadius)),
    ),
  );
  const secondAngle = Math.acos(
    Math.min(
      1,
      Math.max(-1, (distance ** 2 + secondRadius ** 2 - firstRadius ** 2) / (2 * distance * secondRadius)),
    ),
  );
  const triangle = Math.sqrt(
    Math.max(
      0,
      (-distance + firstRadius + secondRadius) *
        (distance + firstRadius - secondRadius) *
        (distance - firstRadius + secondRadius) *
        (distance + firstRadius + secondRadius),
    ),
  );
  const intersection = firstRadius ** 2 * firstAngle + secondRadius ** 2 * secondAngle - triangle / 2;
  return Math.min(1, intersection / (Math.PI * Math.min(firstRadius, secondRadius) ** 2));
}

function textureClash(first: TextureCandidate, second: TextureCandidate): boolean {
  const distance = Math.hypot(first.x - second.x, first.y - second.y);
  return distance < (first.radius + second.radius) * 0.68 || textureOverlapRatio(first, second) > 0.8;
}

/**
 * Motifs whose footprint touches the `width` x `height` window centred on
 * the origin. `spacing` is the cell pitch, `reach` the largest radius.
 */
function scatterTexture(
  seed: number,
  width: number,
  height: number,
  spacing: number,
  reach: number,
  radius: (random: () => number) => number,
): TextureCell[] {
  const cells = new Map<string, TextureCell>();
  const cell = (column: number, row: number): TextureCell => {
    const key = `${column},${row}`;
    let found = cells.get(key);
    if (!found) {
      const random = textureRandom(textureCellHash(seed, column, row));
      const x = (column + random()) * spacing;
      const y = (row + random()) * spacing;
      const rank = random();
      found = { x, y, rank, radius: radius(random), random };
      cells.set(key, found);
    }
    return found;
  };
  const range = Math.ceil((reach * 2) / spacing);
  const alive = new Map<string, boolean>();
  const survives = (column: number, row: number): boolean => {
    const key = `${column},${row}`;
    const known = alive.get(key);
    if (known !== undefined) return known;
    const self = cell(column, row);
    let result = true;
    for (let dx = -range; dx <= range && result; dx += 1) {
      for (let dy = -range; dy <= range; dy += 1) {
        if (!dx && !dy) continue;
        const other = cell(column + dx, row + dy);
        // Only higher ranks can remove a motif, so this recursion climbs and ends.
        if (other.rank > self.rank && textureClash(self, other) && survives(column + dx, row + dy)) {
          result = false;
          break;
        }
      }
    }
    alive.set(key, result);
    return result;
  };
  const kept: TextureCell[] = [];
  const left = Math.floor((-width / 2 - reach) / spacing);
  const right = Math.floor((width / 2 + reach) / spacing);
  const top = Math.floor((-height / 2 - reach) / spacing);
  const bottom = Math.floor((height / 2 + reach) / spacing);
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const found = cell(column, row);
      if (Math.abs(found.x) > width / 2 + found.radius || Math.abs(found.y) > height / 2 + found.radius) continue;
      if (survives(column, row)) kept.push(found);
    }
  }
  return kept;
}

/** Tiles are drawn over a frame rounded up to this step, so most resizes reuse them. */
const TEXTURE_FRAME_STEP = 256;

function textureFrameSize(size: number): number {
  return Math.ceil(Math.max(1, size) / TEXTURE_FRAME_STEP) * TEXTURE_FRAME_STEP;
}

/**
 * Motifs per `cellSize` square at density 1, and how much denser the hashed
 * grid has to be for that many to survive the crowding test.
 */
const TEXTURE_COUNTS = {
  sakura: { count: 9, fill: 1.05 },
  petals: { count: 13, fill: 1.2 },
  stars: { count: 15, fill: 1 },
} as const;

function textureTile(
  kind: OverlayKind,
  filled: boolean,
  seed: number,
  frameWidth: number,
  frameHeight: number,
  cellSize: number,
  density: number,
): string {
  const width = Math.max(1, frameWidth || 320);
  const height = Math.max(1, frameHeight || 320);
  const scale = Math.max(0.2, cellSize / 320);
  const paint = filled
    ? 'fill="#000" stroke="#000" stroke-width="1.1"'
    : 'fill="none" stroke="#000" stroke-width="2.3" stroke-linejoin="round"';
  const blossomPaint = 'fill="#000" fill-opacity="0.3" stroke="#000" stroke-width="1.1"';
  const petal = (turn: number, scale: number, path = PETAL_PATH) =>
    `<path d="${path}" transform="rotate(${turn.toFixed(1)}) scale(${scale.toFixed(3)})" ${paint}/>`;
  const blossomPetal = (turn: number, scale: number) =>
    `<path d="${PETAL_PATH}" transform="rotate(${turn}) scale(${scale.toFixed(3)})" ${blossomPaint}/>`;
  const leaf = (turn: number, scale: number) => petal(turn, scale, LEAF_PATH);
  const blossom = (x: number, y: number, r: number, turn: number) =>
    `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})">${[0, 72, 144, 216, 288]
      .map((rotation) => blossomPetal(rotation, r / 44))
      .join("")}<circle cx="0" cy="0" r="${(r * 0.09).toFixed(1)}" ${blossomPaint}/></g>`;
  const sparkle = (x: number, y: number, r: number) =>
    `<path d="M0 ${(-r).toFixed(2)} Q 1.2 -1.2 ${r.toFixed(2)} 0 Q 1.2 1.2 0 ${r.toFixed(2)} Q -1.2 1.2 ${(-r).toFixed(2)} 0 Q -1.2 -1.2 0 ${(-r).toFixed(2)} Z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" fill="#000"/>`;
  const dot = (x: number, y: number, r: number) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#000"/>`;
  if (kind === "lace" || kind === "vine") return "";

  let kindSeed = 0;
  for (const character of kind) kindSeed = (kindSeed * 31 + character.charCodeAt(0)) >>> 0;
  const centreX = width / 2;
  const centreY = height / 2;
  let body = "";
  if (kind === "sakura" || kind === "petals" || kind === "stars") {
    if (density <= 0) return "";
    const { count, fill } = TEXTURE_COUNTS[kind];
    const spacing = cellSize / Math.sqrt(count * density * fill);
    const leafScale = (random: () => number) => (0.24 + random() * 0.5) * 1.45 * scale;
    const sizes = {
      sakura: { radius: (random: () => number) => (14 + random() * 30) * scale, reach: 44 * scale },
      petals: { radius: (random: () => number) => 47 * leafScale(random), reach: 47 * 0.74 * 1.45 * scale },
      stars: { radius: (random: () => number) => (4 + random() * 16) * scale, reach: 20 * scale },
    }[kind];
    const cells = scatterTexture(seed ^ kindSeed, width, height, spacing, sizes.reach, sizes.radius);
    body = cells
      .map(({ x, y, radius, random }) => {
        const px = x + centreX;
        const py = y + centreY;
        if (kind === "sakura") return blossom(px, py, radius, random() * 360);
        if (kind === "petals") {
          return `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)})">${leaf(random() * 360, radius / 47)}</g>`;
        }
        return sparkle(px, py, radius);
      })
      .join("");
  } else {
    const columnSpacing = Math.max(12, 40 * scale);
    const rowSpacing = Math.max(14, 46 * scale);
    const radius = Math.max(1, 2.2 * scale);
    const rows = Math.ceil(height / 2 / rowSpacing) + 1;
    const columns = Math.ceil(width / 2 / columnSpacing) + 1;
    const dots: string[] = [];
    for (let row = -rows; row <= rows; row += 1) {
      const shift = (Math.abs(row) % 2) * 0.5;
      for (let column = -columns; column <= columns; column += 1) {
        dots.push(dot(centreX + (column + shift) * columnSpacing, centreY + row * rowSpacing, radius));
      }
    }
    body = dots.join("");
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Gradient ids must be unique per wall, since several can share a page. */
let ribbonCounter = 0;
void ++ribbonCounter;

/** Wall size in CSS px, used to lay the ribbons out edge to edge. */
const ribbonSize = ref({ width: 0, height: 0 });
/** The wall size the lace was picked for; a resize stretches it until it passes the stretch limit. */
const ribbonLayout = ref({ width: 0, height: 0 });
/** The page board seed; every wall on the page follows it unless the tag fixes one. */
const pageSeed = ref(VINE_DEFAULT_SEED);
/** The board seed is primary: flow, lace, texture and vines all derive from it. */
const boardSeed = computed(() => (props.seed === undefined ? pageSeed.value : normalizeVineSeed(props.seed)));
/** Vines get their own sequence, derived deterministically from the board seed. */
const vineSeed = computed(() => deriveVineSeed(boardSeed.value));
/** Lace and texture use the board seed directly. */
const ribbonSeed = computed(() => normalizeVineSeed(boardSeed.value));
const fieldSeedOffset = computed(() => fluidSeedOffset(boardSeed.value));
let loggedSeed = "";
/** Reproducing a report needs the exact numbers that produced it. */
function logSeeds(): void {
  if (!props.debug) return;
  const key = `${boardSeed.value}/${vineSeed.value}`;
  if (key === loggedSeed) return;
  loggedSeed = key;
  const seeds = { board: boardSeed.value, vine: vineSeed.value };
  if (typeof window === "undefined") return;
  (window as unknown as Record<string, unknown>).__akariFluidSeeds = seeds;
  console.info(
    `[akari-fluid] board seed ${seeds.board}, vine seed ${seeds.vine} `
    + `— pass seed="${seeds.board}" to reproduce`,
  );
}
watch([boardSeed, vineSeed, () => props.debug], logSeeds, { immediate: true });
const vinePopoutSwitch = ref(false);
/** Edges a 出屏 shoot may leave by, as `1 << edge` bits; 0 keeps the vines inside. */
const vinePopEdges = ref(0);
const vineBleed = ref({ left: 0, top: 0, right: 0, bottom: 0 });
const vinePopout = computed(() => {
  if (props.popout !== "auto") return props.popout !== false;
  if (props.surface === "backdrop") return false;
  // Configuring the pop-out palette is an explicit request for the split view,
  // even if the stored playground toggle is still off.
  if (props.vinePopoutBlend !== undefined || paletteHasColors(props.vinePopoutColors)) return true;
  return vinePopoutSwitch.value;
});
const vineInward = computed(() =>
  props.inward === "auto"
    ? props.surface === "backdrop"
      ? false
      : vinePopout.value
    : props.inward !== false,
);
/** The safe zone the vines were planned around, in plan px about the centre (y up). */
let vinePlannedKeep: VineRect[] = [];
const vineCanvasStyle = computed(() => {
  const { left, top, right, bottom } = vineBleed.value;
  if (left + top + right + bottom <= 0) return undefined;
  const radius = wall.value ? Number.parseFloat(getComputedStyle(wall.value).borderTopLeftRadius) || 0 : 0;
  return {
    left: `${-left}px`,
    right: "auto",
    top: `${-top}px`,
    width: `calc(100% + ${left + right}px)`,
    height: `calc(100% + ${top + bottom}px)`,
    // The wall layer may overflow into its bleed for pop-out geometry; keep
    // ordinary wall vines inside the card even if a browser misses the shader
    // clip at the rounded corners.
    clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`,
  };
});

// The bloom dots are projected in canvas pixels, so their layer must share the
// canvas bleed box instead of the card box; otherwise every dot is offset.
const vineBloomBoxStyle = computed(() => {
  const { left, top, right, bottom } = vineBleed.value;
  if (left + top + right + bottom <= 0) return undefined;
  const radius = wall.value ? Number.parseFloat(getComputedStyle(wall.value).borderTopLeftRadius) || 0 : 0;
  return {
    left: `${-left}px`,
    right: "auto",
    top: `${-top}px`,
    width: `calc(100% + ${left + right}px)`,
    height: `calc(100% + ${top + bottom}px)`,
    clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`,
  };
});

const vinePopPortal = ref<{
  left: number;
  top: number;
  width: number;
  height: number;
  wallWidth: number;
  wallHeight: number;
  radius: number;
  bleedLeft: number;
  bleedTop: number;
} | null>(null);

/**
 * The pop-out shoots are painted on a body-level canvas so their blend mode can
 * see the page behind it. Its position is kept in document coordinates and
 * refreshed on scroll while the wall is sticky in the playground.
 */
function updateVinePopPortal(): void {
  const element = wall.value;
  if (!element) {
    vinePopPortal.value = null;
    return;
  }
  const rect = element.getBoundingClientRect();
  const { left, top, right, bottom } = vineBleed.value;
  const width = rect.width + left + right;
  const height = rect.height + top + bottom;
  const current = vinePopPortal.value;
  // The canvas mirrors the page surface's translation through a CSS variable,
  // so the measurement below drops that translation: the rect already carries
  // it while the page moves, and keeping both would count it twice.
  const rootStyle = document.documentElement.style;
  const pageX = Number.parseFloat(rootStyle.getPropertyValue("--akari-ui-page-translate-x")) || 0;
  const pageY = Number.parseFloat(rootStyle.getPropertyValue("--akari-ui-page-translate-y")) || 0;
  // The corner only changes when the box does, so a sliding wall measured every
  // frame does not have to resolve its style again.
  const radius =
    current && current.width === width && current.height === height
      ? current.radius
      : Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
  const next = {
    left: rect.left + window.scrollX - left - pageX,
    top: rect.top + window.scrollY - top - pageY,
    width,
    height,
    wallWidth: rect.width,
    wallHeight: rect.height,
    radius,
    bleedLeft: left,
    bleedTop: top,
  };
  if (
    current &&
    current.left === next.left &&
    current.top === next.top &&
    current.width === next.width &&
    current.height === next.height &&
    current.wallWidth === next.wallWidth &&
    current.wallHeight === next.wallHeight &&
    current.radius === next.radius &&
    current.bleedLeft === next.bleedLeft &&
    current.bleedTop === next.bleedTop
  ) {
    return;
  }
  vinePopPortal.value = next;
}

/**
 * Keeps the pop-out canvas on the wall while the layout moves it without
 * resizing it: a pinned drawer opening or closing slides a width-capped wall
 * sideways, and no resize observer fires for that.
 */
function syncVinePopPortal(): void {
  if (overlay.value !== "vine" || !vinePopPortal.value) return;
  updateVinePopPortal();
}

/** Keep the body-level pop-out canvas aligned while a sticky preview scrolls. */
function onPageScroll(): void {
  if (overlay.value === "vine") updateVinePopPortal();
}

/** The pop-out canvas sits above the page, so its hole matches the wall exactly. */
const vinePopOutsideCanvasStyle = computed(() => {
  const portal = vinePopPortal.value;
  if (!portal) return undefined;
  return {
    left: `${portal.left}px`,
    right: "auto",
    top: `${portal.top}px`,
    width: `${portal.width}px`,
    height: `${portal.height}px`,
    mixBlendMode: vinePopoutBlendMode.value,
  };
});



const ribbons = computed<FluidRibbon[]>(() =>
  overlay.value === "lace" && ribbonSize.value.width > 0
    ? buildFluidRibbons(ribbonSize.value.width, ribbonSize.value.height, ribbonSeed.value, 6, ribbonLayout.value)
    : [],
);

function ribbonOccluders(ribbon: FluidRibbon): FluidRibbon[] {
  return ribbons.value.filter((other) => other.layer > ribbon.layer);
}

/**
 * Which edges have room for 出屏 shoots. A canvas that reached past the side
 * of the viewport would make the page scroll sideways, so those stay shut.
 */
function measureVinePopEdges(): number {
  const element = wall.value;
  if (!vinePopout.value || overlay.value !== "vine" || !element) return 0;
  const rect = element.getBoundingClientRect();
  const reach = vinePopBleed(rect.width, rect.height);
  const viewport = document.documentElement.clientWidth;
  let edges = VINE_POP_ALL;
  if (rect.left - reach < 0) edges &= ~0b0001;
  if (rect.right + reach > viewport) edges &= ~0b0100;
  updateVinePopPortal();
  return edges;
}

/** Room left around what is written on the wall, px. */
const VINE_KEEP_PAD = 12;
/** How far the written content may outgrow the zone it was planned around before the vines are re-planned, px. */
const VINE_KEEP_SLACK = 16;

/** One CSS inset (`top right bottom left`, px or %) as a rect in wall px about the centre, y up. */
function vineInsetRect(inset: string, width: number, height: number): VineRect | null {
  const parts = inset.trim().split(/\s+/);
  if (!parts[0] || parts.length > 4) return null;
  const [top, right = top, bottom = top, left = right] = parts;
  const length = (value: string, span: number): number => {
    const match = /^(-?\d*\.?\d+)(px|%)?$/.exec(value);
    if (!match) return Number.NaN;
    return match[2] === "%" ? (Number(match[1]) / 100) * span : Number(match[1]);
  };
  const insets = [length(top, height), length(right, width), length(bottom, height), length(left, width)];
  if (insets.some((value) => !Number.isFinite(value))) return null;
  const rect = {
    x0: insets[3]! - width / 2,
    x1: width / 2 - insets[1]!,
    y0: insets[2]! - height / 2,
    y1: height / 2 - insets[0]!,
  };
  return rect.x1 > rect.x0 && rect.y1 > rect.y0 ? rect : null;
}

/** The text and controls written on the wall, each as a tight rect padded by `VINE_KEEP_PAD`. */
function measureVineContent(frame: DOMRect): VineRect[] {
  const centreX = frame.left + frame.width / 2;
  const centreY = frame.top + frame.height / 2;
  const rects: VineRect[] = [];
  const range = document.createRange();
  for (const block of wall.value?.querySelectorAll<HTMLElement>(".akari-fluid-wall__block") ?? []) {
    const parts = block.children.length ? Array.from(block.children) : [block];
    for (const part of parts) {
      // The range hugs the text, where the element box would take the whole measure.
      range.selectNodeContents(part);
      let box: DOMRect = range.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) box = part.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) continue;
      rects.push({
        x0: box.left - VINE_KEEP_PAD - centreX,
        x1: box.right + VINE_KEEP_PAD - centreX,
        y0: centreY - box.bottom - VINE_KEEP_PAD,
        y1: centreY - box.top + VINE_KEEP_PAD,
      });
    }
  }
  range.detach();
  return rects;
}

function unionRect(a: VineRect, b: VineRect): VineRect {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

function rectArea(rect: VineRect): number {
  return (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
}

/** Merges rects that touch, then the cheapest pairs, until the shader can take them all. */
function mergeVineKeep(input: VineRect[]): VineRect[] {
  const rects = input.slice();
  for (;;) {
    let best: [number, number] | null = null;
    let bestCost = Infinity;
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i]!;
        const b = rects[j]!;
        const touching = a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
        const cost = touching ? -1 : rectArea(unionRect(a, b)) - rectArea(a) - rectArea(b);
        if (cost < bestCost) {
          bestCost = cost;
          best = [i, j];
        }
      }
    }
    if (!best || (bestCost >= 0 && rects.length <= VINE_MAX_KEEP)) return rects;
    const [i, j] = best;
    rects[i] = unionRect(rects[i]!, rects[j]!);
    rects.splice(j, 1);
  }
}

/** Rects outside the wall that 出屏 shoots must keep clear of, in wall px about its centre. */
function measureVineOutsideKeep(): VineRect[] {
  const option = props.outsideSafeZone;
  const frame = canvas.value?.getBoundingClientRect();
  if (!frame || frame.width < 1 || frame.height < 1 || option === false || option === "none" || option === undefined) return [];
  const entries = option === true ? [] : typeof option === "string" ? option.split(",") : option;
  const rects: VineRect[] = [];
  for (const entry of entries) {
    if (entry.trim() === "auto" || entry.trim() === "") continue;
    const rect = vineInsetRect(entry, frame.width, frame.height);
    if (rect) rects.push(rect);
  }
  return mergeVineKeep(rects);
}

/** The safe zone as the wall is laid out now, in wall px about its centre (y up). */
function measureVineKeep(): VineRect[] {
  const option = props.safeZone;
  const frame = canvas.value?.getBoundingClientRect();
  if (option === false || option === "none" || !frame || frame.width < 1 || frame.height < 1) return [];
  const entries =
    option === true || option === undefined
      ? ["auto"]
      : typeof option === "string"
        ? option.split(",")
        : option;
  const rects: VineRect[] = [];
  for (const entry of entries) {
    if (entry.trim() === "auto") rects.push(...measureVineContent(frame));
    else {
      const rect = vineInsetRect(entry, frame.width, frame.height);
      if (rect) rects.push(rect);
    }
  }
  return mergeVineKeep(rects);
}

function scaleVineKeep(rects: readonly VineRect[], sx: number, sy: number): VineRect[] {
  return rects.map((rect) => ({ x0: rect.x0 * sx, x1: rect.x1 * sx, y0: rect.y0 * sy, y1: rect.y1 * sy }));
}

/**
 * Hands the wall's safe zone to the vines as it is now. Vines that end up
 * inside it fade out; once the content has outgrown the zone they were
 * planned around, the wall gets a fresh plan around the new one.
 */
function syncVineKeep(): boolean {
  if (!vineScene) return false;
  const keep = measureVineKeep();
  vineScene.setKeep(keep);
  vinePopOutsideScene?.setKeep(keep);
  const { width, height } = ribbonSize.value;
  if (!(width > 0 && height > 0)) return false;
  const planned = scaleVineKeep(keep, vineScene.planWidth / width, vineScene.planHeight / height);
  return planned.some(
    (rect) =>
      !vinePlannedKeep.some(
        (zone) =>
          rect.x0 >= zone.x0 - VINE_KEEP_SLACK &&
          rect.x1 <= zone.x1 + VINE_KEEP_SLACK &&
          rect.y0 >= zone.y0 - VINE_KEEP_SLACK &&
          rect.y1 <= zone.y1 + VINE_KEEP_SLACK,
      ),
  );
}

let vineKeepDrifted = false;

/** Re-measures the safe zone after the written content has moved. */
function checkVineKeep(): void {
  if (!vineScene) return;
  vineKeepDrifted = syncVineKeep();
  if (vineKeepDrifted) scheduleVineReplan();
  if (!frame) draw();
}

/**
 * Re-plans when the wall has moved into or out of room for its shoots. Styles
 * and fonts can still be settling when the wall mounts, so this runs on any
 * layout change that could move it, not only on a window resize.
 */
function checkVinePopEdges(): void {
  const edges = measureVinePopEdges();
  if (edges === vinePopEdges.value) return;
  // Shoots are planned after the wall, so planning at the same size keeps
  // every vine that was already there in place.
  rebuildVineScene(currentVinePlan());
  if (!frame) draw();
}

function vineNeedsReplan(): boolean {
  return vineStretched() || vineKeepDrifted;
}

/**
 * A resize stretches the vines and the lace that are already laid out (see
 * `createVine3d` and `buildFluidRibbons`), so dragging a window edge moves
 * them smoothly instead of redrawing the wall every frame. Only once the size
 * has settled this far from the planned one does the wall get a fresh layout,
 * faded in over the old one.
 */
const STRETCH_LIMIT = Math.log(1.3);
const REPLAN_DELAY = 260;
const REPLAN_FADE_MS = 520;
let vineReplanTimer = 0;
let vineFade = 0;

function vineStretched(): boolean {
  return vineScene !== null && stretchedFrom({ width: vineScene.planWidth, height: vineScene.planHeight });
}

function stretchedFrom(plan: { width: number; height: number }): boolean {
  const { width, height } = ribbonSize.value;
  return (
    !(plan.width > 0 && plan.height > 0) ||
    Math.abs(Math.log(width / plan.width)) > STRETCH_LIMIT ||
    Math.abs(Math.log(height / plan.height)) > STRETCH_LIMIT
  );
}

let laceReplanTimer = 0;

function cancelLaceReplan(): void {
  if (laceReplanTimer) window.clearTimeout(laceReplanTimer);
  laceReplanTimer = 0;
}

/**
 * The shader field's frame, in CSS pixels: the field point at the wall's middle
 * and the height one field unit spans. It is taken from the first size the wall
 * settles at and then held, so resizing crops or reveals the field about the
 * middle. Only a height change past the stretch limit re-fits the span, and it
 * eases there (geometrically, so the zoom reads as even) instead of jumping.
 */
const field = { centre: 0.5, span: 0, from: 0, to: 0, since: 0 };
let fieldReplanTimer = 0;

function cancelFieldReplan(): void {
  if (fieldReplanTimer) window.clearTimeout(fieldReplanTimer);
  fieldReplanTimer = 0;
}

function fieldStretched(height: number): boolean {
  return !(field.to > 0) || Math.abs(Math.log(height / field.to)) > STRETCH_LIMIT;
}

/** The span to draw with at `now`, advancing the ease when one is running. */
function fieldSpanAt(now: number): number {
  if (!field.since) return field.span;
  const t = Math.min(1, (now - field.since) / REPLAN_FADE_MS);
  const eased = 1 - (1 - t) ** 3;
  field.span = field.from * (field.to / field.from) ** eased;
  if (t >= 1) {
    field.span = field.to;
    field.since = 0;
  }
  return field.span;
}

function scheduleFieldReplan(): void {
  cancelFieldReplan();
  fieldReplanTimer = window.setTimeout(() => {
    fieldReplanTimer = 0;
    const height = ribbonSize.value.height;
    if (!(height > 0) || !fieldStretched(height)) return;
    field.from = fieldSpanAt(performance.now());
    field.to = height;
    if (reduced || !frame) {
      field.span = height;
      field.since = 0;
      draw();
    } else {
      field.since = performance.now();
    }
  }, REPLAN_DELAY);
}

/** Re-picks the lace for the settled size and fades the new ribbons in. */
function scheduleLaceReplan(): void {
  cancelLaceReplan();
  laceReplanTimer = window.setTimeout(() => {
    laceReplanTimer = 0;
    if (!stretchedFrom(ribbonLayout.value)) return;
    ribbonLayout.value = { ...ribbonSize.value };
    if (reduced || overlay.value !== "lace") return;
    void nextTick(() => {
      for (const svg of [ribbonSvg.value, litRibbons.value]) {
        if (!svg) continue;
        const opacity = getComputedStyle(svg).opacity;
        svg.animate([{ opacity: 0 }, { opacity }], {
          duration: REPLAN_FADE_MS,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
        });
      }
    });
  }, REPLAN_DELAY);
}

function cancelVineReplan(): void {
  if (vineReplanTimer) window.clearTimeout(vineReplanTimer);
  vineReplanTimer = 0;
}

function scheduleVineReplan(): void {
  cancelVineReplan();
  vineReplanTimer = window.setTimeout(() => {
    vineReplanTimer = 0;
    if (vineNeedsReplan()) replanVineScene();
  }, REPLAN_DELAY);
}

/** Copies the old vines into the ghost canvas and fades them out under the new plan. */
function replanVineScene(): void {
  const element = vineCanvas.value;
  const ghost = vineGhost.value;
  const context2d = !reduced && element && ghost && vineScene ? ghost.getContext("2d") : null;
  if (element && ghost && context2d && vineScene) {
    const { left, top, right, bottom } = vineScene.bleed;
    ghost.width = element.width;
    ghost.height = element.height;
    Object.assign(ghost.style, {
      left: `${-left}px`,
      right: "auto",
      top: `${-top}px`,
      width: `calc(100% + ${left + right}px)`,
      height: `calc(100% + ${top + bottom}px)`,
    });
    // Without preserveDrawingBuffer the frame is only readable in the task that drew it.
    vineScene.render();
    context2d.drawImage(element, 0, 0);
    const fade = ++vineFade;
    const timing = { duration: REPLAN_FADE_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" };
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(
      () => {
        if (fade !== vineFade) return;
        ghost.width = 0;
        ghost.height = 0;
      },
      () => undefined,
    );
    rebuildVineScene();
    element.animate([{ opacity: 0 }, { opacity: 1 }], timing);
  } else {
    rebuildVineScene();
  }
  if (!frame) draw();
}

/**
 * The size and safe zone the wall's vines are planned around now, for a
 * rebuild that only adds or drops 出屏 shoots: the base wall comes out the
 * same only if it is planned the same.
 */
function currentVinePlan(): VinePlanSize | undefined {
  if (!vineScene) return undefined;
  return {
    width: vineScene.planWidth,
    height: vineScene.planHeight,
    keep: vineKeepDrifted ? undefined : vinePlannedKeep,
  };
}

interface VinePlanSize {
  width: number;
  height: number;
  /** Safe zone in plan px; measured afresh when left out. */
  keep?: readonly VineRect[];
}


type CreateVine3dFn = typeof import("./vine3d").createVine3d;
let createVine3dFn: CreateVine3dFn | null = null;
let vine3dLoadPromise: Promise<CreateVine3dFn | null> | null = null;

function ensureVine3d(): Promise<CreateVine3dFn | null> {
  if (createVine3dFn) return Promise.resolve(createVine3dFn);
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!vine3dLoadPromise) {
    vine3dLoadPromise = import("./vine3d")
      .then((mod) => {
        createVine3dFn = mod.createVine3d;
        return createVine3dFn;
      })
      .catch(() => null);
  }
  return vine3dLoadPromise;
}

function rebuildVineScene(plan?: VinePlanSize): void {
  if (!gpuEnabled) return;
  cancelVineReplan();
  vineScene?.dispose();
  vineScene = null;
  vinePopOutsideScene?.dispose();
  vinePopOutsideScene = null;
  vinePopEdges.value = measureVinePopEdges();
  vineBleed.value = { left: 0, top: 0, right: 0, bottom: 0 };
  const { width, height } = ribbonSize.value;
  if (overlay.value !== "vine" || textureOpacity.value <= 0 || !vineCanvas.value || width < 1 || height < 1) {
    return;
  }
  if (!createVine3dFn) {
    void ensureVine3d().then((loader) => {
      if (loader && overlay.value === "vine" && gpuEnabled) {
        rebuildVineScene(plan);
        if (!frame) draw();
      }
    });
    return;
  }
  const planWidth = plan?.width ?? width;
  const planHeight = plan?.height ?? height;
  const keep = measureVineKeep();
  vinePlannedKeep = plan?.keep ? [...plan.keep] : scaleVineKeep(keep, planWidth / width, planHeight / height);
  vineKeepDrifted = false;
  const sharedOptions = {
    popout: vinePopEdges.value,
    inward: vineInward.value,
    strongFill: textureEmphasis.value,
    // The texture colour's alpha belongs to the flat overlay; the vine has its own per-part alpha.
    colorAlpha: 1,
    bloomScale,
    budBloom: { alpha: budAlpha, radius: budRadius },
    colors: vinePalette.value,
    rippleStrength: liveRippleStrength.value,
    rippleSpeed: rippleSpeed.value,
    rippleSize: rippleSize.value,
    rippleRings: rippleRings.value,
    rippleSway: rippleSway.value,
    glow: vineGlow.value,
    shadowStrength: shadowStrength.value,
    shadowSize: shadowSize.value,
    shadowColor: shadowColorRgb.value ?? undefined,
    shadowAngle: shadowAngle.value,
    shadowBlur: shadowBlur.value,
    wallShadowStrength: wallShadowStrength.value,
    wallShadowSize: wallShadowSize.value,
    wallShadowColor: wallShadowColorRgb.value ?? undefined,
    wallShadowAngle: wallShadowAngle.value,
    wallShadowBlur: wallShadowBlur.value,
    underlayColor: underlayColorRgb.value ?? undefined,
    underlayOpacity: underlayOpacity.value,
    underlayBlend: underlayBlend.value,
    mote: mote.value,
    moteColor: effectiveMoteColor(),
    moteBlend: moteBlend.value,
    lightWall: scheme.value === "light",
    keep: vinePlannedKeep,
    wallKeep: props.wallVinesInSafeZone ? [] : vinePlannedKeep,
    popKeep: scaleVineKeep(measureVineOutsideKeep(), planWidth / width, planHeight / height),
    radius: wall.value ? Number.parseFloat(getComputedStyle(wall.value).borderTopLeftRadius) || 0 : 0,
  } as const;
  vineScene = createVine3dFn(
    vineCanvas.value,
    planWidth,
    planHeight,
    vineSeed.value,
    textureDensity.value * vineDensity.value,
    textureInkRgb(),
    vineOpacity.value,
    { ...sharedOptions, paint: "all", popCut: vinePopSplit.value, bloomLayer: vineBloomLayer.value, budLayer: vineBudLayer.value },
  );

  if (vinePopSplit.value && vinePopOutsideCanvas.value) {
    vinePopOutsideScene = createVine3dFn(
      vinePopOutsideCanvas.value,
      planWidth,
      planHeight,
      vineSeed.value,
      textureDensity.value * vineDensity.value,
      textureInkRgb(),
      vineOpacity.value,
      { ...sharedOptions, paint: "pop", colors: vinePopoutPalette.value, bloomLayer: vinePopBloomLayer.value, budLayer: vinePopBudLayer.value },
    );
  }
  if (planWidth !== width || planHeight !== height || plan?.keep) {
    vineScene.resize(width, height);
    vineScene.setKeep(keep);
    vinePopOutsideScene?.resize(width, height);
    vinePopOutsideScene?.setKeep(keep);
  }
  vineBleed.value = { ...vineScene.bleed };
  updateVinePopPortal();
  if (vineStretched()) scheduleVineReplan();
}

function onBoardSeedChange(event: Event): void {
  pageSeed.value = normalizeVineSeed((event as CustomEvent<unknown>).detail);
}

function onVinePopoutChange(event: Event): void {
  vinePopoutSwitch.value = Boolean((event as CustomEvent<unknown>).detail);
}

/** The tile's own size; it is centred on the wall, so it only changes by whole steps. */
const textureFrameWidth = computed(() => textureFrameSize(ribbonSize.value.width));
const textureFrameHeight = computed(() => textureFrameSize(ribbonSize.value.height));
const textureMask = computed(() =>
  textureTile(
    overlayKind.value,
    textureTone.value === "light",
    ribbonSeed.value,
    textureFrameWidth.value,
    textureFrameHeight.value,
    textureSize.value,
    textureDensity.value,
  ),
);

const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

/** How far, in CSS px, the silk is pushed along a ripple's rings at their crest. */
const WALL_RIPPLE_SHIFT = 16;

/**
 * The flow itself: two levels of warped noise, a curl term that drags the
 * grain along with it, and one swirl that decides where the warm end of the
 * ramp lands. The palette arrives as uniforms, so a theme change repaints the
 * same field instead of rebuilding the program.
 */
const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_grain_resolution;
uniform vec2 u_loops[4];
uniform vec3 u_c1, u_c2, u_c3, u_c4, u_c5;
uniform vec3 u_core, u_halo, u_spark;
uniform vec2 u_light_pos, u_cursor;
uniform float u_light_core, u_light_halo;
uniform float u_vignette, u_grain;
uniform float u_bloom_threshold, u_bloom_range, u_bloom_strength;
uniform float u_glow, u_petal, u_petal_light, u_petal_ink;
uniform float u_sparkle, u_time, u_scale, u_curl, u_warp;
uniform vec2 u_offset;
uniform vec2 u_stretch;
// The field is laid out in CSS pixels about the wall's centre: u_span is the
// height one field unit covers, u_centre the field point at the middle of the
// wall. Both are fixed when the wall first sizes, so a resize crops or reveals
// the field about its middle instead of rescaling it from a corner.
uniform vec2 u_centre;
uniform float u_span;
uniform float u_mote, u_curtain, u_curtain_amt, u_curtain_gain;
// Where 出屏 vines come up through the wall, in the same CSS px about its
// centre: x, y, radius, phase. The silk ripples there as if it were water.
uniform vec4 u_ripples[${VINE_MAX_RIPPLES}];
uniform int u_ripple_count;
uniform float u_ripple_strength;
uniform float u_ripple_speed;
uniform float u_ripple_size;
// A dark wall shows the same highlight far brighter, so it gets less of it.
uniform float u_ripple_light;
// Clicks: xy is the point in uv, z the age in seconds, w the strength. Each
// one grows a ring of soft light and a quick central bloom.
uniform int u_press_count;
uniform vec4 u_press[6];
uniform float u_press_reach[6];
uniform float u_press_size, u_press_softness, u_press_gain;

out vec4 fragColor;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float amp = 0.6;
  for (int i = 0; i < 1; i++) {
    v += amp * snoise(p);
    p = p * 2.0 + vec3(100.0);
    amp *= 0.4;
  }
  return v;
}

float fluidNoise(vec2 uv) {
  float n1 = fbm(vec3(uv * 0.6, 0.0) + vec3(u_loops[0].y, 0.0, u_loops[0].x));
  float n2 = fbm(vec3(uv * 0.6 + 5.2, 1.3) + vec3(0.0, u_loops[0].y, u_loops[0].x));
  vec2 w1 = vec2(n1, n2) * 0.6 * u_warp;
  float n3 = fbm(vec3((uv + w1) * 0.7 + 1.7, 3.1) + vec3(u_loops[1].y, 0.0, u_loops[1].x));
  float n4 = fbm(vec3((uv + w1) * 0.7 + 9.2, 5.7) + vec3(0.0, u_loops[1].y, u_loops[1].x));
  vec2 w2 = vec2(n3, n4) * 0.5 * u_warp;
  return fbm(vec3((uv + w1 + w2) * 0.5, 0.0) + vec3(u_loops[2].y, 0.0, u_loops[2].x));
}

vec2 curlish(vec2 uv) {
  float eps = 0.02;
  float n = snoise(vec3(uv * 0.8, 0.0) + vec3(0.0, u_loops[2].y, u_loops[2].x));
  float nx = snoise(vec3((uv + vec2(eps, 0.0)) * 0.8, 0.0) + vec3(0.0, u_loops[2].y, u_loops[2].x));
  float ny = snoise(vec3((uv + vec2(0.0, eps)) * 0.8, 0.0) + vec3(0.0, u_loops[2].y, u_loops[2].x));
  return vec2(-(ny - n) / eps, (nx - n) / eps) * 0.003;
}

/*
 * Three loose five-armed swirls. They bend the sampling domain itself, so the
 * creases of the silk curl into petal-like arms instead of having a flower
 * painted over them.
 */
vec2 petalSwirl(vec2 screen, float strength) {
  vec2 total = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    vec2 centre = vec2(0.15 + 0.38 * float(i), 0.54 + 0.13 * sin(float(i) * 2.1));
    vec2 d = screen - centre;
    float r = length(d) + 0.08;
    float a = atan(d.y, d.x);
    float arm = 0.5 + 0.5 * cos(a * 5.0 + r * 2.2 + float(i));
    total += vec2(-d.y, d.x) / r * arm;
  }
  return total * strength;
}

void main() {
  float aspect = u_resolution.x / u_resolution.y;
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float pressGlow = 0.0;
  float pressRing = 0.0;
  float pressWash = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= u_press_count) break;
    vec4 press = u_press[i];
    vec2 from = (uv - press.xy) * vec2(aspect, 1.0);
    float dist = length(from);
    float t = clamp(press.z / 2.6, 0.0, 1.0);
    float grow = (1.0 - pow(1.0 - t, 2.0)) * 1.6;
    float fade = pow(1.0 - t, 1.25);
    float radius = u_press_reach[i] * u_press_size * (0.03 + 0.97 * grow);
    float washRadius = radius * 1.02;
    float width = u_press_softness * (0.5 + 0.5 * grow);
    pressGlow += exp(-dist * dist * 30.0) * pow(1.0 - t, 2.0) * press.w;
    pressRing += exp(-pow((dist - radius) / max(width, 0.005), 2.0)) * fade * press.w;
    pressWash += (1.0 - smoothstep(washRadius * 0.35, washRadius, dist)) * fade * fade * press.w;
  }
  vec2 css = (uv - 0.5) * u_grain_resolution;
  // Rings running out from each portal: the field is pushed along them, and
  // their slope lit from the upper left like a water surface.
  float rippleSlope = 0.0;
  float rippleWell = 0.0;
  float rippleCrest = 0.0;
  for (int i = 0; i < ${VINE_MAX_RIPPLES}; i++) {
    if (i >= u_ripple_count) break;
    vec4 ripple = u_ripples[i];
    vec2 from = css - ripple.xy;
    float dist = length(from);
    float x = dist / max(ripple.z * u_ripple_size, 0.001);
    if (x >= 1.0) continue;
    vec2 dir = from / max(dist, 0.001);
    float env = (1.0 - x) * (1.0 - x) * smoothstep(0.0, 0.2, x);
    float phase = 6.2831853 * (x * ${VINE_RIPPLE_RINGS.toFixed(2)} - u_time * u_ripple_speed) + ripple.w;
    css += dir * sin(phase) * env * ${WALL_RIPPLE_SHIFT.toFixed(1)} * u_ripple_strength;
    rippleSlope += cos(phase) * env * dot(dir, vec2(-0.55, 0.83)) * u_ripple_strength;
    rippleWell += (1.0 - smoothstep(0.0, 0.3, x)) * u_ripple_strength;
    rippleCrest += pow(0.5 + 0.5 * cos(phase), 3.0) * env * u_ripple_strength;
  }
  vec2 field = css / u_span + u_centre;
  // A very wide wall would otherwise stretch one fold into a broad light/dark
  // half. Give the field more cycles across the width so the masses average.
  float fieldGain = mix(1.0, 1.6, smoothstep(1.8, 3.2, aspect));
  vec2 suv = field * u_scale * u_stretch * fieldGain + u_offset;

  vec2 curl = curlish(suv);
  vec2 uvD = suv + curl * u_curl;
  if (u_petal > 0.0) {
    uvD += petalSwirl(field, 0.2 * u_petal) / max(u_scale, 0.4);
  }
  float f = fluidNoise(uvD);
  float swirl = snoise(vec3(uvD * 0.8 + f * 1.5, 0.0) + vec3(u_loops[3].y, 0.0, u_loops[3].x)) * 0.5 + 0.5;
  float n = f * 0.5 + 0.5;
  // Mirror the broad colour field about the centre on very wide walls: the
  // low-frequency masses are what read as one bright and one dark side, while
  // the curl detail stays asymmetric. Kept faint: a full fold reads as a
  // symmetric wallpaper rather than a flow.
  float mirrorWide = smoothstep(2.2, 3.8, aspect) * 0.22;
  if (mirrorWide > 0.0) {
    vec2 fieldM = vec2(2.0 * u_centre.x - field.x, field.y);
    vec2 suvM = fieldM * u_scale * u_stretch * fieldGain + u_offset;
    vec2 curlM = curlish(suvM);
    vec2 uvDM = suvM + curlM * u_curl;
    if (u_petal > 0.0) {
      uvDM += petalSwirl(fieldM, 0.2 * u_petal) / max(u_scale, 0.4);
    }
    float fM = fluidNoise(uvDM);
    float swirlM = snoise(vec3(uvDM * 0.8 + fM * 1.5, 0.0) + vec3(u_loops[3].y, 0.0, u_loops[3].x)) * 0.5 + 0.5;
    n = mix(n, fM * 0.5 + 0.5, mirrorWide);
    swirl = mix(swirl, swirlM, mirrorWide);
  }

  /*
   * Five-lobed blossoms around a drifting centre, bent by the same noise as the
   * folds. The field is folded into the colour value instead of drawn on top:
   * the masses turn into petal shapes where the silk creases, and vanish into
   * the flow elsewhere, which is the misty look rather than an ornament.
   */
  float petalField = 0.0;
  if (u_petal > 0.0) {
    // A faint swell left where the swirls turn, so the petals also read as a
    // breath of light in the mist rather than only as a change of the folds.
    for (int i = 0; i < 3; i++) {
      vec2 centre = vec2(0.15 + 0.38 * float(i), 0.54 + 0.13 * sin(float(i) * 2.1));
      vec2 pc = (uv - centre) * vec2(aspect, 1.0);
      float pr = length(pc);
      float lobe = 0.5 + 0.5 * cos(atan(pc.y, pc.x) * 5.0 + float(i));
      petalField += smoothstep(mix(0.2, 0.44, lobe) + 0.24, mix(0.2, 0.44, lobe) - 0.16, pr);
    }
    petalField = clamp(petalField * 0.6, 0.0, 1.0);
  }

  // Wide windows: the masses have to run into each other, not sit side by side
  // as patches.
  vec3 col = mix(u_c1, u_c2, smoothstep(0.12, 0.62, n));
  col = mix(col, u_c3, smoothstep(0.24, 0.78, n + swirl * 0.25));
  col = mix(col, u_c4, smoothstep(0.42, 0.95, swirl) * 0.42);
  col = mix(col, u_c5, smoothstep(0.4, 0.9, n * swirl) * 0.28);
  if (u_petal > 0.0) {
    // Faint light inside the blossoms on a dark wall, a faint shade inside them
    // on a pale one: the same shape, read as glow or as depth.
    float bloomShape = smoothstep(0.0, 1.0, petalField);
    col += u_core * bloomShape * u_petal_light * u_petal;
    col = mix(col, u_c3, bloomShape * u_petal_ink * u_petal);
  }

  if (u_curtain_amt > 0.0) {
    // Hanging sheets of light: a band travelling along x, bent by the same
    // noise that shapes the folds, so the edge never reads as a stripe.
    float band = 0.5 + 0.5 * sin(suv.x * 3.1 + u_curtain + (n - 0.5) * 3.4 + suv.y * 0.5);
    // A second, faster comb breaks the first one into strands instead of columns.
    float comb = 0.5 + 0.5 * sin(suv.x * 7.4 - u_curtain * 0.55 + (f - 0.5) * 2.2);
    band = mix(band, comb, 0.4);
    // A wide wall exposes the curtain's phase as one bright side and one dark
    // side. Flatten its swing toward the mean so the width averages out.
    float curtainWide = smoothstep(2.0, 3.6, aspect);
    band = mix(band, 0.5, curtainWide * 0.96);
    // A pale wall cannot take the same swing as a dark one before it clips.
    col *= mix(1.0, mix(1.0 - u_curtain_gain, 1.0 + u_curtain_gain, band), u_curtain_amt);
  }

  vec2 flow = (uvD - suv) * u_span;

  if (u_grain > 0.0) {
    vec2 grain = floor((css + flow) / 5.0);
    col += (hash(grain) * 2.0 - 1.0) * u_grain;
  }

  if (u_sparkle > 0.0) {
    // A lattice that only shifts by a fraction of a cell with the flow: the
    // motes drift, but stay round instead of smearing along the curl.
    vec2 cell = (css + flow * 0.06) / max(u_mote, 1.0);
    float seed = hash(floor(cell) + 17.3);
    float mote = exp(-dot(fract(cell) - 0.5, fract(cell) - 0.5) * 52.0);
    float twinkle = 0.55 + 0.45 * sin(u_time * 1.4 + seed * 40.0);
    col += u_spark * mote * step(0.992, seed) * twinkle * u_sparkle;
  }

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float bloom = smoothstep(u_bloom_threshold - u_bloom_range, u_bloom_threshold + u_bloom_range, luma);
  col += (col * 0.85 + vec3(0.15, 0.145, 0.13)) * bloom * u_bloom_strength;

  // A wide wall exposes the endpoint light as one bright side and one dark
  // side. Pull it toward the middle and let its halo cover the width instead.
  float wide = smoothstep(1.25, 2.4, aspect);
  vec2 lightUv = mix(u_light_pos, vec2(0.5, u_light_pos.y), wide);
  float lightAspect = mix(min(aspect, 2.0), 1.0, wide);
  float ld = length((uv - lightUv) * vec2(lightAspect, 1.0));
  col += u_core * exp(-ld * ld * 7.0) * u_light_core;
  col += u_halo * exp(-ld * 2.4) * u_light_halo;

  float vig = 1.0 - smoothstep(0.35, 0.75, length(uv - 0.5));
  // A soft light under the pointer, wide and weak: it lifts the flow without
  // turning into a spotlight. Added before the vignette so corners still sink.
  float gd = length((uv - u_cursor) * vec2(aspect, 1.0));
  float g2 = gd * gd;
  col += u_core * u_glow * exp(-g2 * 3.4) * 0.32;

  // The ripples catch the light on the near side of each ring and along every
  // crest, and the wall dips a little where the vine comes through it.
  col += u_core * u_ripple_light * (max(rippleSlope, 0.0) * 0.1 + rippleCrest * 0.035);
  col *= 1.0 - max(-rippleSlope, 0.0) * 0.05 - min(rippleWell, 1.0) * 0.035;

  col += pressGlow * 0.38 * u_core * u_press_gain;
  col += (pressRing * 0.5 + pressWash * 0.14) * u_halo * u_press_gain;

  col = mix(col * (1.0 - u_vignette), col, vig);

  fragColor = vec4(col, 1.0);
}`;

const UNIFORMS = [
  "u_resolution",
  "u_grain_resolution",
  "u_loops",
  "u_c1",
  "u_c2",
  "u_c3",
  "u_c4",
  "u_c5",
  "u_core",
  "u_halo",
  "u_spark",
  "u_light_pos",
  "u_cursor",
  "u_glow",
  "u_petal",
  "u_petal_light",
  "u_petal_ink",
  "u_light_core",
  "u_light_halo",
  "u_vignette",
  "u_grain",
  "u_bloom_threshold",
  "u_bloom_range",
  "u_bloom_strength",
  "u_sparkle",
  "u_time",
  "u_scale",
  "u_curl",
  "u_warp",
  "u_offset",
  "u_stretch",
  "u_centre",
  "u_span",
  "u_mote",
  "u_curtain",
  "u_curtain_amt",
  "u_curtain_gain",
  "u_ripples",
  "u_ripple_count",
  "u_ripple_strength",
  "u_ripple_speed",
  "u_ripple_size",
  "u_ripple_light",
  "u_press_count",
  "u_press",
  "u_press_reach",
  "u_press_size",
  "u_press_softness",
  "u_press_gain",
] as const;

type UniformName = (typeof UNIFORMS)[number];

/** Tokens the shader's palette is built from. */
const TOKEN_NAMES = [
  "primary",
  "primary-container",
  "secondary",
  "secondary-container",
  "tertiary",
  "tertiary-container",
  "surface-container-lowest",
  "surface-container",
  "on-surface",
] as const;

/** The shader draws once per display frame: it reads the clock, it does not step. */
const FRAME_INTERVAL = 1000 / 60;
/** The vine is a whole scene of its own and keeps the cadence it was tuned at. */
const VINE_FRAME_INTERVAL = 1000 / 30;
/** Let the page settle for a moment before the garden fades in on first load. */
const VINE_READY_DELAY = 600;
const LIGHT_POSITIONS = { start: 0.2, center: 0.5, end: 0.82 } as const;

let context: WebGL2RenderingContext | null = null;
/** The detector runs once; until it says yes, no WebGL work is started. */
let gpuEnabled = false;
let program: WebGLProgram | null = null;
let vineScene: Vine3dController | null = null;
let vinePopOutsideScene: Vine3dController | null = null;
let locations = new Map<UniformName, WebGLUniformLocation | null>();
let palette: FluidPalette = fluidPalette(FLUID_FALLBACK_TOKENS.light, "light");
let frame = 0;
let drawnAt = 0;
/** When the next draw is due; sharing the leftover keeps the cadence honest. */
let dueAt = 0;
let elapsed = 0; /* seconds */
let vineReadyTimer = 0;
let rippleReadyTimer = 0;
/** The garden waits for the page to finish hydrating before it fades in. */
let pageReady = false;
let rippleRampStart = -1;
/** The pointer drags the field and the light a little, so the wall answers it. */
const pointer = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 };
/** The glow reads this raw position: easing it made the light trail the cursor. */
const cursor = { x: 0.5, y: 0.5 };
/** Clicks leave expanding rings of soft light on the wall. */
const PRESS_MAX = 6;
const PRESS_LIFE = 2.6;
const PRESS_SIZE = 1.15;
const presses: { x: number; y: number; at: number; strength: number; reach: number }[] = [];
const pressData = new Float32Array(PRESS_MAX * 4);
const pressReachData = new Float32Array(PRESS_MAX);
/** Rewritten every frame; sized once so the loop stays allocation free. */
const loopOffsets = new Float32Array(FLUID_LOOPS.length * 2);
/** The wall's CSS height, taken when it is measured; reading it per frame forces layout. */
let pressHeight = 0;
/** The same, for the presses the vine scenes read. */
const vinePresses: { x: number; y: number; t: number; reach: number }[] = [];
/** The pointer light is eased in and out, so the wall never snaps. */
let glow = 0;
let glowTarget = 0;
let probe: HTMLElement | null = null;
let sample: CanvasRenderingContext2D | null = null;
let paintedFrame = false;
let reduced = false;
let onScreen = false;
/** Cleared until the wall has a measurable box, so a late layout never ends up blank. */
let sized = false;
let refreshFrame = 0;
let refreshWaiting = false;
let themeHost: Element | null = null;
let isUnmounted = false;
let boundReadyEvent: string | null = null;
let themeObserver: MutationObserver | null = null;
let resizeObserver: ResizeObserver | null = null;
let wallLightObserver: ResizeObserver | null = null;
let intersectionObserver: IntersectionObserver | null = null;
/** Watches the page box, whose changes can slide the wall sideways. */
let pageObserver: ResizeObserver | null = null;
let keepObserver: ResizeObserver | null = null;
let motionQuery: MediaQueryList | null = null;

function compile(type: number, source: string): WebGLShader | null {
  if (!context) return null;
  const shader = context.createShader(type);
  if (!shader) return null;
  context.shaderSource(shader, source);
  context.compileShader(shader);
  if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
    context.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(): boolean {
  if (!context) return false;
  const vertex = compile(context.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(context.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) return false;

  const created = context.createProgram();
  if (!created) return false;
  context.attachShader(created, vertex);
  context.attachShader(created, fragment);
  context.linkProgram(created);
  context.deleteShader(vertex);
  context.deleteShader(fragment);
  if (!context.getProgramParameter(created, context.LINK_STATUS)) return false;

  const buffer = context.createBuffer();
  context.bindBuffer(context.ARRAY_BUFFER, buffer);
  context.bufferData(
    context.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    context.STATIC_DRAW,
  );
  const position = context.getAttribLocation(created, "a_position");
  context.enableVertexAttribArray(position);
  context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);

  context.useProgram(created);
  program = created;
  locations = new Map(
    UNIFORMS.map((name) => [name, context!.getUniformLocation(created, name)]),
  );
  return true;
}

function setColor3(name: UniformName, color: FluidRgb): void {
  const location = locations.get(name);
  if (context && location) context.uniform3f(location, color[0], color[1], color[2]);
}

function setFloat(name: UniformName, value: number): void {
  const location = locations.get(name);
  if (context && location) context.uniform1f(location, value);
}

/** Reads any CSS colour as RGBA, through a hidden probe inside the wall. */
type ColorReadout = readonly [number, number, number, number];

function readColor(input: string): ColorReadout | null {
  if (!probe || !sample) return null;
  probe.style.color = input;
  const value = getComputedStyle(probe).color;
  if (!value || value === "rgba(0, 0, 0, 0)" || value === "transparent") return null;
  try {
    sample.clearRect(0, 0, 1, 1);
    sample.fillStyle = value;
    sample.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = sample.getImageData(0, 0, 1, 1).data;
    return [r! / 255, g! / 255, b! / 255, a! / 255];
  } catch {
    return null;
  }
}

/** Reads one token as a colour. */
function readToken(name: string): FluidRgb | null {
  const rgba = readColor(`var(--md-sys-color-${name})`);
  return rgba ? [rgba[0], rgba[1], rgba[2]] : null;
}

/** Alpha of a CSS colour without touching the probe, for values painted as CSS. */
function colourAlpha(input: string): number {
  const value = input.trim();
  const hex = /^#([0-9a-f]{8})$/i.exec(value);
  if (hex) return Number.parseInt(hex[1]!.slice(6), 16) / 255;
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgb) {
    const parts = rgb[1]!.split(/[,/\s]+/).filter(Boolean);
    if (parts.length >= 4) {
      const alpha = Number.parseFloat(parts[3]!);
      if (Number.isFinite(alpha)) return Math.min(1, Math.max(0, alpha));
    }
  }
  return 1;
}

function currentScheme(): FluidScheme {
  if (props.scheme === "dark" || props.scheme === "light") return props.scheme;
  if (typeof document === "undefined") return "light";
  const host = wall.value?.closest("[scheme], [data-theme]");
  const explicit =
    host?.getAttribute("scheme") ??
    host?.getAttribute("data-theme") ??
    document.documentElement.getAttribute("scheme") ??
    document.documentElement.getAttribute("data-theme");
  if (explicit === "dark") return "dark";
  if (explicit === "light") return "light";
  if (document.documentElement.classList.contains("dark")) return "dark";
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function parseHexColor(input: string): FluidRgb | null {
  const value = input.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short) {
    const h = short[1]!;
    return [
      Number.parseInt(h[0]! + h[0]!, 16) / 255,
      Number.parseInt(h[1]! + h[1]!, 16) / 255,
      Number.parseInt(h[2]! + h[2]!, 16) / 255,
    ];
  }
  const full = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(value);
  if (full) {
    const h = full[1]!;
    return [
      Number.parseInt(h.slice(0, 2), 16) / 255,
      Number.parseInt(h.slice(2, 4), 16) / 255,
      Number.parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  return null;
}

function rgbToCssHex(rgb: FluidRgb): string {
  const channel = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

function readSeedColor(): FluidRgb | null {
  const raw = props.color?.trim();
  if (!raw) return null;
  const parsed = parseHexColor(raw);
  if (parsed) return parsed;
  const rgba = readColor(raw);
  return rgba ? [rgba[0], rgba[1], rgba[2]] : null;
}

function resolveWallTokens(current: FluidScheme): FluidTokens {
  const base = readTokens(current);
  const seed = readSeedColor();
  return seed ? fluidTokensFromSeed(seed, current, base) : base;
}

function syncSeedCssVars(): void {
  const seed = readSeedColor();
  if (!seed) {
    if (Object.keys(seedCssVars.value).length > 0) seedCssVars.value = {};
    return;
  }
  const current = currentScheme();
  const tokens = fluidTokensFromSeed(seed, current, FLUID_FALLBACK_TOKENS[current]);
  const primaryHex = rgbToCssHex(tokens.primary);
  seedCssVars.value = {
    "--_fluid-primary": primaryHex,
    "--_fluid-primary-container": rgbToCssHex(tokens.primaryContainer),
    "--_fluid-tertiary": rgbToCssHex(tokens.tertiary),
    "--_fluid-surface": rgbToCssHex(tokens.surface),
    "--_fluid-surface-lowest": rgbToCssHex(tokens.surface),
    "--akari-energy-shift": primaryHex,
  };
}

/** The overlay colour as the vine renderer needs it: concrete RGB. */
function textureInkRgb(): FluidRgb {
  const custom = props.textureColor?.trim();
  if (custom) {
    const rgba = readColor(custom);
    return rgba ? [rgba[0], rgba[1], rgba[2]] : readTokens(scheme.value).onSurface;
  }
  if (props.textureTone === "light") return [1, 1, 1];
  if (props.textureTone === "ink") return [0x1d / 255, 0x1b / 255, 0x20 / 255];
  return readTokens(scheme.value).onSurface;
}

function effectiveMoteColor(): FluidRgb {
  return moteColorRgb.value ?? (scheme.value === "light" ? palette.core : palette.spark);
}

/** Alpha carried by `texture-color`, so the picker can dim the whole overlay. */
const textureInkAlpha = computed(() => colourAlpha(props.textureColor?.trim() ?? ""));
const texturePaintAlpha = computed(() => textureAlpha.value * textureInkAlpha.value);

function readTokens(scheme: FluidScheme): FluidTokens {
  const fallback = FLUID_FALLBACK_TOKENS[scheme];
  const read = (name: (typeof TOKEN_NAMES)[number], key: keyof FluidTokens): FluidRgb =>
    readToken(name) ?? fallback[key];
  return {
    primary: read("primary", "primary"),
    primaryContainer: read("primary-container", "primaryContainer"),
    secondary: read("secondary", "secondary"),
    secondaryContainer: read("secondary-container", "secondaryContainer"),
    tertiary: read("tertiary", "tertiary"),
    tertiaryContainer: read("tertiary-container", "tertiaryContainer"),
    surface: read("surface-container-lowest", "surface"),
    surfaceContainer: read("surface-container", "surfaceContainer"),
    onSurface: read("on-surface", "onSurface"),
  };
}

/** Pushes the parts of the palette that never change between frames. */
function applyPalette(): void {
  if (!context || !program) return;
  const [c1, c2, c3, c4, c5] = palette.stops;
  setColor3("u_c1", c1);
  setColor3("u_c2", c2);
  setColor3("u_c3", c3);
  setColor3("u_c4", c4);
  setColor3("u_c5", c5);
  setColor3("u_core", palette.core);
  setColor3("u_halo", palette.halo);
  setColor3("u_spark", palette.spark);
  setFloat("u_light_core", palette.lightCore);
  setFloat("u_light_halo", palette.lightHalo);
  setFloat("u_bloom_threshold", palette.bloomThreshold);
  setFloat("u_bloom_range", palette.bloomRange);
  setFloat("u_bloom_strength", palette.bloomStrength);
  setFloat("u_vignette", palette.vignette);
  setFloat("u_grain", palette.grain);
  setFloat("u_sparkle", palette.sparkle);
  setFloat("u_scale", spec.value.scale);
  setFloat("u_curl", spec.value.curl);
  setFloat("u_warp", spec.value.warp);
  setFloat("u_mote", spec.value.mote);
  setFloat("u_curtain_amt", spec.value.curtain);
  const stretch = locations.get("u_stretch");
  if (context && stretch) {
    context.uniform2f(stretch, spec.value.stretch[0], spec.value.stretch[1]);
  }
}

/** Re-reads the tokens; a seed, variant, contrast or scheme change lands here. */
function refresh(): void {
  if (!context || !program) return;
  scheme.value = currentScheme();
  syncSeedCssVars();
  const tokens = resolveWallTokens(scheme.value);
  palette = fluidPalette(tokens, scheme.value, spec.value.tone, spec.value.accent);
  const moteRgb = effectiveMoteColor();
  vineScene?.setColor(textureInkRgb(), textureEmphasis.value, 1);
  vineScene?.setColors(vinePalette.value, textureEmphasis.value);
  vineScene?.setOpacity(vineOpacity.value);
  vineScene?.setMoteColor(moteRgb);
  vinePopOutsideScene?.setColor(textureInkRgb(), textureEmphasis.value, 1);
  vinePopOutsideScene?.setColors(vinePopoutPalette.value, textureEmphasis.value);
  vinePopOutsideScene?.setOpacity(vineOpacity.value);
  vinePopOutsideScene?.setMoteColor(moteRgb);
  applyPalette();
  if (!frame) draw();
}

function scheduleRefresh(): void {
  if (typeof requestAnimationFrame === "undefined" || isUnmounted || refreshFrame || refreshWaiting) return;
  const hostEl = themeHost as (Element & { updateComplete?: Promise<unknown> }) | null;
  const queueFrame = () => {
    if (isUnmounted || refreshFrame) return;
    refreshFrame = requestAnimationFrame(() => {
      refreshFrame = 0;
      if (!isUnmounted) refresh();
    });
  };
  if (hostEl?.updateComplete && typeof hostEl.updateComplete.then === "function") {
    refreshWaiting = true;
    void hostEl.updateComplete.then(
      () => {
        refreshWaiting = false;
        queueFrame();
      },
      () => {
        refreshWaiting = false;
        queueFrame();
      },
    );
    return;
  }
  queueFrame();
}

function syncWallLight(): void {
  const element = wall.value;
  if (!element) return;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  const aspect = rect.width / rect.height;
  const wide = Math.min(1, Math.max(0, (aspect - 1.25) / (2.4 - 1.25)));
  const base = LIGHT_POSITIONS[props.light] * 100;
  wallLightX.value = base + (50 - base) * wide;
}

function resize(): boolean {
  const element = canvas.value;
  if (!context || !element) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return false;
  syncWallLight();
  const size = fluidRenderSize(rect.width, rect.height, window.devicePixelRatio || 1);
  if (element.width !== size.width || element.height !== size.height) {
    element.width = size.width;
    element.height = size.height;
  }
  sized = true;
  context.viewport(0, 0, size.width, size.height);
  const resolution = locations.get("u_resolution");
  const grain = locations.get("u_grain_resolution");
  if (resolution) context.uniform2f(resolution, size.width, size.height);
  // The grain and the motes are measured in CSS pixels, so they keep their
  // size on screen whatever the backing store was scaled to.
  if (grain) context.uniform2f(grain, rect.width, rect.height);
  pressHeight = wall.value?.clientHeight ?? 0;
  const sizeChanged = ribbonSize.value.width !== rect.width || ribbonSize.value.height !== rect.height;
  if (sizeChanged) {
    ribbonSize.value = { width: rect.width, height: rect.height };
    if (!(field.to > 0)) {
      field.centre = (0.5 * rect.width) / rect.height;
      field.span = field.from = field.to = rect.height;
    } else if (fieldStretched(rect.height)) scheduleFieldReplan();
    else cancelFieldReplan();
    if (!(ribbonLayout.value.width > 0)) ribbonLayout.value = { width: rect.width, height: rect.height };
    else if (stretchedFrom(ribbonLayout.value)) scheduleLaceReplan();
    else cancelLaceReplan();
    if (vineScene) {
      vineScene.resize(rect.width, rect.height);
      vinePopOutsideScene?.resize(rect.width, rect.height);
      updateVinePopPortal();
      vineKeepDrifted = syncVineKeep();
      if (vineNeedsReplan()) scheduleVineReplan();
      else cancelVineReplan();
    } else if (overlay.value === "vine") {
      rebuildVineScene();
    }
  }
  return true;
}

const rippleData = new Float32Array(VINE_MAX_RIPPLES * 4);

/** The portals of the 出屏 vines, stretched with the wall the way the vines are. */
function uploadRipples(): void {
  if (!context) return;
  const portals = overlay.value === "vine" && vineScene ? vineScene.portals : [];
  const count = Math.min(portals.length, VINE_MAX_RIPPLES);
  if (vineScene && count) {
    const warpX = ribbonSize.value.width / vineScene.planWidth || 1;
    const warpY = ribbonSize.value.height / vineScene.planHeight || 1;
    for (let index = 0; index < count; index += 1) {
      const portal = portals[index]!;
      const base = index * 4;
      rippleData[base] = portal.x * warpX;
      rippleData[base + 1] = portal.y * warpY;
      rippleData[base + 2] = portal.ripple;
      rippleData[base + 3] = portal.phase;
    }
  }
  const ripples = locations.get("u_ripples");
  if (ripples && count) context.uniform4fv(ripples, rippleData);
  const total = locations.get("u_ripple_count");
  if (total) context.uniform1i(total, count);
}

function updateTexturePressGlow(): void {
  const layers = texturePressLayers.value;
  const height = pressHeight;
  for (let index = 0; index < layers.length; index += 1) {
    const layer = layers[index];
    if (!layer) continue;
    const press = presses[index];
    if (!press) {
      layer.style.setProperty("--_press-alpha", "0");
      continue;
    }
    const t = Math.min(Math.max((elapsed - press.at) / PRESS_LIFE, 0), 1);
    const grow = (1 - Math.pow(1 - t, 2)) * 1.6;
    const reach = press.reach * PRESS_SIZE * (0.03 + 0.97 * grow);
    const alpha = Math.pow(1 - t, 1.25) * press.strength;
    layer.style.setProperty("--_press-x", `${(press.x * 100).toFixed(2)}%`);
    layer.style.setProperty("--_press-y", `${((1 - press.y) * 100).toFixed(2)}%`);
    layer.style.setProperty("--_press-radius", `${(reach * height).toFixed(1)}px`);
    layer.style.setProperty("--_press-alpha", String(alpha));
  }
  const ribbonLayers = ribbonPressLayers.value;
  for (let index = 0; index < ribbonLayers.length; index += 1) {
    const layer = ribbonLayers[index];
    if (!layer) continue;
    const item = presses[index];
    if (!item) {
      layer.style.setProperty("--_ribbon-press-alpha", "0");
      continue;
    }
    const t = Math.min(Math.max((elapsed - item.at) / PRESS_LIFE, 0), 1);
    const grow = (1 - Math.pow(1 - t, 2)) * 1.6;
    const reach = item.reach * PRESS_SIZE * (0.03 + 0.97 * grow);
    const alpha = Math.pow(1 - t, 1.25) * item.strength;
    layer.style.setProperty("--_ribbon-press-x", `${(item.x * 100).toFixed(2)}%`);
    layer.style.setProperty("--_ribbon-press-y", `${((1 - item.y) * 100).toFixed(2)}%`);
    layer.style.setProperty("--_ribbon-press-radius", `${(reach * height).toFixed(1)}px`);
    layer.style.setProperty("--_ribbon-press-alpha", String(alpha * 0.8));
  }
}

function updateVinePresses(): void {
  const count = Math.min(presses.length, PRESS_MAX);
  while (vinePresses.length < count) vinePresses.push({ x: 0, y: 0, t: 0, reach: 0 });
  for (let index = 0; index < count; index += 1) {
    const press = presses[index]!;
    const entry = vinePresses[index]!;
    entry.x = press.x;
    entry.y = press.y;
    entry.t = Math.min(Math.max((elapsed - press.at) / PRESS_LIFE, 0), 1);
    entry.reach = press.reach;
  }
  vinePresses.length = count;
  vineScene?.setPresses(vinePresses);
  vinePopOutsideScene?.setPresses(vinePresses);
}

function uploadPresses(): void {
  if (!context) return;
  for (let index = presses.length - 1; index >= 0; index -= 1) {
    if (elapsed - presses[index]!.at >= PRESS_LIFE) presses.splice(index, 1);
  }
  const count = Math.min(presses.length, PRESS_MAX);
  for (let index = 0; index < count; index += 1) {
    const press = presses[index]!;
    const base = index * 4;
    pressData[base] = press.x;
    pressData[base + 1] = press.y;
    pressData[base + 2] = elapsed - press.at;
    pressData[base + 3] = press.strength;
    pressReachData[index] = press.reach;
  }
  const points = locations.get("u_press");
  if (points && count) context.uniform4fv(points, pressData);
  const reaches = locations.get("u_press_reach");
  if (reaches && count) context.uniform1fv(reaches, pressReachData, 0, count);
  const total = locations.get("u_press_count");
  if (total) context.uniform1i(total, count);
}

function draw(now = performance.now()): void {
  if (!context || !program || !sized) return;
  pointer.x += (pointer.targetX - pointer.x) * 0.14;
  pointer.y += (pointer.targetY - pointer.y) * 0.14;

  const loops = locations.get("u_loops");
  if (loops) context.uniform2fv(loops, fluidLoopOffsets(elapsed, loopOffsets));
  setFloat("u_time", elapsed);

  const centre = locations.get("u_centre");
  if (centre) context.uniform2f(centre, field.centre, 0.5);
  setFloat("u_span", fieldSpanAt(performance.now()) || 1);

  const drift = 0.06;
  const offset = locations.get("u_offset");
  if (offset) {
    const [seedX, seedY] = fieldSeedOffset.value;
    context.uniform2f(
      offset,
      seedX + (pointer.x - 0.5) * drift,
      seedY + (pointer.y - 0.5) * drift * 0.8,
    );
  }
  const light = locations.get("u_light_pos");
  if (light) {
    context.uniform2f(
      light,
      LIGHT_POSITIONS[props.light] + (pointer.x - 0.5) * 0.1,
      0.48 + (pointer.y - 0.5) * 0.08,
    );
  }

  setFloat("u_petal", spec.value.petal);
  setFloat("u_curtain", fluidCurtain(elapsed, spec.value.speed));
  setFloat("u_curtain_gain", scheme.value === "dark" ? 0.62 : 0.24);
  setFloat("u_ripple_strength", liveRippleStrength.value);
  setFloat("u_ripple_speed", rippleSpeed.value);
  setFloat("u_ripple_size", rippleSize.value);
  setFloat("u_ripple_light", scheme.value === "dark" ? 0.45 : 1);
  setFloat("u_press_size", PRESS_SIZE);
  setFloat("u_press_softness", 0.085);
  setFloat("u_press_gain", (scheme.value === "dark" ? 0.55 : 0.18) * leavingGain.value);
  setFloat("u_petal_light", palette.petalLight);
  setFloat("u_petal_ink", palette.petalInk);

  // Lights up quickly, dies away slowly, the way a real highlight does.
  glow += (glowTarget - glow) * (glowTarget > glow ? 0.5 : 0.08);
  const cursorUniform = locations.get("u_cursor");
  if (cursorUniform) context.uniform2f(cursorUniform, cursor.x, 1 - cursor.y);
  setFloat("u_glow", glow * palette.glow * spec.value.glow);

  vineScene?.setRipple(liveRippleStrength.value, rippleSpeed.value, rippleSize.value, rippleRings.value, rippleSway.value);
  vinePopOutsideScene?.setRipple(liveRippleStrength.value, rippleSpeed.value, rippleSize.value, rippleRings.value, rippleSway.value);
  uploadRipples();
  uploadPresses();
  updateTexturePressGlow();
  updateVinePresses();
  context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
  // A repaint outside the loop still has to show the vine; the loop advances it
  // separately so the wall can run twice as often without doubling the scene.
  if (!frame) renderVine(now);
  if (!vineReady.value && vineScene && pageReady && vineReadyTimer === 0) {
    vineReadyTimer = window.setTimeout(() => {
      vineReady.value = true;
      vineReadyTimer = 0;
      rippleReadyTimer = window.setTimeout(() => {
        rippleReady.value = true;
        rippleReadyTimer = 0;
      }, 900);
    }, VINE_READY_DELAY);
  }
  if (!paintedFrame) {
    paintedFrame = true;
    painted.value = true;
  }
}

/** The next moment the vine may advance; the budget carries over between frames. */
let vineDueAt = 0;

function renderVine(now: number): void {
  if (!vineScene && !vinePopOutsideScene) return;
  if (vineDueAt && now + 1 < vineDueAt) return;
  vineDueAt += VINE_FRAME_INTERVAL;
  // A stalled tab must not earn a burst of catch-up frames.
  if (vineDueAt < now) vineDueAt = now + VINE_FRAME_INTERVAL;
  vineScene?.render(elapsed);
  vinePopOutsideScene?.render(elapsed);
}

function tick(now: number): void {
  frame = requestAnimationFrame(tick);
  // The budget carries over, so a 90 Hz display gets 60 Hz here instead of the
  // 45 Hz a fixed threshold would settle on (it would only ever draw every
  // other frame).
  if (dueAt && now + 1 < dueAt) return;
  const delta = drawnAt ? Math.min(now - drawnAt, 100) : FRAME_INTERVAL;
  drawnAt = now;
  dueAt += FRAME_INTERVAL;
  if (dueAt < now) dueAt = now + FRAME_INTERVAL;
  elapsed += (delta / 1000) * spec.value.speed;
  if (rippleReady.value) {
    if (rippleRampStart < 0) rippleRampStart = elapsed;
    rippleGain.value = Math.min(1, (elapsed - rippleRampStart) / 1.2);
  }
  syncVinePopPortal();
  draw(now);
  renderVine(now);
}


let pointerListenersAttached = false;
let pointerTargetEl: HTMLElement | null = null;
function detachPointerListeners(): void {
  if (pointerListenersAttached && pointerTargetEl) {
    pointerTargetEl.removeEventListener("pointermove", onPointerMove);
    pointerTargetEl.removeEventListener("pointerdown", onPointerDown);
    pointerTargetEl.removeEventListener("pointerleave", onPointerLeave);
  }
  pointerListenersAttached = false;
  pointerTargetEl = null;
}
function syncPointerListeners(host: HTMLElement | null): void {
  if (!host) {
    detachPointerListeners();
    return;
  }
  const nextTarget =
    props.surface === "backdrop"
      ? (host.closest<HTMLElement>("[data-akari-backdrop-host]") ?? host.parentElement ?? host)
      : host;
  if (pointerListenersAttached && pointerTargetEl !== nextTarget) {
    detachPointerListeners();
  }
  if (interactive.value && !pointerListenersAttached) {
    nextTarget.addEventListener("pointermove", onPointerMove, { passive: true });
    nextTarget.addEventListener("pointerdown", onPointerDown, { passive: true });
    nextTarget.addEventListener("pointerleave", onPointerLeave, { passive: true });
    pointerListenersAttached = true;
    pointerTargetEl = nextTarget;
  } else if (!interactive.value && pointerListenersAttached) {
    detachPointerListeners();
    onPointerLeave();
  }
}

function start(): void {
  if (frame || reduced || !animated.value || !context || !onScreen || document.hidden || !sized) return;
  drawnAt = 0;
  dueAt = 0;
  vineDueAt = 0;
  frame = requestAnimationFrame(tick);
}

function stop(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  drawnAt = 0;
  dueAt = 0;
  vineDueAt = 0;
}

function onPointerMove(event: PointerEvent): void {
  if (!interactive.value || event.pointerType === "touch") return;
  const element = wall.value;
  if (!element) return;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  pointer.targetX = x;
  pointer.targetY = y;
  cursor.x = x;
  cursor.y = y;
  // Written straight to the element: the grid light must not wait for a render
  // pass, and inline custom properties skip Vue's diffing entirely.
  const grid = gridSize.value;
  const alpha = String(Math.min(1, spec.value.glow) * 0.9);
  const glowRadius = Math.max(96, Math.min(160, Math.max(grid, textureSize.value) * 0.48));
  for (const layer of [litGrid.value, litTexture.value]) {
    if (!layer) continue;
    layer.style.setProperty("--_glow-x", `${(x * 100).toFixed(2)}%`);
    layer.style.setProperty("--_glow-y", `${(y * 100).toFixed(2)}%`);
    layer.style.setProperty("--_glow-radius", `${glowRadius}px`);
    layer.style.setProperty("--_lit-alpha", alpha);
  }
  vineScene?.setPointer(x, y, true, !reduced);
  vinePopOutsideScene?.setPointer(x, y, true, !reduced);
  if (litRibbons.value) {
    litRibbons.value.style.setProperty("--_ribbon-glow-x", `${(x * 100).toFixed(2)}%`);
    litRibbons.value.style.setProperty("--_ribbon-glow-y", `${(y * 100).toFixed(2)}%`);
    litRibbons.value.style.setProperty(
      "--_ribbon-glow-radius",
      `${glowRadius}px`,
    );
    litRibbons.value.style.setProperty("--_ribbon-lit-alpha", String(Number(alpha) * 0.62));
  }
  if (vineHalo.value) {
    vineHalo.value.style.setProperty("--_vine-halo-x", `${(x * 100).toFixed(2)}%`);
    vineHalo.value.style.setProperty("--_vine-halo-y", `${(y * 100).toFixed(2)}%`);
    vineHalo.value.style.setProperty("--_vine-halo-radius", `${(glowRadius * 1.2).toFixed(1)}px`);
    vineHalo.value.style.setProperty("--_vine-halo-alpha", String(Math.min(1, spec.value.glow) * 0.38));
  }
  glowTarget = 1;
  // With the loop stopped (reduced motion, or a still frame) the light still
  // answers the pointer, so the wall is not dead under the cursor.
  if (!frame) requestAnimationFrame(draw);
}

function onPointerDown(event: PointerEvent): void {
  if (!interactive.value || reduced) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const element = wall.value;
  if (!element) return;
  const target = event.target as Element | null;
  // Content fills the wall, so excluding the whole body would also swallow
  // presses on its empty space. Only interactive descendants keep their own
  // click behaviour.
  if (
    target?.closest(
      "a, button, input, select, textarea, summary, label, [contenteditable='true'], [role='button'], [role='link'], [data-fluid-wall-no-press]",
    )
  ) {
    return;
  }
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  const x = (event.clientX - rect.left) / rect.width;
  const y = 1 - (event.clientY - rect.top) / rect.height;
  const aspect = rect.width / rect.height;
  const reach = Math.max(
    Math.hypot(x * aspect, y),
    Math.hypot((x - 1) * aspect, y),
    Math.hypot(x * aspect, y - 1),
    Math.hypot((x - 1) * aspect, y - 1),
  );
  presses.push({ x, y, at: elapsed, strength: 1, reach });
  if (presses.length > PRESS_MAX) presses.splice(0, presses.length - PRESS_MAX);
  if (!frame) requestAnimationFrame(draw);
}

function onPointerLeave(): void {
  glowTarget = 0;
  vineScene?.setPointer(pointer.targetX, pointer.targetY, false);
  vinePopOutsideScene?.setPointer(pointer.targetX, pointer.targetY, false);
  litGrid.value?.style.setProperty("--_lit-alpha", "0");
  litTexture.value?.style.setProperty("--_lit-alpha", "0");
  litRibbons.value?.style.setProperty("--_ribbon-lit-alpha", "0");
  vineHalo.value?.style.setProperty("--_vine-halo-alpha", "0");
}

function onVisibilityChange(): void {
  if (document.hidden) stop();
  else start();
}

function onContextLost(event: Event): void {
  event.preventDefault();
  stop();
  program = null;
  paintedFrame = false;
  painted.value = false;
}

function onContextRestored(): void {
  if (createProgram()) {
    resize();
    refresh();
    start();
  }
}

function onMotionChange(): void {
  reduced = motionQuery?.matches ?? false;
  if (reduced) {
    stop();
    elapsed = 0;
    draw();
  } else {
    start();
  }
}

async function bootstrap(): Promise<void> {
  const element = canvas.value;
  const host = wall.value;
  if (!element || !host || context) return;
  if (!(await hasUsableGpu())) return;
  gpuEnabled = true;

  context = element.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: "low-power",
  });
  if (!context) {
    gpuEnabled = false;
    return;
  }

  // A probe the shader never sees: computed style resolves `var()` for us, and
  // a one-pixel canvas turns whatever colour space the token uses into sRGB.
  probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:absolute;inline-size:0;block-size:0;overflow:hidden;visibility:hidden;pointer-events:none";
  host.appendChild(probe);
  sample = document.createElement("canvas").getContext("2d", { willReadFrequently: false });
  probeVersion.value += 1;

  if (!createProgram()) {
    context = null;
    return;
  }
  if (resize()) {
    refresh();
    draw();
  }

  element.addEventListener("webglcontextlost", onContextLost);
  element.addEventListener("webglcontextrestored", onContextRestored);
  syncPointerListeners(host);

  // The token values live on whichever element carries them, so both the
  // document (scheme) and the theme host (seed, variant, contrast) are watched.
  const scope = host.closest("m3e-theme") ?? document.documentElement;
  themeHost = scope;
  themeObserver = new MutationObserver(scheduleRefresh);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["scheme", "data-theme", "class", "style"],
  });
  if (scope !== document.documentElement) {
    themeObserver.observe(scope, {
      attributes: true,
      attributeFilter: ["color", "variant", "scheme", "data-theme", "contrast"],
    });
  }
  boundReadyEvent = hostReadyEvent.value;
  window.addEventListener(boundReadyEvent, scheduleRefresh);

  resizeObserver = new ResizeObserver(() => {
    if (!resize()) return;
    if (!paintedFrame) refresh();
    draw();
  });
  resizeObserver.observe(element);
  resizeObserver.observe(host);

  intersectionObserver = new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    if (onScreen) {
      checkVinePopEdges();
      start();
    } else {
      stop();
    }
  });
  intersectionObserver.observe(host);
  let lastPageWidth = document.documentElement.clientWidth;
  pageObserver = new ResizeObserver(() => {
    if (overlay.value !== "vine" || !vinePopout.value) return;
    const nextWidth = document.documentElement.clientWidth;
    if (nextWidth === lastPageWidth) return;
    lastPageWidth = nextWidth;
    checkVinePopEdges();
  });
  pageObserver.observe(document.documentElement);
  // Text reflows and late fonts move what is written on the wall without
  // resizing the wall itself.
  keepObserver = new ResizeObserver(checkVineKeep);
  for (const block of host.querySelectorAll(".akari-fluid-wall__block")) keepObserver.observe(block);
  void document.fonts?.ready.then(checkVineKeep);

  document.addEventListener("visibilitychange", onVisibilityChange);
  motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  motionQuery.addEventListener("change", onMotionChange);
  onMotionChange();
}

// The wall's look is set from the tag, so a changed attribute repaints the
// same program instead of remounting it.
watch(
  () => [props.variant, props.scale, props.curl, props.tone, props.warp, props.petal, props.glow, props.light],
  () => {
    syncWallLight();
    palette = fluidPalette(resolveWallTokens(scheme.value), scheme.value, spec.value.tone, spec.value.accent);
    const moteRgb = effectiveMoteColor();
    vineScene?.setMoteColor(moteRgb);
    vinePopOutsideScene?.setMoteColor(moteRgb);
    applyPalette();
    if (!frame) draw();
  },
);

watch(
  () => [overlay.value, textureSize.value, textureDensity.value, textureOpacity.value],
  () => {
    void nextTick(() => rebuildVineScene());
  },
);

watch(overlay, (next) => {
  if (next === "vine") {
    void nextTick(() => rebuildVineScene());
    return;
  }
  vineScene?.dispose();
  vineScene = null;
  vinePopOutsideScene?.dispose();
  vinePopOutsideScene = null;
});

watch([vineSeed, () => props.safeZone, () => props.outsideSafeZone], () => {
  if (overlay.value === "vine") void nextTick(() => rebuildVineScene());
});

watch([textureInk, textureInkAlpha, textureEmphasis, vineOpacity], () => {
  vineScene?.setColor(textureInkRgb(), textureEmphasis.value, 1);
  vineScene?.setOpacity(vineOpacity.value);
  vinePopOutsideScene?.setColor(textureInkRgb(), textureEmphasis.value, 1);
  vinePopOutsideScene?.setOpacity(vineOpacity.value);
  if (!frame) draw();
});

watch(
  [vinePalette, vinePopoutPalette],
  () => {
    vineScene?.setColors(vinePalette.value, textureEmphasis.value);
    vineScene?.setOpacity(vineOpacity.value);
    vinePopOutsideScene?.setColors(vinePopoutPalette.value, textureEmphasis.value);
    vinePopOutsideScene?.setOpacity(vineOpacity.value);
    if (!frame) draw();
  },
  { deep: true },
);

// Turning 出屏 on or off only adds or drops shoots; the wall stays as planned.
watch([() => props.vineBlend, () => props.vinePopoutBlend], () => {
  if (overlay.value === "vine") void nextTick(() => rebuildVineScene(currentVinePlan()));
});

watch([rippleStrength, rippleSpeed, rippleSize, rippleRings, rippleSway], () => {
  for (const scene of [vineScene, vinePopOutsideScene]) {
    scene?.setRipple(liveRippleStrength.value, rippleSpeed.value, rippleSize.value, rippleRings.value, rippleSway.value);
  }
  if (!frame) draw();
});

watch([vineReady, rippleReady], () => {
  for (const scene of [vineScene, vinePopOutsideScene]) {
    scene?.setRipple(liveRippleStrength.value, rippleSpeed.value, rippleSize.value, rippleRings.value, rippleSway.value);
  }
  if (!frame) draw();
});

watch(vineGlow, () => {
  for (const scene of [vineScene, vinePopOutsideScene]) scene?.setGlow(vineGlow.value);
  if (!frame) draw();
});

watch([shadowStrength, shadowSize], () => {
  vineScene?.setShadow(shadowStrength.value, shadowSize.value);
  vinePopOutsideScene?.setShadow(shadowStrength.value, shadowSize.value);
  if (!frame) draw();
});
watch([wallShadowStrength, wallShadowSize], () => {
  vineScene?.setWallShadow(wallShadowStrength.value, wallShadowSize.value);
  if (!frame) draw();
});

watch(mote, () => {
  if (overlay.value === "vine") void nextTick(() => rebuildVineScene(currentVinePlan()));
});
watch([moteColorRgb, moteBlend], () => {
  const moteRgb = effectiveMoteColor();
  for (const scene of [vineScene, vinePopOutsideScene]) {
    scene?.setMoteColor(moteRgb);
    scene?.setMoteBlend(moteBlend.value);
  }
});
watch([shadowColorRgb, shadowAngle, shadowBlur, underlayColorRgb, underlayOpacity, underlayBlend], () => {
  for (const scene of [vineScene, vinePopOutsideScene]) {
    scene?.setShadowColor(shadowColorRgb.value);
    scene?.setShadowAngle(shadowAngle.value);
    scene?.setShadowBlur(shadowBlur.value);
    scene?.setUnderlay(underlayColorRgb.value, underlayOpacity.value);
    scene?.setUnderlayBlend(underlayBlend.value);
  }
  if (!frame) draw();
});
watch([wallShadowColorRgb, wallShadowAngle, wallShadowBlur], () => {
  vineScene?.setWallShadowColor(wallShadowColorRgb.value);
  vineScene?.setWallShadowAngle(wallShadowAngle.value);
  vineScene?.setWallShadowBlur(wallShadowBlur.value);
  if (!frame) draw();
});

watch(boardSeed, () => {
  if (!frame) draw();
});

watch(wallType, () => {
  syncPointerListeners(wall.value);
  if (!animated.value) {
    stop();
    draw();
  } else {
    start();
  }
});

watch(
  () => props.surface,
  () => {
    syncPointerListeners(wall.value);
  },
);

watch(
  () => props.scheme,
  () => {
    scheme.value = currentScheme();
    syncSeedCssVars();
    scheduleRefresh();
  },
);

watch(
  () => props.color,
  () => {
    syncSeedCssVars();
    scheduleRefresh();
  },
  { immediate: true },
);

watch([vinePopout, vineInward, () => props.wallVinesInSafeZone], () => {
  if (overlay.value === "vine") void nextTick(() => rebuildVineScene(currentVinePlan()));
});

watch(vinePopSplit, () => {
  if (overlay.value === "vine") void nextTick(() => rebuildVineScene(currentVinePlan()));
});

onMounted(() => {
  isUnmounted = false;
  // Capture phase runs before the router handles the click, while the
  // 出屏 canvas still holds its last frame.
  onLinkPress = (event: PointerEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const target = event.target as Element | null;
    // 侧边栏条目是 <m3e-nav-item href> 形式的自定义元素，不是 <a>。
    const link = hit?.closest?.("a[href]") ?? hit?.closest?.('[href][role="link"]')
      ?? target?.closest?.("a[href]") ?? target?.closest?.('[href][role="link"]');
    const href = link?.getAttribute("href");
    if (!link || !href || href.startsWith("#") || link.getAttribute("target") === "_blank") return;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
    if (navigating || overlay.value !== "vine" || !vineReady.value) return;
    // Hold the route for one fade so the vines leave with the page instead of
    // being deleted the instant the router swaps the content.
    navigating = true;
    holdNavigation = true;
    const leavingAnimations: Animation[] = [];
    for (const layer of [
      vineCanvas.value,
      vinePopOutsideCanvas.value,
      vineBloomLayer.value,
      vineBudLayer.value,
      vinePopBloomLayer.value,
      vinePopBudLayer.value,
    ]) {
      if (!layer) continue;
      leavingAnimations.push(layer.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: VINE_LEAVE_MS,
        easing: VINE_LEAVE_EASING,
        fill: "forwards",
      }));
    }
    const startedAt = performance.now();
    const easeRipple = () => {
      const t = Math.min(1, (performance.now() - startedAt) / VINE_LEAVE_MS);
      leavingGain.value = 1 - t;
      if (t < 1) requestAnimationFrame(easeRipple);
    };
    requestAnimationFrame(easeRipple);
    window.setTimeout(() => {
      navigating = false;
      holdNavigation = false;
      // The navigation can be cancelled; put the wall back instead of leaving it invisible.
      if (window.location.pathname === url.pathname && window.location.search === url.search) {
        for (const animation of leavingAnimations) animation.cancel();
        leavingGain.value = 1;
      }
    }, VINE_LEAVE_MS + 400);
  };
  navHooksMounted = true;
  syncNavigationHooks();
  syncWallLight();
  if (wall.value) {
    wallLightObserver = new ResizeObserver(syncWallLight);
    wallLightObserver.observe(wall.value);
  }
  window.addEventListener(BOARD_SEED_EVENT, onBoardSeedChange);
  window.addEventListener(VINE_POPOUT_EVENT, onVinePopoutChange);
  window.addEventListener("resize", checkVinePopEdges, { passive: true });
  window.addEventListener("scroll", onPageScroll, { passive: true });
  pageSeed.value = readBoardSeed(props.seedStorageKey);
  vinePopoutSwitch.value = readVinePopout(props.popoutStorageKey);
  void whenHostReady(uiContext.value.hostReady).then(() => {
    pageReady = true;
    if (!vineReady.value && vineScene) draw();
  });
  void bootstrap();
});

/**
 * The 出屏 canvases live in `body` through a Teleport, so unmounting the page
 * removes them in one go. Copy the last frame into a detached twin and fade it
 * out, otherwise the shoots vanish while the wall itself fades with the page.
 */
let navigating = false;
let holdNavigation = false;
let removeRouteGuard: (() => void) | null = null;
let onLinkPress: ((event: PointerEvent) => void) | null = null;

/** Matches the page leaving curve so the wall and content part together. */
/** Matches the page's own leave curve so the wall and the content part together. */
const VINE_LEAVE_MS = 180;
const VINE_LEAVE_EASING = "cubic-bezier(0.3, 0, 0.8, 0.15)";

let navHooksMounted = false;
let navHooksAttached = false;
function syncNavigationHooks(): void {
  if (!navHooksMounted) return;
  const shouldAttach = overlay.value === "vine" && wallType.value !== "static";
  if (shouldAttach && !navHooksAttached && onLinkPress) {
    removeRouteGuard = uiContext.value.onBeforeNavigate(async () => {
      if (holdNavigation) {
        holdNavigation = false;
        await new Promise((resolve) => window.setTimeout(resolve, VINE_LEAVE_MS));
      }
    });
    window.addEventListener("pointerdown", onLinkPress, true);
    navHooksAttached = true;
  } else if (!shouldAttach && navHooksAttached) {
    removeRouteGuard?.();
    removeRouteGuard = null;
    if (onLinkPress) window.removeEventListener("pointerdown", onLinkPress, true);
    navHooksAttached = false;
  }
}

watch([() => overlay.value, () => wallType.value], syncNavigationHooks);

onBeforeUnmount(() => {
  isUnmounted = true;
  refreshWaiting = false;
  themeHost = null;
  navHooksMounted = false;
  navHooksAttached = false;
  removeRouteGuard?.();
  removeRouteGuard = null;
  if (onLinkPress) window.removeEventListener("pointerdown", onLinkPress, true);
  onLinkPress = null;
  stop();
  wallLightObserver?.disconnect();
  wallLightObserver = null;
  if (vineReadyTimer !== 0) {
    window.clearTimeout(vineReadyTimer);
    vineReadyTimer = 0;
  }
  if (rippleReadyTimer !== 0) {
    window.clearTimeout(rippleReadyTimer);
    rippleReadyTimer = 0;
  }
  cancelVineReplan();
  cancelLaceReplan();
  cancelFieldReplan();
  vineScene?.dispose();
  vineScene = null;
  vinePopOutsideScene?.dispose();
  vinePopOutsideScene = null;
  if (refreshFrame) cancelAnimationFrame(refreshFrame);
  themeObserver?.disconnect();
  resizeObserver?.disconnect();
  intersectionObserver?.disconnect();
  pageObserver?.disconnect();
  keepObserver?.disconnect();
  motionQuery?.removeEventListener("change", onMotionChange);
  if (boundReadyEvent) {
    window.removeEventListener(boundReadyEvent, scheduleRefresh);
    boundReadyEvent = null;
  }
  window.removeEventListener(BOARD_SEED_EVENT, onBoardSeedChange);
  window.removeEventListener(VINE_POPOUT_EVENT, onVinePopoutChange);
  window.removeEventListener("resize", checkVinePopEdges);
  window.removeEventListener("scroll", onPageScroll);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  detachPointerListeners();
  canvas.value?.removeEventListener("webglcontextlost", onContextLost);
  canvas.value?.removeEventListener("webglcontextrestored", onContextRestored);
  probe?.remove();
  probe = null;
  sample = null;
  program = null;
  context = null;
});
</script>

<template>
  <!--
    A wall of the fluid, either as decoration or as the ground for a heading.
    The canvas is drawn by the fragment shader above; the card's own gradient
    stands in for it where WebGL is missing, before the first frame, and behind
    a slow machine's single frame.
  -->
  <div
    ref="wall"
    v-bind="passthroughAttrs"
    class="akari-fluid-wall"
    :class="mergedClass"
    :style="mergedStyle"
    :data-placement="props.placement"
    :data-type="wallType"
    :data-surface="props.surface"
  >
    <div class="akari-fluid-wall__canvas" aria-hidden="true">
      <canvas ref="canvas"></canvas>
    </div>
    <div
      v-if="spec.texture === 'vine' && textureOpacity > 0"
      ref="vineHalo"
      class="akari-fluid-wall__vine-halo"
      aria-hidden="true"
    ></div>
    <canvas
      v-if="spec.texture === 'vine' && textureOpacity > 0"
      ref="vineCanvas"
      class="akari-fluid-wall__vine-canvas"
      :class="{ 'is-vine-ready': vineReady }"
      :style="vineCanvasStyle"
      aria-hidden="true"
    ></canvas>
    <div
      v-if="BLOOM_DEBUG && spec.texture === 'vine'"
      class="akari-fluid-wall__bloom-debug"
      @pointerdown.stop
      @click.stop
    >
      <label>
        <span>α</span>
        <input v-model.number="bloomAlpha" type="range" min="0" max="1.6" step="0.02" />
        <b>{{ bloomAlpha.toFixed(2) }}</b>
      </label>
      <label>
        <span>r</span>
        <input v-model.number="bloomRadius" type="range" min="0.2" max="6" step="0.1" />
        <b>{{ bloomRadius.toFixed(1) }}</b>
      </label>
      <label>
        <span>β</span>
        <input v-model.number="budAlpha" type="range" min="0" max="1.4" step="0.02" />
        <b>{{ budAlpha.toFixed(2) }}</b>
      </label>
      <label>
        <span>br</span>
        <input v-model.number="budRadius" type="range" min="0.2" max="6" step="0.1" />
        <b>{{ budRadius.toFixed(1) }}</b>
      </label>
    </div>
    <div
      v-if="spec.texture === 'vine' && textureOpacity > 0"
      ref="vineBloomLayer"
      class="akari-fluid-wall__vine-bloom"
      :class="{ 'is-vine-ready': vineReady }"
      :style="vineBloomBoxStyle"
      aria-hidden="true"
    ></div>
    <div
      v-if="spec.texture === 'vine' && textureOpacity > 0"
      ref="vineBudLayer"
      class="akari-fluid-wall__vine-bloom akari-fluid-wall__vine-bloom--bud"
      :class="{ 'is-vine-ready': vineReady }"
      :style="{ ...vineBloomBoxStyle, ...vineBudBloomStyle }"
      aria-hidden="true"
    ></div>
    <Teleport v-if="spec.texture === 'vine' && textureOpacity > 0" :to="teleportTarget">
      <canvas
        v-show="vinePopSplit"
        ref="vinePopOutsideCanvas"
        class="akari-fluid-wall__vine-outside akari-fluid-wall__vine-outside--portal"
        :class="{ 'is-vine-ready': vineReady }"
        :style="vinePopOutsideCanvasStyle"
        aria-hidden="true"
      ></canvas>
      <div
        v-if="vinePopSplit"
        ref="vinePopBloomLayer"
        class="akari-fluid-wall__vine-bloom akari-fluid-wall__vine-bloom--outside"
        :class="{ 'is-vine-ready': vineReady }"
        :style="vinePopBloomStyle"
        aria-hidden="true"
      ></div>
      <div
        v-if="vinePopSplit"
        ref="vinePopBudLayer"
        class="akari-fluid-wall__vine-bloom akari-fluid-wall__vine-bloom--outside akari-fluid-wall__vine-bloom--bud"
        :class="{ 'is-vine-ready': vineReady }"
        :style="vinePopBudStyle"
        aria-hidden="true"
      ></div>
    </Teleport>
    <canvas
      v-if="spec.texture === 'vine' && textureOpacity > 0"
      ref="vineGhost"
      class="akari-fluid-wall__vine-ghost"
      width="0"
      height="0"
      aria-hidden="true"
    ></canvas>
    <div
      v-if="gridSize > 0"
      class="akari-fluid-wall__grid"
      aria-hidden="true"
      :style="{ '--_grid-size': `${gridSize}px`, '--_grid-alpha': String(spec.gridAlpha) }"
    >
      <div ref="litGrid" class="akari-fluid-wall__grid-lit"></div>
    </div>
    <div
      v-if="spec.texture !== 'none' && spec.texture !== 'lace' && spec.texture !== 'vine' && textureOpacity > 0"
      class="akari-fluid-wall__texture"
      :class="[`is-${textureTone}`, { 'has-tone': Boolean(props.textureColor?.trim()) || props.textureTone !== 'auto' }]"
      aria-hidden="true"
      :style="{
        '--_texture-alpha': String(texturePaintAlpha),
        '--_texture-ink': textureInk,
        '--_overlay': textureMask,
        '--_overlay-size': `${textureFrameWidth}px ${textureFrameHeight}px`,
      }"
    >
      <div class="akari-fluid-wall__texture-pattern"></div>
      <div ref="litTexture" class="akari-fluid-wall__texture-lit"></div>
      <div
        v-for="index in PRESS_MAX"
        :key="`texture-press-${index}`"
        ref="texturePressLayers"
        class="akari-fluid-wall__texture-press"
      ></div>
    </div>
    <svg
      v-if="ribbons.length > 0"
      ref="ribbonSvg"
      class="akari-fluid-wall__ribbons"
      :viewBox="`0 0 ${ribbonSize.width.toFixed(1)} ${ribbonSize.height.toFixed(1)}`"
      preserveAspectRatio="none"
      aria-hidden="true"
      :style="{
        '--_ribbon-alpha': String(Math.min(0.92, textureAlpha * (scheme === 'light' ? 0.78 : 0.8))),
        '--_ribbon-fill': scheme === 'light' ? '0.16' : '0.2',
      }"
    >
      <g
        v-for="(ribbon, index) in ribbons"
        :key="`ribbon-${index}`"
        class="akari-fluid-wall__ribbon"
        :style="{ opacity: (0.72 + (index % 3) * 0.12).toFixed(2) }"
      >
        <path
          class="akari-fluid-wall__ribbon-lace"
          :d="ribbonLacePath(ribbon, ribbonOccluders(ribbon))"
        />
        <path
          v-for="side in [1, -1]"
          :key="`scallop-${side}`"
          class="akari-fluid-wall__ribbon-scallop"
          :d="ribbonScallopPath(ribbon, side as 1 | -1, 0, ribbonOccluders(ribbon))"
        />
      </g>
    </svg>
    <svg
      v-if="ribbons.length > 0"
      ref="litRibbons"
      class="akari-fluid-wall__ribbons-hover"
      :viewBox="`0 0 ${ribbonSize.width.toFixed(1)} ${ribbonSize.height.toFixed(1)}`"
      preserveAspectRatio="none"
      aria-hidden="true"
      :style="{
        '--_ribbon-hover-color':
          scheme === 'dark'
            ? 'var(--md-sys-color-on-surface, #e6e1e5)'
            : 'var(--md-sys-color-on-surface, #1d1b20)',
        '--_ribbon-hover-fill-alpha': scheme === 'dark' ? '0.18' : '0.12',
        '--_ribbon-hover-stroke-alpha': scheme === 'dark' ? '0.42' : '0.28',
      }"
    >
      <g v-for="(ribbon, index) in ribbons" :key="`ribbon-hover-${index}`">
        <path
          class="akari-fluid-wall__ribbon-hover-fill"
          :d="ribbonBandPath(ribbon, ribbonScallopAmplitude(ribbon))"
        />
        <path
          class="akari-fluid-wall__ribbon-hover-lace"
          :d="ribbonLacePath(ribbon, ribbonOccluders(ribbon))"
        />
        <path
          v-for="side in [1, -1]"
          :key="`hover-scallop-${side}`"
          class="akari-fluid-wall__ribbon-hover-scallop"
          :d="ribbonScallopPath(ribbon, side as 1 | -1, 0, ribbonOccluders(ribbon))"
        />
      </g>
    </svg>
    <svg
      v-for="index in ribbons.length > 0 ? PRESS_MAX : 0"
      :key="`ribbon-press-${index}`"
      :ref="(element) => setRibbonPressLayer(element, index - 1)"
      class="akari-fluid-wall__ribbons-press"
      :viewBox="`0 0 ${ribbonSize.width.toFixed(1)} ${ribbonSize.height.toFixed(1)}`"
      preserveAspectRatio="none"
      aria-hidden="true"
      :style="{
        '--_ribbon-hover-color':
          scheme === 'dark'
            ? 'var(--md-sys-color-on-surface, #e6e1e5)'
            : 'var(--md-sys-color-on-surface, #1d1b20)',
        '--_ribbon-hover-fill-alpha': scheme === 'dark' ? '0.18' : '0.12',
        '--_ribbon-hover-stroke-alpha': scheme === 'dark' ? '0.42' : '0.28',
      }"
    >
      <g v-for="(ribbon, ribbonIndex) in ribbons" :key="`ribbon-press-${index}-${ribbonIndex}`">
        <path
          class="akari-fluid-wall__ribbon-hover-fill"
          :d="ribbonBandPath(ribbon, ribbonScallopAmplitude(ribbon))"
        />
        <path
          class="akari-fluid-wall__ribbon-hover-lace"
          :d="ribbonLacePath(ribbon, ribbonOccluders(ribbon))"
        />
        <path
          v-for="side in [1, -1]"
          :key="`press-scallop-${side}`"
          class="akari-fluid-wall__ribbon-hover-scallop"
          :d="ribbonScallopPath(ribbon, side as 1 | -1, 0, ribbonOccluders(ribbon))"
        />
      </g>
    </svg>
    <div v-if="hasContent || props.surface === 'backdrop'" class="akari-fluid-wall__veil" aria-hidden="true"></div>
    <div v-if="hasContent" class="akari-fluid-wall__body">
      <div v-if="slots.top" class="akari-fluid-wall__block" data-slot="top">
        <slot name="top" />
      </div>
      <div v-if="slots.default" class="akari-fluid-wall__block" data-slot="main">
        <slot />
      </div>
      <div v-if="slots.bottom" class="akari-fluid-wall__block" data-slot="bottom">
        <slot name="bottom" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * The wall fills the width its container gives it and keeps the page's corner
 * radius, so it reads as one more Material surface rather than as a banner.
 * The gradient under the canvas is the same field the shader draws, coarse:
 * a lit mass toward the light, the primary role folded into the surface.
 */
.akari-fluid-wall {
  position: relative;
  display: block;
  --_wall-radius: calc(var(--akari-ui-fluid-radius, 28px) * 0.72);
  overflow: hidden;
  block-size: var(--_wall-height, clamp(220px, 34vh, 380px));
  border-radius: var(--_wall-radius);
  isolation: isolate;
  contain: paint;
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-low, #f7f2fa) 74%,
    var(--_fluid-primary-container, var(--md-sys-color-primary-container, #eaddff)) 26%
  );
  background-image:
    radial-gradient(
      118% 132% at var(--_wall-light-x, 84%) 48%,
      color-mix(in oklab, var(--_fluid-primary, var(--md-sys-color-primary, #6750a4)) 46%, transparent) 0%,
      transparent 64%
    ),
    radial-gradient(
      88% 108% at 18% 82%,
      color-mix(in oklab, var(--_fluid-tertiary, var(--md-sys-color-tertiary, #7d5260)) 30%, transparent) 0%,
      transparent 62%
    );
  box-shadow: inset 0 0 0 1px
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 26%, transparent);
}

.akari-fluid-wall[data-surface="backdrop"] {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  border-radius: inherit;
  box-shadow: none;
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall {
  background-color: color-mix(
    in oklab,
    var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 76%,
    var(--_fluid-primary-container, var(--md-sys-color-primary-container, #4f378b)) 24%
  );
  background-image:
    radial-gradient(
      118% 132% at var(--_wall-light-x, 84%) 48%,
      color-mix(in oklab, var(--_fluid-primary, var(--md-sys-color-primary, #d0bcff)) 34%, transparent) 0%,
      transparent 66%
    ),
    radial-gradient(
      88% 108% at 18% 82%,
      color-mix(in oklab, var(--_fluid-tertiary, var(--md-sys-color-tertiary, #ffd8e4)) 22%, transparent) 0%,
      transparent 64%
    );
}

.akari-fluid-wall__canvas {
  position: absolute;
  inset: 0;
}

/*
 * 出屏: the wall stops clipping so the vine canvas can reach past its edge,
 * and every other layer clips itself to the card instead. The vines inside
 * the card are clipped by their own shader.
 */
.akari-fluid-wall.is-popout {
  /* Shoots hang over the page, so paint above whatever follows the wall. */
  z-index: 1;
  overflow: visible;
  contain: none;
}

.akari-fluid-wall.is-vine-pop-split {
  /* Let the pop-out layer blend against the page, not only the wall. */
  isolation: auto;
}

.akari-fluid-wall.is-popout
  > :not(
    .akari-fluid-wall__vine-canvas,
    .akari-fluid-wall__vine-outside,
    .akari-fluid-wall__vine-ghost,
    .akari-fluid-wall__body
  ) {
  clip-path: inset(0 round var(--_wall-radius));
}

.akari-fluid-wall__canvas canvas {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-long-1, 450ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall.is-painted .akari-fluid-wall__canvas canvas {
  opacity: 1;
}

.akari-fluid-wall__vine-canvas,
.akari-fluid-wall__vine-ghost {
  mix-blend-mode: var(--_vine-blend, normal);
}

.akari-fluid-wall__vine-outside {
  mix-blend-mode: var(--_vine-pop-blend, normal);
}

.akari-fluid-wall__vine-outside--portal,
.akari-fluid-wall__vine-bloom--outside {
  filter: opacity(var(--akari-ui-page-opacity, 1));
  transform: translate(
    var(--akari-ui-page-translate-x, 0px),
    var(--akari-ui-page-translate-y, 0px)
  );
}

.akari-fluid-wall__vine-outside--portal {
  position: absolute;
  /* Above the article and its sticky tab shelf, below the fixed drawers. */
  z-index: 6;
  display: block;
  pointer-events: none;
}

/*
 * Once a bleed or a portal box is measured, these layers take an inline
 * `left` and `width` and set `right: auto` with them: with `inset: 0` still
 * in force, a right-to-left page would drop `left` for `right` and pin the
 * vines to the right edge.
 */
.akari-fluid-wall__vine-canvas,
.akari-fluid-wall__vine-outside {
  position: absolute;
  inset: 0;
  display: block;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
}

.akari-fluid-wall__vine-canvas,
.akari-fluid-wall__vine-outside--portal {
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-extra-long-3, 900ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

@keyframes akari-fluid-vine-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* Flower bloom: an additive layer, so it can only add light to the wall. */
.akari-fluid-wall__vine-bloom {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  mix-blend-mode: plus-lighter;
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-extra-long-3, 900ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__vine-bloom.is-vine-ready {
  opacity: var(--_bloom-alpha, 0);
}

.akari-fluid-wall__bloom-debug {
  position: absolute;
  right: 16px;
  bottom: 14px;
  z-index: 20;
  max-inline-size: calc(100% - 32px);
  display: grid;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgb(0 0 0 / 62%);
  color: #9ff;
  font: 11px/1.2 ui-monospace, monospace;
}

.akari-fluid-wall__bloom-debug label {
  display: flex;
  align-items: center;
  gap: 6px;
}

.akari-fluid-wall__bloom-debug input {
  inline-size: 92px;
}

.akari-fluid-wall__bloom-debug b {
  inline-size: 28px;
  text-align: end;
  font-weight: 500;
}

.akari-fluid-wall__vine-bloom--outside {
  position: absolute;
  z-index: 7;
}

.akari-fluid-wall__bloom-dot {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 50%;
  will-change: transform;
  background: radial-gradient(
    circle,
    rgba(255, 255, 255, 0.9) 0%,
    rgba(255, 205, 235, 0.55) 26%,
    rgba(255, 160, 215, 0) 72%
  );
}

.akari-fluid-wall__vine-canvas.is-vine-ready,
.akari-fluid-wall__vine-outside--portal.is-vine-ready {
  opacity: 1;
  animation: akari-fluid-vine-in var(--md-sys-motion-duration-extra-long-3, 900ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)) both;
}

/* Holds the old plan's last frame while a new one fades in over it. */
.akari-fluid-wall__vine-ghost {
  position: absolute;
  inset: 0;
  display: block;
  inline-size: 100%;
  block-size: 100%;
  opacity: 0;
  pointer-events: none;
}

/*
 * The grid is CSS, not part of the shader: it costs no second draw call, stays
 * one physical pixel wide at any density, and lines up with the card's corners.
 * A fine cell every `--_grid-size`, a stronger line every fifth.
 */
.akari-fluid-wall__grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  /* Lines need more weight on the dark wall, less on the pale one. */
  --_grid-fine: rgb(from var(--md-sys-color-on-surface, #1d1b20) r g b / calc(0.05 * var(--_grid-alpha, 1)));
  --_grid-coarse: rgb(from var(--md-sys-color-on-surface, #1d1b20) r g b / calc(0.08 * var(--_grid-alpha, 1)));
  background-image:
    linear-gradient(to right, var(--_grid-fine) 1px, transparent 1px),
    linear-gradient(to bottom, var(--_grid-fine) 1px, transparent 1px),
    linear-gradient(to right, var(--_grid-coarse) 1px, transparent 1px),
    linear-gradient(to bottom, var(--_grid-coarse) 1px, transparent 1px);
  background-size:
    var(--_grid-size) var(--_grid-size),
    var(--_grid-size) var(--_grid-size),
    calc(var(--_grid-size) * 4) calc(var(--_grid-size) * 4),
    calc(var(--_grid-size) * 4) calc(var(--_grid-size) * 4);
  mask-image: radial-gradient(135% 155% at var(--_wall-light-x, 80%) 46%, #000 0%, rgba(0, 0, 0, 0.55) 58%, transparent 96%);
}

/*
 * The pointer lights the grid, not the liquid: a second copy of the same grid
 * in brighter ink, masked to a soft circle under the cursor. Because it is a
 * child of the masked grid, the two masks intersect and the light dies out
 * toward the corner exactly as the plain lines do.
 */
.akari-fluid-wall__grid-lit {
  position: absolute;
  inset: 0;
  pointer-events: none;
  --_glow-x: 50%;
  --_glow-y: 50%;
  --_lit-alpha: 0;
  --_lit-fine: rgb(from var(--md-sys-color-on-surface, #1d1b20) r g b / 0.22);
  --_lit-coarse: rgb(from var(--md-sys-color-on-surface, #1d1b20) r g b / 0.34);
  background-image:
    linear-gradient(to right, var(--_lit-fine) 1px, transparent 1px),
    linear-gradient(to bottom, var(--_lit-fine) 1px, transparent 1px),
    linear-gradient(to right, var(--_lit-coarse) 1px, transparent 1px),
    linear-gradient(to bottom, var(--_lit-coarse) 1px, transparent 1px);
  background-size:
    var(--_grid-size) var(--_grid-size),
    var(--_grid-size) var(--_grid-size),
    calc(var(--_grid-size) * 4) calc(var(--_grid-size) * 4),
    calc(var(--_grid-size) * 4) calc(var(--_grid-size) * 4);
  mask-image: radial-gradient(
    circle var(--_glow-radius, 240px) at var(--_glow-x) var(--_glow-y),
    #000 0%,
    rgba(0, 0, 0, 0.55) 42%,
    transparent 74%
  );
  opacity: var(--_lit-alpha);
  transition: opacity var(--md-sys-motion-duration-long-1, 450ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__grid-lit {
  --_lit-fine: rgb(from var(--md-sys-color-on-surface, #e6e1e5) r g b / 0.3);
  --_lit-coarse: rgb(from var(--md-sys-color-on-surface, #e6e1e5) r g b / 0.46);
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__grid {
  --_grid-fine: rgb(from var(--md-sys-color-on-surface, #e6e1e5) r g b / calc(0.06 * var(--_grid-alpha, 1)));
  --_grid-coarse: rgb(from var(--md-sys-color-on-surface, #e6e1e5) r g b / calc(0.1 * var(--_grid-alpha, 1)));
}

/*
 * The blossom overlay is a mask rather than an image: the geometry stays crisp
 * at any size, and its colour comes from the tokens, so it belongs to the same
 * scheme as the wall instead of being a picture pasted on top.
 */
.akari-fluid-wall__texture {
  position: absolute;
  inset: 0;
  pointer-events: none;
  mask-image: radial-gradient(135% 155% at var(--_wall-light-x, 80%) 46%, #000 0%, rgba(0, 0, 0, 0.55) 58%, transparent 96%);
}

.akari-fluid-wall__texture-pattern,
.akari-fluid-wall__texture-lit,
.akari-fluid-wall__texture-press {
  position: absolute;
  inset: 0;
  mask-image: var(--_overlay);
  mask-size: var(--_overlay-size, 100% 100%);
  mask-position: center;
  mask-repeat: no-repeat;
}

.akari-fluid-wall__texture-pattern {
  background-color: rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 1);
  opacity: calc(var(--_texture-alpha) * 0.105);
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__texture-pattern {
  opacity: calc(var(--_texture-alpha) * 0.145);
}

.akari-fluid-wall__texture.has-tone .akari-fluid-wall__texture-pattern {
  opacity: calc(var(--_texture-alpha) * 0.42);
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__texture.has-tone .akari-fluid-wall__texture-pattern {
  opacity: calc(var(--_texture-alpha) * 0.55);
}

.akari-fluid-wall__texture.is-vine .akari-fluid-wall__texture-pattern {
  background: linear-gradient(
    135deg,
    rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 0.72),
    rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 1) 48%,
    rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 0.68)
  );
}

/*
 * The pointer field is a background gradient clipped by the generated texture
 * geometry, so every texture unit receives the same local response.
 */
.akari-fluid-wall__texture-lit {
  --_glow-x: 50%;
  --_glow-y: 50%;
  --_lit-alpha: 0;
  background: radial-gradient(
    circle var(--_glow-radius, 240px) at var(--_glow-x) var(--_glow-y),
    rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 0.82) 0%,
    rgb(from var(--_texture-ink, var(--md-sys-color-on-surface, #1d1b20)) r g b / 0.45) 45%,
    transparent 72%
  );
  opacity: calc(var(--_lit-alpha) * var(--_texture-alpha) * 0.55);
  transition: opacity var(--md-sys-motion-duration-long-1, 450ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__texture-press {
  --_press-x: 50%;
  --_press-y: 50%;
  --_press-radius: 0px;
  --_press-alpha: 0;
  --_texture-press-ink: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 86%,
    #ffffff
  );
  background:
    radial-gradient(
      circle var(--_press-radius) at var(--_press-x) var(--_press-y),
      transparent 52%,
      rgb(from var(--_texture-press-ink, var(--md-sys-color-primary, #6750a4)) r g b / 0.9) 68%,
      rgb(from var(--_texture-press-ink, var(--md-sys-color-primary, #6750a4)) r g b / 0.45) 74%,
      transparent 84%
    ),
    radial-gradient(
      circle var(--_press-radius) at var(--_press-x) var(--_press-y),
      rgb(from var(--_texture-press-ink, var(--md-sys-color-primary, #6750a4)) r g b / 0.18) 0%,
      transparent 70%
    );
  opacity: calc(var(--_press-alpha) * var(--_texture-alpha) * 0.55);
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__texture-press {
  --_texture-press-ink: var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff));
}

/*
 * The scrim follows the content instead of sitting on one edge: a wall that
 * hosts a headline on the left must not wash out its right side, where the
 * flow is supposed to show.
 */
.akari-fluid-wall__vine-halo {
  position: absolute;
  inset: 0;
  pointer-events: none;
  --_vine-halo-x: 50%;
  --_vine-halo-y: 50%;
  --_vine-halo-radius: 180px;
  --_vine-halo-alpha: 0;
  background: radial-gradient(
    circle var(--_vine-halo-radius) at var(--_vine-halo-x) var(--_vine-halo-y),
    color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 34%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 14%, transparent) 42%,
    transparent 72%
  );
  opacity: var(--_vine-halo-alpha);
  mix-blend-mode: normal;
  transition: opacity var(--md-sys-motion-duration-medium-4, 400ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__vine-halo {
  background: radial-gradient(
    circle var(--_vine-halo-radius) at var(--_vine-halo-x) var(--_vine-halo-y),
    color-mix(
      in oklab,
      color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 82%, #ffffff) 42%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 82%, #ffffff) 18%,
      transparent
    ) 42%,
    transparent 72%
  );
  mix-blend-mode: screen;
}

.akari-fluid-wall__ribbons,
.akari-fluid-wall__ribbons-hover,
.akari-fluid-wall__ribbons-press {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  overflow: hidden;
  pointer-events: none;
  opacity: var(--_ribbon-alpha, 0.5);
}

.akari-fluid-wall__ribbon-lace {
  fill: none;
  stroke: var(--md-sys-color-on-surface);
  stroke-opacity: 0.16;
  stroke-width: 0.85;
  stroke-linejoin: miter;
  transition: stroke-opacity var(--md-sys-motion-duration-medium-1, 250ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__ribbon-scallop {
  fill: none;
  stroke: var(--md-sys-color-on-surface);
  stroke-opacity: 0.18;
  stroke-width: 0.9;
  transition: stroke-opacity var(--md-sys-motion-duration-medium-1, 250ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__ribbons-hover {
  --_ribbon-glow-x: 50%;
  --_ribbon-glow-y: 50%;
  --_ribbon-glow-radius: 240px;
  --_ribbon-lit-alpha: 0;
  opacity: var(--_ribbon-lit-alpha);
  mask-image: radial-gradient(
    circle var(--_ribbon-glow-radius) at var(--_ribbon-glow-x) var(--_ribbon-glow-y),
    #000 0%,
    #000 18%,
    rgba(0, 0, 0, 0.72) 44%,
    rgba(0, 0, 0, 0.2) 70%,
    transparent 100%
  );
  transition: opacity var(--md-sys-motion-duration-medium-4, 400ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__ribbons-press {
  --_ribbon-press-x: 50%;
  --_ribbon-press-y: 50%;
  --_ribbon-press-radius: 0px;
  --_ribbon-press-alpha: 0;
  opacity: var(--_ribbon-press-alpha);
  mask-image: radial-gradient(
    circle var(--_ribbon-press-radius) at var(--_ribbon-press-x) var(--_ribbon-press-y),
    #000 0%,
    rgba(0, 0, 0, 0.75) 55%,
    transparent 82%
  );
  transition: opacity var(--md-sys-motion-duration-medium-4, 400ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-fluid-wall__ribbon-hover-fill {
  fill: var(--_ribbon-hover-color, #fff);
  fill-opacity: var(--_ribbon-hover-fill-alpha, 0.14);
  stroke: none;
}

.akari-fluid-wall__ribbon-hover-lace,
.akari-fluid-wall__ribbon-hover-scallop {
  fill: none;
  stroke: var(--_ribbon-hover-color, #fff);
  stroke-opacity: var(--_ribbon-hover-stroke-alpha, 0.34);
  stroke-width: 1;
}

.akari-fluid-wall__veil {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(
    100deg,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 44%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 16%, transparent) 48%,
    transparent 82%
  );
}

.akari-fluid-wall[data-placement="center"] .akari-fluid-wall__veil {
  background-image: radial-gradient(
    110% 135% at 50% 56%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 46%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 18%, transparent) 50%,
    transparent 82%
  );
}

.akari-fluid-wall[data-placement="end"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    260deg,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 44%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 16%, transparent) 48%,
    transparent 82%
  );
}

.akari-fluid-wall[data-surface="backdrop"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    100deg,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 34%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 12%, transparent) 48%,
    transparent 80%
  );
}

.akari-fluid-wall[data-surface="backdrop"][data-placement="center"] .akari-fluid-wall__veil {
  background-image: radial-gradient(
    110% 135% at 50% 56%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 36%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 12%, transparent) 50%,
    transparent 80%
  );
}

.akari-fluid-wall[data-surface="backdrop"][data-placement="end"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    260deg,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 34%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface, var(--md-sys-color-surface, #fef7ff)) 12%, transparent) 48%,
    transparent 80%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall__veil {
  background-image: linear-gradient(
    100deg,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 40%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 14%, transparent) 50%,
    transparent 84%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall[data-placement="center"] .akari-fluid-wall__veil {
  background-image: radial-gradient(
    110% 135% at 50% 56%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 44%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 16%, transparent) 50%,
    transparent 84%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall[data-placement="end"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    260deg,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 40%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 14%, transparent) 50%,
    transparent 84%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall[data-surface="backdrop"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    100deg,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 30%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 10%, transparent) 50%,
    transparent 82%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall[data-surface="backdrop"][data-placement="center"] .akari-fluid-wall__veil {
  background-image: radial-gradient(
    110% 135% at 50% 56%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 34%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 10%, transparent) 50%,
    transparent 82%
  );
}

:is([scheme="dark"], [data-theme="dark"], .dark) .akari-fluid-wall[data-surface="backdrop"][data-placement="end"] .akari-fluid-wall__veil {
  background-image: linear-gradient(
    260deg,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 30%, transparent) 0%,
    color-mix(in oklab, var(--_fluid-surface-lowest, var(--md-sys-color-surface-container-lowest, #0f0d13)) 10%, transparent) 50%,
    transparent 82%
  );
}

/*
 * Slots share one column: a header rail, the body, a footer rail. Each block is
 * a plain flex child, so a caller can drop in headings, chips or a form without
 * the wall imposing its own rhythm.
 */
.akari-fluid-wall__body {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(8px, 1.2vw, 14px);
  block-size: 100%;
  padding: clamp(20px, 3.4vw, 34px);
  color: var(--md-sys-color-on-surface, CanvasText);
}

.akari-fluid-wall[data-placement="center"] .akari-fluid-wall__body {
  align-items: center;
  text-align: center;
}

.akari-fluid-wall[data-placement="end"] .akari-fluid-wall__body {
  align-items: flex-end;
  text-align: end;
}

.akari-fluid-wall__block {
  inline-size: 100%;
  max-inline-size: min(62ch, var(--akari-ui-fluid-text-measure, 760px));
}

.akari-fluid-wall__block[data-slot="main"] {
  display: flex;
  flex-direction: column;
  gap: clamp(6px, 1vw, 10px);
}

.akari-fluid-wall__block[data-slot="top"] {
  position: absolute;
  inset-block-start: clamp(20px, 3.4vw, 34px);
  inset-inline-end: clamp(20px, 3.4vw, 34px);
  inline-size: auto;
}

.akari-fluid-wall__block[data-slot="bottom"] {
  position: absolute;
  inset-block-end: clamp(20px, 3.4vw, 34px);
  inset-inline-start: clamp(20px, 3.4vw, 34px);
  inline-size: auto;
}

/* Headings inside a slot inherit the wall's ink rather than the page's. */
.akari-fluid-wall__block :is(h1, h2, h3, p) {
  margin: 0;
  color: inherit;
}

@media (prefers-reduced-motion: reduce) {
  .akari-fluid-wall__canvas canvas,
  .akari-fluid-wall__vine-canvas,
  .akari-fluid-wall__vine-outside--portal,
  .akari-fluid-wall__vine-bloom,
  .akari-fluid-wall__grid-lit,
  .akari-fluid-wall__texture-lit,
  .akari-fluid-wall__vine-halo,
  .akari-fluid-wall__ribbon-lace,
  .akari-fluid-wall__ribbon-scallop,
  .akari-fluid-wall__ribbons-hover,
  .akari-fluid-wall__ribbons-press {
    transition: none;
  }

  .akari-fluid-wall__vine-canvas.is-vine-ready,
  .akari-fluid-wall__vine-outside--portal.is-vine-ready {
    animation: none;
  }
}
</style>
