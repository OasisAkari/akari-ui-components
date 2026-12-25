import { describe, expect, it } from "vitest";

import {
  FLUID_FALLBACK_TOKENS,
  FLUID_HERO_TEXTURES,
  FLUID_LOOPS,
  FLUID_TEXTURE_SIZES,
  FLUID_TEXTURE_WEIGHTS,
  FLUID_TEXTURES,
  FLUID_VARIANT_SPECS,
  FLUID_VARIANTS,
  fluidCurtain,
  fluidLoopOffset,
  fluidLoopOffsets,
  fluidNumber,
  fluidPalette,
  fluidRenderSize,
  fluidSeedOffset,
  fluidTextureTone,
  fluidTokensFromSeed,
  buildFluidRibbons,
  ribbonBandPath,
  ribbonLacePath,
  ribbonScallopPath,
  mixFluid,
  mixFluidOklab,
  randomFluidHeroTexture,
  resolveFluid,
  type FluidRgb,
  type FluidTokens,
} from "../../src/fluid/fluid";

function luma([r, g, b]: FluidRgb): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function stopLumas(scheme: "light" | "dark"): number[] {
  return fluidPalette(FLUID_FALLBACK_TOKENS[scheme], scheme).stops.map(luma);
}

describe("mixFluid", () => {
  it("holds the endpoints when the amount leaves 0..1", () => {
    expect(mixFluid([0, 0, 0], [1, 1, 1], -1)).toEqual([0, 0, 0]);
    expect(mixFluid([0, 0, 0], [1, 1, 1], 2)).toEqual([1, 1, 1]);
    const midpoint = mixFluid([0.2, 0.4, 0.6], [0.4, 0.6, 0.2], 0.5);
    expect(midpoint[0]).toBeCloseTo(0.3, 6);
    expect(midpoint[1]).toBeCloseTo(0.5, 6);
    expect(midpoint[2]).toBeCloseTo(0.4, 6);
  });
});

describe("fluidPalette", () => {
  it("keeps the dark wall off both ends of the luminance range", () => {
    // The wall renders additively: a ramp that already reaches white clips, and
    // one anchored on a pure black surface loses every shadow detail.
    const lumas = stopLumas("dark");
    expect(Math.min(...lumas)).toBeLessThan(0.14);
    // The wall sits under the page text: a stop brighter than this reads as a
    // lit panel instead of a background.
    expect(Math.max(...lumas)).toBeLessThan(0.3);
  });

  it("keeps the light wall a tint rather than a darkened panel", () => {
    const lumas = stopLumas("light");
    expect(Math.min(...lumas)).toBeGreaterThan(0.6);
    expect(Math.max(...lumas)).toBeLessThan(0.95);
  });

  it("lifts the dark wall with light but never adds light to the light wall", () => {
    // On a pale ramp an additive core and its bloom clip to white, so the light
    // scheme carries its depth with the container roles instead.
    const dark = fluidPalette(FLUID_FALLBACK_TOKENS.dark, "dark");
    const light = fluidPalette(FLUID_FALLBACK_TOKENS.light, "light");
    expect(dark.lightCore).toBeGreaterThan(0);
    expect(dark.lightHalo).toBeGreaterThan(0);
    expect(light.lightCore).toBe(0);
    expect(light.lightHalo).toBe(0);
    expect(light.bloomStrength).toBe(0);
  });

  it("lights the blossoms on a dark wall and shades them on a pale one", () => {
    const dark = fluidPalette(FLUID_FALLBACK_TOKENS.dark, "dark");
    const light = fluidPalette(FLUID_FALLBACK_TOKENS.light, "light");
    // Additive light only works over a dark ground; over a pale one it blows the
    // petal out, so the same shape is read as depth there instead.
    expect(dark.petalLight).toBeGreaterThan(0);
    expect(dark.petalInk).toBe(0);
    expect(light.petalLight).toBe(0);
    expect(light.petalInk).toBeGreaterThan(0);
  });

  it("takes the neutral from the surface container, not from the bare surface", () => {
    const tokens = { ...FLUID_FALLBACK_TOKENS.dark, surface: [0, 0, 0] as FluidRgb };
    const withContainer = luma(fluidPalette(tokens, "dark").stops[0]!);
    expect(withContainer).toBeCloseTo(luma(FLUID_FALLBACK_TOKENS.dark.surfaceContainer) * 0.2, 2);
    expect(withContainer).toBeGreaterThan(0.005);
  });
});

