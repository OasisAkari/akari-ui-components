// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, h, nextTick } from "vue";
import { renderToString } from "vue/server-renderer";
import { provideUiContext } from "../../src/core";
import { FluidWall, VineSeedControl, readBoardSeed, writeBoardSeed } from "../../src/fluid";

describe("FluidWall SSR -> client hydration and debug/nav guards", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let infoSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    delete (window as unknown as Record<string, unknown>).__akariFluidSeeds;
    window.localStorage.clear();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    infoSpy.mockRestore();
    delete (window as unknown as Record<string, unknown>).__akariFluidSeeds;
    document.body.innerHTML = "";
  });

  it("hydrates FluidWall and VineSeedControl without hydration mismatch warnings", async () => {
    const createApp = () =>
      createSSRApp({
        setup() {
          provideUiContext({ lang: "en" });
          return () =>
            h("div", [
              h(FluidWall, { variant: "silk" }),
              h(VineSeedControl),
            ]);
        },
      });

    const html = await renderToString(createApp());
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    const clientApp = createApp();
    clientApp.mount(container);
    await nextTick();

    const hydrationWarnings = warnSpy.mock.calls.filter((args: unknown[]) =>
      String(args[0] ?? "").toLowerCase().includes("hydration"),
    );
    expect(hydrationWarnings).toEqual([]);

    // debug defaults to false: no console.info and no window global mutation
    expect(infoSpy).not.toHaveBeenCalled();
    expect((window as unknown as Record<string, unknown>).__akariFluidSeeds).toBeUndefined();

    clientApp.unmount();
  });

  it("emits seed diagnostics only when debug is true", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);

    const app = createSSRApp({
      setup() {
        return () => h(FluidWall, { seed: 4242, debug: true });
      },
    });
    app.mount(container);
    await nextTick();

    expect((window as unknown as Record<string, unknown>).__akariFluidSeeds).toMatchObject({
      board: 4242,
    });
    expect(infoSpy).toHaveBeenCalled();

    app.unmount();
  });

  it("registers onBeforeNavigate and capture pointerdown only for animated vine walls", async () => {
    const onBeforeNavigate = vi.fn(() => vi.fn());
    const addSpy = vi.spyOn(window, "addEventListener");

    // 1. Non-vine silk wall: should NOT register route guard or capture pointerdown
    const c1 = document.createElement("div");
    document.body.appendChild(c1);
    const app1 = createSSRApp({
      setup() {
        provideUiContext({ onBeforeNavigate });
        return () => h(FluidWall, { variant: "silk" });
      },
    });
    app1.mount(c1);
    await nextTick();
    expect(onBeforeNavigate).not.toHaveBeenCalled();
    expect(
      addSpy.mock.calls.some(([type, , opts]) => type === "pointerdown" && opts === true),
    ).toBe(false);
    app1.unmount();

    // 2. Static vine wall: should NOT register route guard or capture pointerdown
    const c2 = document.createElement("div");
    document.body.appendChild(c2);
    const app2 = createSSRApp({
      setup() {
        provideUiContext({ onBeforeNavigate });
        return () => h(FluidWall, { variant: "silk", texture: "vine", type: "static" });
      },
    });
    app2.mount(c2);
    await nextTick();
    expect(onBeforeNavigate).not.toHaveBeenCalled();
    app2.unmount();

    // 3. Interactive vine wall: SHOULD register route guard and capture pointerdown
    const unguard = vi.fn();
    const onBeforeNavigateVine = vi.fn(() => unguard);
    const c3 = document.createElement("div");
    document.body.appendChild(c3);
    const app3 = createSSRApp({
      setup() {
        provideUiContext({ onBeforeNavigate: onBeforeNavigateVine });
        return () => h(FluidWall, { variant: "silk", texture: "vine", type: "interactive" });
      },
    });
    app3.mount(c3);
    await nextTick();
    expect(onBeforeNavigateVine).toHaveBeenCalledTimes(1);
    expect(
      addSpy.mock.calls.some(([type, , opts]) => type === "pointerdown" && opts === true),
    ).toBe(true);
    app3.unmount();
    expect(unguard).toHaveBeenCalledTimes(1);

    addSpy.mockRestore();
  });

  it("scopes board seed state per Vue App and supports custom storage keys", async () => {
    let seedA = 0;
    let seedB = 0;

    const appA = createSSRApp({
      setup() {
        writeBoardSeed(1111, "seed-a");
        seedA = readBoardSeed("seed-a");
        return () => h("div");
      },
    });
    const appB = createSSRApp({
      setup() {
        writeBoardSeed(2222, "seed-b");
        seedB = readBoardSeed("seed-b");
        return () => h("div");
      },
    });

    await renderToString(appA);
    await renderToString(appB);

    expect(seedA).toBe(1111);
    expect(seedB).toBe(2222);
    expect(window.localStorage.getItem("seed-a")).toBe("1111");
    expect(window.localStorage.getItem("seed-b")).toBe("2222");
  });
});