describe("fluidNumber", () => {
  it("reads the string an attribute hands over and keeps it in range", () => {
    // Attributes arrive as strings from markdown; the shader only survives a
    // finite number inside the range it documents.
    expect(fluidNumber("1.75", 0.6, 5, 1.8)).toBeCloseTo(1.75, 6);
    expect(fluidNumber("9", 0.6, 5, 1.8)).toBe(5);
    expect(fluidNumber(-2, 0.6, 5, 1.8)).toBe(0.6);
  });

  it("falls back instead of passing a broken figure to the shader", () => {
    expect(fluidNumber(undefined, 0, 1, 0.2)).toBe(0.2);
    expect(fluidNumber("wide", 0, 1, 0.2)).toBe(0.2);
    expect(fluidNumber(Number.NaN, 0, 1, 0.2)).toBe(0.2);
  });
});

describe("fluidPalette tone", () => {
  it("pulls the ramp towards the paper as the tone rises", () => {
    // Tone is convergence, not brightening: the dark ramp lifts its shadows and
    // dims its rose crest, and both ends move towards the surface either way.
    const spread = (scheme: "light" | "dark", tone: number) => {
      const lumas = fluidPalette(FLUID_FALLBACK_TOKENS[scheme], scheme, tone).stops.map(luma);
      return Math.max(...lumas) - Math.min(...lumas);
    };
    for (const scheme of ["light", "dark"] as const) {
      expect(spread(scheme, 0.6)).toBeLessThan(spread(scheme, 0));
    }
  });

  it("clamps a tone outside 0..1 to the ends it already has", () => {
    const tokens = FLUID_FALLBACK_TOKENS.dark;
    const full = fluidPalette(tokens, "dark", 1);
    expect(fluidPalette(tokens, "dark", 4).stops).toEqual(full.stops);
    expect(fluidPalette(tokens, "dark", -1).stops).toEqual(fluidPalette(tokens, "dark", 0).stops);
  });

  it("softens the vignette and the bloom as the wall washes out", () => {
    const dark = FLUID_FALLBACK_TOKENS.dark;
    const designed = fluidPalette(dark, "dark", 0);
    const washed = fluidPalette(dark, "dark", 1);
    expect(washed.vignette).toBeLessThan(designed.vignette);
    expect(washed.bloomStrength).toBeLessThan(designed.bloomStrength);
  });
});

describe("fluidLoopOffset", () => {
  it("walks a circle back to its start", () => {
    const loop = { period: 4000, radius: 3 };
    expect(fluidLoopOffset(0, loop).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 0]);
    expect(fluidLoopOffset(1000, loop).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 3]);
    expect(fluidLoopOffset(4000, loop).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 0]);
  });

  it("wraps a negative or oversized clock instead of drifting apart", () => {
    const loop = { period: 4000, radius: 3 };
    expect(fluidLoopOffset(-1000, loop)).toEqual(fluidLoopOffset(3000, loop));
    expect(fluidLoopOffset(9000, loop)).toEqual(fluidLoopOffset(1000, loop));
  });

  it("moves a loop by a fraction of its radius per frame", () => {
    // A period read in the wrong unit turns a fifty-minute drift into a
    // four-second spin; at 30fps every loop must creep, not jump.
    const step = 1 / 30;
    for (const loop of FLUID_LOOPS) {
      const [x0, y0] = fluidLoopOffset(0, loop);
      const [x1, y1] = fluidLoopOffset(step, loop);
      expect(Math.hypot(x1 - x0, y1 - y0) / loop.radius).toBeLessThan(0.02);
    }
  });

  it("packs every loop as an x/y pair for the shader array", () => {
    const elapsed = 1234;
    const offsets = fluidLoopOffsets(elapsed);
    expect(offsets).toHaveLength(FLUID_LOOPS.length * 2);
    FLUID_LOOPS.forEach((loop, index) => {
      expect(offsets[index * 2]).toBeCloseTo(fluidLoopOffset(elapsed, loop)[0], 5);
      expect(offsets[index * 2 + 1]).toBeCloseTo(fluidLoopOffset(elapsed, loop)[1], 5);
    });
  });
});

describe("fluidRenderSize", () => {
  it("caps the backing store by density, edge and area", () => {
    expect(fluidRenderSize(400, 200, 3)).toEqual({ width: 600, height: 300 });

    const wide = fluidRenderSize(2400, 300, 1);
    expect(wide.width).toBe(1400);
    expect(wide.width / wide.height).toBeCloseTo(8, 1);

    const huge = fluidRenderSize(2000, 1600, 2);
    expect(huge.width * huge.height).toBeLessThanOrEqual(1_100_000);
  });

  it("never returns an empty canvas", () => {
    expect(fluidRenderSize(0, 0, 1)).toEqual({ width: 1, height: 1 });
    expect(fluidRenderSize(10, 10, 0)).toEqual({ width: 10, height: 10 });
  });
});

describe("fluid variants", () => {
  it("gives every name a complete spec", () => {
    for (const variant of FLUID_VARIANTS) {
      const spec = FLUID_VARIANT_SPECS[variant];
      expect(spec.scale).toBeGreaterThan(0);
      expect(spec.speed).toBeGreaterThan(0);
      expect(spec.stretch).toHaveLength(2);
      expect(["none", "sakura"]).toContain(spec.texture);
    }
  });

  it("keeps silk on the values the wall shipped with", () => {
    const spec = resolveFluid("silk");
    expect(spec).toMatchObject({
      scale: 1.5,
      curl: 8.5,
      warp: 0.7,
      petal: 0.6,
      grid: 72,
      glow: 1,
      speed: 1,
      tone: 0.2,
      mote: 30,
      curtain: 0,
      texture: "none",
    });
  });

  it("lets a tag override the table, clamped to the shader's range", () => {
    expect(resolveFluid("aurora", { scale: 2 }).scale).toBe(2);
    expect(resolveFluid("aurora", { scale: 99 }).scale).toBe(5);
    expect(resolveFluid("aurora", { scale: "not a number" }).scale).toBe(FLUID_VARIANT_SPECS.aurora.scale);
    expect(resolveFluid("aurora", { texture: "sakura" }).texture).toBe("sakura");
    expect(resolveFluid("aurora", { texture: "lace" }).texture).toBe("lace");
    expect(resolveFluid("aurora", { texture: "confetti" }).texture).toBe("none");
  });

  it("gives every overlay a tile size, a weight and a usable alpha", () => {
    for (const texture of FLUID_TEXTURES) {
      expect(FLUID_TEXTURE_SIZES[texture]).toBeGreaterThan(0);
      expect(FLUID_TEXTURE_WEIGHTS[texture]).toBeGreaterThanOrEqual(0);
      if (texture !== "none") expect(FLUID_TEXTURE_WEIGHTS[texture]).toBeGreaterThan(0);
    }
    expect(FLUID_TEXTURE_WEIGHTS.none).toBe(0);
    expect(resolveFluid("aurora", { texture: "dots" }).textureOpacity).toBeGreaterThan(0);
    expect(resolveFluid("silk", { texture: "vine" }).texture).toBe("vine");
    expect(resolveFluid("silk", { texture: "waves" }).texture).toBe("none");
  });

  it("falls back to silk for a name it does not know", () => {
    expect(resolveFluid("plasma").scale).toBe(FLUID_VARIANT_SPECS.silk.scale);
    expect(resolveFluid(undefined).scale).toBe(FLUID_VARIANT_SPECS.silk.scale);
  });

  it("gives the curtain a clock that follows the speed", () => {
    expect(fluidCurtain(10)).toBeCloseTo(fluidCurtain(10, 1), 6);
    expect(fluidCurtain(10, 2)).toBeGreaterThan(fluidCurtain(10, 1));
    expect(fluidCurtain(0)).toBe(0);
  });

  it("paints ink on paper and light on a dark wall", () => {
    expect(fluidTextureTone("auto", "light")).toBe("ink");
    expect(fluidTextureTone("auto", "dark")).toBe("light");
    expect(fluidTextureTone("ink", "dark")).toBe("ink");
    expect(fluidTextureTone(undefined, "dark")).toBe("light");
  });

  it("lets the accent decide how much of the warm role reaches the ramp", () => {
    const cool = fluidPalette(FLUID_FALLBACK_TOKENS.dark, "dark", 0, 0).stops[3];
    const warm = fluidPalette(FLUID_FALLBACK_TOKENS.dark, "dark", 0, 1).stops[3];
    expect(warm[0]).toBeGreaterThan(cool[0]);
  });
});

describe("buildFluidRibbons", () => {
  it("lays ribbons across the wall, entering and leaving outside it", () => {
    const ribbons = buildFluidRibbons(1200, 320, 7, 5);
    expect(ribbons).toHaveLength(5);
    expect(ribbons.map((ribbon) => ribbon.layer)).toEqual([0, 1, 2, 3, 4]);
    let horizontalCrossings = 0;
    for (const ribbon of ribbons) {
      const [x0, y0, , , , , x3, y3] = ribbon.curve;
      const startsOutside = x0 < 0 || y0 < 0 || x0 > 1200 || y0 > 320;
      const endsOutside = x3 < 0 || y3 < 0 || x3 > 1200 || y3 > 320;
      expect(startsOutside || endsOutside).toBe(true);
      expect(ribbon.width).toBeGreaterThanOrEqual(20);
      expect(ribbon.width).toBeLessThanOrEqual(34);
      expect(ribbon.points.length).toBeGreaterThan(4);
      if ((x0 < 0 && x3 > 1200) || (x0 > 1200 && x3 < 0)) horizontalCrossings += 1;
    }
    expect(horizontalCrossings).toBeLessThanOrEqual(1);
  });

  it("redraws the same ribbons for the same seed and nothing for an empty wall", () => {
    expect(buildFluidRibbons(800, 240, 11, 4)).toEqual(buildFluidRibbons(800, 240, 11, 4));
    expect(buildFluidRibbons(800, 240, 12, 4)).not.toEqual(buildFluidRibbons(800, 240, 11, 4));
    expect(buildFluidRibbons(0, 0, 1, 3)).toEqual([]);
  });

  it("stretches the ribbons picked for a layout frame instead of re-picking them", () => {
    const layout = { width: 800, height: 240 };
    expect(buildFluidRibbons(800, 240, 11, 6, layout)).toEqual(buildFluidRibbons(800, 240, 11, 6));
    let previous = buildFluidRibbons(640, 240, 11, 6, layout);
    for (let width = 644; width <= 1040; width += 4) {
      const ribbons = buildFluidRibbons(width, 240, 11, 6, layout);
      ribbons.forEach((ribbon, index) => {
        expect(ribbon.width).toBe(previous[index]!.width);
        expect(ribbon.span).toBe(previous[index]!.span);
        ribbon.points.forEach(([x, y], point) => {
          const [px, py] = previous[index]!.points[point]!;
          expect(Math.hypot(x - px, y - py)).toBeLessThanOrEqual(4.01);
        });
      });
      previous = ribbons;
    }
    const florets = (width: number) =>
      buildFluidRibbons(width, 240, 11, 6, layout).map((ribbon) => ribbonLacePath(ribbon).split("Z").length);
    expect(florets(640)).toEqual(florets(1040));
  });

  it("adds independent bends and spreads ribbon centerlines", () => {
    const ribbons = buildFluidRibbons(1200, 320, 7, 5);
    const signatures = new Set(
      ribbons.map((ribbon) =>
        [8, 16, 24]
          .map((index) => ribbon.points[index]!.map((value) => Math.round(value / 24)).join(","))
          .join("|"),
      ),
    );
    expect(signatures.size).toBe(ribbons.length);

    for (const ribbon of ribbons) {
      const [x0, y0, , , , , x3, y3] = ribbon.curve;
      const chordX = x3 - x0;
      const chordY = y3 - y0;
      const chordLength = Math.hypot(chordX, chordY) || 1;
      const maxDeviation = Math.max(
        ...ribbon.points.slice(1, -1).map((point) =>
          Math.abs((point[0] - x0) * chordY - (point[1] - y0) * chordX) / chordLength,
        ),
      );
      expect(maxDeviation).toBeGreaterThan(1);
    }
  });

  it("cuts both edges of the band into a continuous scallop", () => {
    const ribbon = buildFluidRibbons(900, 300, 3, 1)[0]!;
    const band = ribbonBandPath(ribbon);
    expect(band.startsWith("M")).toBe(true);
    expect(band.endsWith("Z")).toBe(true);

    const outer = ribbonScallopPath(ribbon, 1);
    const inner = ribbonScallopPath(ribbon, -1);
    expect(outer.split("L").length).toBeGreaterThan(40);
    expect((outer.match(/M/g) ?? []).length).toBeGreaterThan(20);
    expect(outer).not.toBe(inner);
    expect(ribbonScallopPath(ribbon, 1, 40)).not.toBe(outer);
    const occluder = { ...ribbon, width: ribbon.width + 24 };
    expect(ribbonScallopPath(ribbon, 1, 0, [occluder])).toBe("");
    expect(ribbonLacePath(ribbon, [ribbon])).toBe("");

    // The trim rides the band's own edge, so it cannot leave the ribbon's box
    // by more than the scallop amplitude.
    const xs = ribbon.points.map((point) => point[0]);
    const ys = ribbon.points.map((point) => point[1]);
    const margin = ribbon.width / 2 + Math.max(1.6, ribbon.width * 0.42) + 2;
    const numbers = outer.match(/-?\d+(\.\d+)?/g)!.map(Number);
    for (let index = 0; index < numbers.length; index += 2) {
      expect(numbers[index]).toBeGreaterThanOrEqual(Math.min(...xs) - margin);
      expect(numbers[index]).toBeLessThanOrEqual(Math.max(...xs) + margin);
      expect(numbers[index + 1]).toBeGreaterThanOrEqual(Math.min(...ys) - margin);
      expect(numbers[index + 1]).toBeLessThanOrEqual(Math.max(...ys) + margin);
    }
  });

  it("draws leaf florets inside the ribbon", () => {
    const ribbon = buildFluidRibbons(900, 300, 3, 1)[0]!;
    const lace = ribbonLacePath(ribbon);
    expect(lace).toContain("C");
    expect(lace).toContain("Z");
    expect((lace.match(/M/g) ?? []).length).toBeGreaterThan(10);
  });

});


describe("fluidSeedOffset", () => {
  it("is reproducible and moves the field for a different seed", () => {
    expect(fluidSeedOffset(7)).toEqual(fluidSeedOffset(7));
    expect(fluidSeedOffset(7)).not.toEqual(fluidSeedOffset(8));
  });

  it("stays inside the tile the shader expects", () => {
    for (let seed = 1; seed <= 64; seed += 1) {
      const [x, y] = fluidSeedOffset(seed);
      expect(Math.abs(x)).toBeLessThanOrEqual(16);
      expect(Math.abs(y)).toBeLessThanOrEqual(16);
    }
  });
});

describe("randomFluidHeroTexture", () => {
  it("spreads the whole range over the hero textures", () => {
    expect(randomFluidHeroTexture(() => 0)).toBe(FLUID_HERO_TEXTURES[0]);
    expect(randomFluidHeroTexture(() => 0.999999)).toBe(FLUID_HERO_TEXTURES.at(-1));
    // Math.random never returns 1, but a stand-in might.
    expect(randomFluidHeroTexture(() => 1)).toBe(FLUID_HERO_TEXTURES.at(-1));
    const seen = new Set(
      FLUID_HERO_TEXTURES.map((_, i) =>
        randomFluidHeroTexture(() => (i + 0.5) / FLUID_HERO_TEXTURES.length),
      ),
    );
    expect(seen.size).toBe(FLUID_HERO_TEXTURES.length);
  });

  it("leaves out the empty wall and the vine", () => {
    expect(FLUID_HERO_TEXTURES).toEqual(["sakura", "petals", "stars", "lace", "dots"]);
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { provideUiContext, provideUiVariants, whenHostReady } from "../../src/core";
import { getGpuTier, hasUsableGpu } from "../../src/gpu";
import {
  FLUID_DEMO_LOCALES,
  FluidWall,
  FluidWallPlayground,
  VineSeedControl,
  createFluidPlugin,
} from "../../src/fluid";

describe("FluidWall SSR, variants, plugin, and zero-coupling", () => {
  it("resolves type variant through 4-tier priority without default in withDefaults", async () => {
    const renderWall = (options: {
      propType?: "interactive" | "ambient" | "static";
      presetType?: "interactive" | "ambient" | "static";
      pageType?: "interactive" | "ambient" | "static";
    }) => {
      const app = createSSRApp({
        setup() {
          if (options.presetType) {
            provideUiVariants({ FluidWall: { type: options.presetType } });
          }
          if (options.pageType) {
            provideUiContext({ pageVariants: { FluidWall: { type: options.pageType } } });
          }
          return () =>
            h(FluidWall, options.propType !== undefined ? { type: options.propType } : {});
        },
      });
      return renderToString(app);
    };

    expect(await renderWall({})).toContain('data-type="interactive"');
    expect(await renderWall({ presetType: "ambient" })).toContain('data-type="ambient"');
    expect(await renderWall({ presetType: "ambient", pageType: "static" })).toContain('data-type="static"');
    expect(await renderWall({ presetType: "ambient", pageType: "static", propType: "interactive" })).toContain(
      'data-type="interactive"',
    );
  });

  it("exposes createFluidPlugin with heroBackdrops and optional global registration", () => {
    const plugin = createFluidPlugin();
    expect(plugin.name).toBe("akari-fluid");
    expect(plugin.heroBackdrops?.fluid).toBe(FluidWall);

    const registered = new Map<string, unknown>();
    const fakeApp = {
      component(name: string, comp: unknown) {
        registered.set(name, comp);
      },
    } as never;

    plugin.setup?.({ app: fakeApp });
    expect(registered.size).toBe(0);

    const globalPlugin = createFluidPlugin({ globalComponents: true, backdropName: "silk-wall" });
    expect(globalPlugin.heroBackdrops?.["silk-wall"]).toBe(FluidWall);
    globalPlugin.setup?.({ app: fakeApp });
    expect(registered.get("FluidWall")).toBe(FluidWall);
    expect(registered.get("FluidWallPlayground")).toBe(FluidWallPlayground);
    expect(registered.get("VineSeedControl")).toBe(VineSeedControl);
  });

  it("renders FluidWallPlayground and VineSeedControl with localized 6-locale strings", async () => {
    for (const lang of ["en", "zh", "ja", "ko", "fr", "ar"] as const) {
      const app = createSSRApp({
        setup() {
          provideUiContext({ lang });
          return () => h("div", [h(FluidWallPlayground), h(VineSeedControl)]);
        },
      });
      const html = await renderToString(app);
      expect(html).toContain(FLUID_DEMO_LOCALES[lang]!.fluidDemoPreview);
      expect(html).toContain(FLUID_DEMO_LOCALES[lang]!.vineSeedLabel);
    }
  });

  it("keeps core GPU and host readiness helpers SSR-safe", async () => {
    const tier = await getGpuTier();
    expect(tier.tier).toBe("BAD");
    expect(await hasUsableGpu()).toBe(false);
    await expect(whenHostReady()).resolves.toBeUndefined();
  });

  it("rejects invalid type variants via allowed validator and falls back cleanly", async () => {
    const app = createSSRApp({
      setup() {
        provideUiVariants({ FluidWall: { type: "invalid-mode" as never } });
        return () => h(FluidWall);
      },
    });
    expect(await renderToString(app)).toContain('data-type="interactive"');
  });

  it("keeps FluidWall free of VitePress coupling and static three imports", () => {
    const wallSrc = readFileSync(resolve(process.cwd(), "src/fluid/FluidWall.vue"), "utf8");
    expect(wallSrc).not.toMatch(/from\s+["']vitepress["']/);
    expect(wallSrc).not.toContain("virtual:akari-");
    expect(wallSrc).not.toContain("useAkariConfig");
    expect(wallSrc).not.toContain(".akari-prose");
    expect(wallSrc).not.toContain("html.dark");
    expect(wallSrc).not.toContain("--akari-doc-");
    expect(wallSrc).not.toContain("--akari-page-");
    expect(wallSrc).not.toContain(":global(:is(");
    expect(wallSrc).not.toMatch(/^\s*import\s+\{[^}]+\}\s+from\s+["']\.\/vine3d["']/m);
    expect(wallSrc).not.toMatch(/from\s+["']\.\/env["']/);
    expect(wallSrc).not.toMatch(/from\s+["']\.\/vinePlan["']/);
    expect(wallSrc).toMatch(/from\s+["']\.\.\/gpu["']/);
    expect(wallSrc).toMatch(/import\s+type\s+\{[^}]+\}\s+from\s+["']\.\/vine3d["']/);
    expect(wallSrc).toMatch(/import\(["']\.\/vine3d["']\)/);

    const metaSrc = readFileSync(resolve(process.cwd(), "src/fluid/vineMeta.ts"), "utf8");
    expect(metaSrc).not.toContain("three");

    const seedSrc = readFileSync(resolve(process.cwd(), "src/fluid/VineSeedControl.vue"), "utf8");
    expect(seedSrc).not.toContain("vine3d");
    expect(seedSrc).not.toContain("three");

    const pgSrc = readFileSync(resolve(process.cwd(), "src/fluid/FluidWallPlayground.vue"), "utf8");
    expect(pgSrc).not.toContain("vine3d");
    expect(pgSrc).not.toContain("three");
    expect(pgSrc).not.toContain("useAkariI18n");
    expect(pgSrc).not.toContain("--akari-doc-");
    expect(pgSrc).not.toContain("dockDemo");

    const i18nSrc = readFileSync(resolve(process.cwd(), "src/fluid/i18n.ts"), "utf8");
    expect(i18nSrc).not.toContain("dockDemo");
  });
});

function saturation([r, g, b]: FluidRgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function rgbFromHex(hex: string): FluidRgb {
  const value = hex.replace(/^#/, "");
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ];
}

const GREEN_TOKENS: Readonly<Record<"light" | "dark", FluidTokens>> = {
  light: {
    primary: rgbFromHex("#386a20"),
    primaryContainer: rgbFromHex("#b7f397"),
    secondary: rgbFromHex("#55624c"),
    secondaryContainer: rgbFromHex("#d9e7cb"),
    tertiary: rgbFromHex("#19686a"),
    tertiaryContainer: rgbFromHex("#a8eff0"),
    surface: rgbFromHex("#fdfdf5"),
    surfaceContainer: rgbFromHex("#edeee6"),
    onSurface: rgbFromHex("#1a1c18"),
  },
  dark: {
    primary: rgbFromHex("#9cd67d"),
    primaryContainer: rgbFromHex("#205107"),
    secondary: rgbFromHex("#bdcbb0"),
    secondaryContainer: rgbFromHex("#3e4a36"),
    tertiary: rgbFromHex("#a0cfd0"),
    tertiaryContainer: rgbFromHex("#1e4e4f"),
    surface: rgbFromHex("#121410"),
    surfaceContainer: rgbFromHex("#1e201b"),
    onSurface: rgbFromHex("#e3e3dc"),
  },
};

const ORANGE_TOKENS: Readonly<Record<"light" | "dark", FluidTokens>> = {
  light: {
    primary: rgbFromHex("#9a4500"),
    primaryContainer: rgbFromHex("#ffdbc9"),
    secondary: rgbFromHex("#765848"),
    secondaryContainer: rgbFromHex("#ffdbc9"),
    tertiary: rgbFromHex("#656032"),
    tertiaryContainer: rgbFromHex("#ede4aa"),
    surface: rgbFromHex("#fff8f6"),
    surfaceContainer: rgbFromHex("#f8ebe5"),
    onSurface: rgbFromHex("#221a15"),
  },
  dark: {
    primary: rgbFromHex("#ffb68c"),
    primaryContainer: rgbFromHex("#753400"),
    secondary: rgbFromHex("#e6beab"),
    secondaryContainer: rgbFromHex("#5c4132"),
    tertiary: rgbFromHex("#d0c890"),
    tertiaryContainer: rgbFromHex("#4d481d"),
    surface: rgbFromHex("#19120e"),
    surfaceContainer: rgbFromHex("#261e19"),
    onSurface: rgbFromHex("#f0dfd7"),
  },
};

const MONOCHROME_TOKENS: Readonly<Record<"light" | "dark", FluidTokens>> = {
  light: {
    primary: rgbFromHex("#5e5e5e"),
    primaryContainer: rgbFromHex("#e2e2e2"),
    secondary: rgbFromHex("#5e5e5e"),
    secondaryContainer: rgbFromHex("#e2e2e2"),
    tertiary: rgbFromHex("#5e5e5e"),
    tertiaryContainer: rgbFromHex("#e2e2e2"),
    surface: rgbFromHex("#f9f9f9"),
    surfaceContainer: rgbFromHex("#eeeeee"),
    onSurface: rgbFromHex("#1b1b1b"),
  },
  dark: {
    primary: rgbFromHex("#c6c6c6"),
    primaryContainer: rgbFromHex("#474747"),
    secondary: rgbFromHex("#c6c6c6"),
    secondaryContainer: rgbFromHex("#474747"),
    tertiary: rgbFromHex("#c6c6c6"),
    tertiaryContainer: rgbFromHex("#474747"),
    surface: rgbFromHex("#131313"),
    surfaceContainer: rgbFromHex("#1f1f1f"),
    onSurface: rgbFromHex("#e2e2e2"),
  },
};

describe("OKLab/OKLCH fluid color derivation and hygiene", () => {
  it("mixFluidOklab holds endpoints, stays in gamut, and mixes perceptually", () => {
    const a: FluidRgb = [0.1, 0.45, 0.85];
    const b: FluidRgb = [0.92, 0.55, 0.12];
    expect(mixFluidOklab(a, b, -0.5)).toEqual(a);
    expect(mixFluidOklab(a, b, 1.5)).toEqual(b);

    const mid = mixFluidOklab(a, b, 0.5);
    for (const channel of mid) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
    const linearMid = mixFluid(a, b, 0.5);
    expect(mid).not.toEqual(linearMid);
  });

  it("responds dynamically to green and orange seeds across dark and light schemes", () => {
    const greenDark = fluidPalette(GREEN_TOKENS.dark, "dark");
    const orangeDark = fluidPalette(ORANGE_TOKENS.dark, "dark");
    expect(greenDark.stops[2]![1]).toBeGreaterThan(greenDark.stops[2]![0]);
    expect(orangeDark.stops[2]![0]).toBeGreaterThan(orangeDark.stops[2]![2]);
    expect(greenDark.spark[1]).toBeGreaterThan(greenDark.spark[0]);
    expect(orangeDark.spark[0]).toBeGreaterThan(orangeDark.spark[2]);

    const greenLight = fluidPalette(GREEN_TOKENS.light, "light");
    const orangeLight = fluidPalette(ORANGE_TOKENS.light, "light");
    expect(greenLight.stops[0]![1]).toBeGreaterThan(greenLight.stops[0]![0]);
    expect(orangeLight.stops[0]![0]).toBeGreaterThan(orangeLight.stops[0]![2]);
    expect(greenLight.core[1]).toBeGreaterThan(greenLight.core[0]);
    expect(orangeLight.core[0]).toBeGreaterThan(orangeLight.core[2]);
  });

  it("keeps dark highlights saturated without white washout and light lights tinted", () => {
    for (const tokens of [FLUID_FALLBACK_TOKENS.dark, GREEN_TOKENS.dark, ORANGE_TOKENS.dark]) {
      const palette = fluidPalette(tokens, "dark");
      for (const light of [palette.core, palette.halo, palette.spark]) {
        expect(saturation(light)).toBeGreaterThan(0.15);
        expect(luma(light)).toBeLessThan(0.78);
      }
    }

    for (const tokens of [FLUID_FALLBACK_TOKENS.light, GREEN_TOKENS.light, ORANGE_TOKENS.light]) {
      const palette = fluidPalette(tokens, "light");
      for (const light of [palette.core, palette.halo, palette.spark]) {
        expect(luma(light)).toBeLessThan(0.75);
      }
    }
  });

  it("keeps monochrome palettes strictly neutral across all stops and lights", () => {
    for (const scheme of ["light", "dark"] as const) {
      const palette = fluidPalette(MONOCHROME_TOKENS[scheme], scheme);
      for (const rgb of [...palette.stops, palette.core, palette.halo, palette.spark]) {
        const spread = Math.max(...rgb) - Math.min(...rgb);
        expect(spread).toBeLessThan(0.002);
      }
    }
  });

  it("removes hardcoded pink mote RGB in vine3d.ts and sRGB color-mix in FluidWall.vue", () => {
    const vineSrc = readFileSync(resolve(process.cwd(), "src/fluid/vine3d.ts"), "utf8");
    expect(vineSrc).not.toContain("0.62, 0.82");
    expect(vineSrc).not.toContain("setRGB(1, 0.62, 0.82)");
    expect(vineSrc).not.toMatch(/lightWall\s*\?\s*0\.62\s*:\s*0\.62/);

    const wallSrc = readFileSync(resolve(process.cwd(), "src/fluid/FluidWall.vue"), "utf8");
    expect(wallSrc).not.toContain("color-mix(in srgb");
    expect(wallSrc).toMatch(
      /watch\(\s*\(\)\s*=>\s*\[props\.variant,\s*props\.scale,\s*props\.curl,\s*props\.tone[\s\S]*?fluidPalette\(/,
    );
  });

  it("supports backdrop surface mode, renders veil without slot content, and strips non-HTML hero/pattern attrs", async () => {
    const app = createSSRApp({
      setup() {
        return () =>
          h(FluidWall, {
            surface: "backdrop",
            scheme: "dark",
            hero: { src: "", alt: "backdrop" },
            pattern: "dots",
            "aria-hidden": "true",
            class: "custom-backdrop",
          } as never);
      },
    });
    const html = await renderToString(app);
    expect(html).toContain('data-surface="backdrop"');
    expect(html).toContain("akari-fluid-wall__veil");
    expect(html).toContain("custom-backdrop");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('hero=');
    expect(html).not.toContain("[object Object]");
    expect(html).not.toContain('pattern=');
  });

  it("boosts stops[2] vibrancy on fallback tokens while keeping monochrome neutral", () => {
    const light = fluidPalette(FLUID_FALLBACK_TOKENS.light, "light");
    const dark = fluidPalette(FLUID_FALLBACK_TOKENS.dark, "dark");
    expect(saturation(light.stops[2])).toBeGreaterThan(0.14);
    expect(saturation(dark.stops[2])).toBeGreaterThan(0.55);

    for (const scheme of ["light", "dark"] as const) {
      const mono = fluidPalette(MONOCHROME_TOKENS[scheme], scheme);
      for (const rgb of [...mono.stops, mono.core, mono.halo, mono.spark]) {
        expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.002);
      }
    }
  });

  it("derives valid fluid tokens from seed hues across light and dark schemes", () => {
    const seeds = {
      purple: rgbFromHex("#6750a4"),
      teal: rgbFromHex("#006874"),
      crimson: rgbFromHex("#b3261e"),
      green: rgbFromHex("#386a20"),
      orange: rgbFromHex("#9a4500"),
      grey: rgbFromHex("#777777"),
    } as const;

    for (const [name, seed] of Object.entries(seeds)) {
      for (const scheme of ["light", "dark"] as const) {
        const tokens = fluidTokensFromSeed(seed, scheme);
        const palette = fluidPalette(tokens, scheme);
        const lumas = palette.stops.map(luma);
        if (scheme === "dark") {
          expect(Math.max(...lumas), `${name} dark max luma`).toBeLessThan(0.3);
        } else {
          expect(Math.min(...lumas), `${name} light min luma`).toBeGreaterThan(0.6);
          expect(Math.max(...lumas), `${name} light max luma`).toBeLessThan(0.95);
        }
        if (name === "grey") {
          for (const rgb of [...Object.values(tokens), ...palette.stops, palette.core, palette.halo, palette.spark]) {
            expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.002);
          }
        }
      }
    }

    const tealDark = fluidTokensFromSeed(seeds.teal, "dark");
    const crimsonDark = fluidTokensFromSeed(seeds.crimson, "dark");
    const greenDark = fluidTokensFromSeed(seeds.green, "dark");
    const orangeDark = fluidTokensFromSeed(seeds.orange, "dark");
    expect(tealDark.primary[2]).toBeGreaterThan(tealDark.primary[0]);
    expect(crimsonDark.primary[0]).toBeGreaterThan(crimsonDark.primary[1]);
    expect(greenDark.primary[1]).toBeGreaterThan(greenDark.primary[0]);
    expect(orangeDark.primary[0]).toBeGreaterThan(orangeDark.primary[2]);
  });

  it("emits --_fluid-primary CSS vars in SSR when color prop is passed", async () => {
    const app = createSSRApp({
      setup() {
        return () => h(FluidWall, { color: "#006874", scheme: "light", surface: "backdrop" });
      },
    });
    const html = await renderToString(app);
    expect(html).toContain("--_fluid-primary:");
    expect(html).toContain("--_fluid-primary-container:");
    expect(html).toContain("--_fluid-tertiary:");
    expect(html).toContain("--akari-energy-shift:");
  });
});
