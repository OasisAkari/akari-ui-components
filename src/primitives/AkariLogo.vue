<script setup lang="ts">
import { computed, useId } from 'vue'

const uid = useId()

const ids = computed(() => ({
  base: `${uid}-base`,
  caustic: `${uid}-caustic`,
  bevel: `${uid}-bevel`,
  ring: `${uid}-ring`,
  star: `${uid}-star`,
  core: `${uid}-core`,
  gem: `${uid}-gem`,
}))

const STAR_PATH =
  'M128 54C137 98 158 119 202 128C158 137 137 158 128 202C119 158 98 137 54 128C98 119 119 98 128 54Z'
</script>

<template>
  <svg
    class="akari-logo"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 256 256"
    width="256"
    height="256"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient :id="ids.base" cx="68%" cy="22%" r="94%" fx="74%" fy="18%">
        <stop offset="0%" class="akari-logo__stop--base-0" />
        <stop offset="30%" class="akari-logo__stop--base-1" />
        <stop offset="68%" class="akari-logo__stop--base-2" />
        <stop offset="100%" class="akari-logo__stop--base-3" />
      </radialGradient>
      <radialGradient :id="ids.caustic" cx="24%" cy="82%" r="68%">
        <stop offset="0%" class="akari-logo__stop--caustic-0" stop-opacity="0.28" />
        <stop offset="48%" class="akari-logo__stop--caustic-1" stop-opacity="0.1" />
        <stop offset="100%" class="akari-logo__stop--caustic-2" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="ids.bevel" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" class="akari-logo__stop--bevel-0" stop-opacity="0.88" />
        <stop offset="38%" class="akari-logo__stop--bevel-1" stop-opacity="0.72" />
        <stop offset="72%" class="akari-logo__stop--bevel-2" stop-opacity="0.82" />
        <stop offset="100%" class="akari-logo__stop--bevel-3" stop-opacity="0.45" />
      </linearGradient>
      <linearGradient :id="ids.ring" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%" class="akari-logo__stop--ring-0" stop-opacity="0.72" />
        <stop offset="50%" class="akari-logo__stop--ring-1" stop-opacity="0.42" />
        <stop offset="100%" class="akari-logo__stop--ring-2" stop-opacity="0.58" />
      </linearGradient>
      <linearGradient :id="ids.star" x1="0.8" y1="0.1" x2="0.15" y2="0.95">
        <stop offset="0%" class="akari-logo__stop--star-0" />
        <stop offset="52%" class="akari-logo__stop--star-1" />
        <stop offset="100%" class="akari-logo__stop--star-2" />
      </linearGradient>
      <radialGradient :id="ids.core" cx="66%" cy="30%" r="72%">
        <stop offset="0%" class="akari-logo__stop--core-0" />
        <stop offset="58%" class="akari-logo__stop--core-1" />
        <stop offset="100%" class="akari-logo__stop--core-2" />
      </radialGradient>
      <radialGradient :id="ids.gem" cx="64%" cy="32%" r="68%">
        <stop offset="0%" class="akari-logo__stop--gem-0" />
        <stop offset="100%" class="akari-logo__stop--gem-1" />
      </radialGradient>
    </defs>

    <rect class="akari-logo__base" width="256" height="256" rx="72" :fill="`url(#${ids.base})`" />
    <rect class="akari-logo__caustic" width="256" height="256" rx="72" :fill="`url(#${ids.caustic})`" />
    <rect
      class="akari-logo__bevel"
      x="4"
      y="4"
      width="248"
      height="248"
      rx="68"
      fill="none"
      :stroke="`url(#${ids.bevel})`"
      stroke-width="4.5"
    />
    <rect
      class="akari-logo__inner-rim"
      x="10"
      y="10"
      width="236"
      height="236"
      rx="62"
      fill="none"
      stroke="#FFFFFF"
      stroke-opacity="0.22"
      stroke-width="1.2"
    />
    <circle
      class="akari-logo__ring"
      cx="128"
      cy="128"
      r="82"
      fill="none"
      :stroke="`url(#${ids.ring})`"
      stroke-width="8"
    />
    <path
      class="akari-logo__shadow"
      :d="STAR_PATH"
      transform="translate(-4 8)"
      opacity="0.22"
    />
    <path
      class="akari-logo__shadow"
      :d="STAR_PATH"
      transform="translate(-2 4)"
      opacity="0.16"
    />
    <path class="akari-logo__star" :d="STAR_PATH" :fill="`url(#${ids.star})`" />
    <circle class="akari-logo__core" cx="128" cy="128" r="24" :fill="`url(#${ids.core})`" />
    <circle class="akari-logo__gem" cx="128" cy="128" r="10.5" :fill="`url(#${ids.gem})`" />
  </svg>
</template>

<style>
.akari-logo {
  display: block;
  width: 100%;
  height: 100%;
  --_logo-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary-container, #ffd8e4) 76%,
    var(--md-sys-color-tertiary, #7d5260) 24%
  );
  --_logo-mid: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 58%,
    var(--md-sys-color-primary-container, #eaddff) 42%
  );
  --_logo-rich: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 92%,
    var(--md-sys-color-secondary, #625b71) 8%
  );
  --_logo-deep: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 44%,
    #100e1c 56%
  );
  --_logo-caustic: color-mix(
    in oklab,
    var(--md-sys-color-secondary-container, #e8def8) 72%,
    white 28%
  );
  --_logo-caustic-mid: var(--md-sys-color-primary, #6750a4);
  --_logo-bevel-a: color-mix(
    in oklab,
    var(--md-sys-color-secondary-container, #e8def8) 70%,
    white 30%
  );
  --_logo-bevel-b: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 76%,
    var(--md-sys-color-primary, #6750a4) 24%
  );
  --_logo-bevel-c: color-mix(
    in oklab,
    var(--md-sys-color-tertiary-container, #ffd8e4) 78%,
    var(--md-sys-color-tertiary, #7d5260) 22%
  );
  --_logo-bevel-d: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 85%,
    white 15%
  );
  --_logo-star-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary-container, #ffd8e4) 14%,
    white
  );
  --_logo-star-mid: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 32%,
    white
  );
  --_logo-star-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 24%,
    white
  );
  --_logo-core-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary-container, #ffd8e4) 55%,
    white 45%
  );
  --_logo-core-mid: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #7d5260) 44%,
    var(--md-sys-color-tertiary-container, #ffd8e4) 56%
  );
  --_logo-core-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 76%,
    var(--md-sys-color-primary-container, #eaddff) 24%
  );
  --_logo-gem-hi: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 78%,
    #100e1c 22%
  );
  --_logo-gem-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 36%,
    #0c0a16 64%
  );
  --_logo-shadow: color-mix(
    in oklab,
    var(--md-sys-color-primary, #6750a4) 30%,
    #090812 70%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-logo,
m3e-theme[scheme='dark'] .akari-logo {
  --_logo-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #efb8c8) 82%,
    white 18%
  );
  --_logo-mid: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 64%,
    var(--md-sys-color-primary-container, #4f378b) 36%
  );
  --_logo-rich: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 78%,
    var(--md-sys-color-primary, #d0bcff) 22%
  );
  --_logo-deep: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 56%,
    #0b0914 44%
  );
  --_logo-caustic: color-mix(
    in oklab,
    var(--md-sys-color-secondary, #ccc2dc) 74%,
    white 26%
  );
  --_logo-caustic-mid: var(--md-sys-color-primary-container, #4f378b);
  --_logo-bevel-a: color-mix(
    in oklab,
    var(--md-sys-color-secondary, #ccc2dc) 72%,
    white 28%
  );
  --_logo-bevel-b: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 86%,
    white 14%
  );
  --_logo-bevel-c: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #efb8c8) 86%,
    white 14%
  );
  --_logo-bevel-d: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 65%,
    white 35%
  );
  --_logo-star-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #efb8c8) 12%,
    white
  );
  --_logo-star-mid: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 22%,
    white
  );
  --_logo-star-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 52%,
    white
  );
  --_logo-core-hi: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #efb8c8) 46%,
    white 54%
  );
  --_logo-core-mid: color-mix(
    in oklab,
    var(--md-sys-color-tertiary, #efb8c8) 76%,
    var(--md-sys-color-tertiary-container, #633b48) 24%
  );
  --_logo-core-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 62%,
    var(--md-sys-color-primary, #d0bcff) 38%
  );
  --_logo-gem-hi: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 82%,
    var(--md-sys-color-primary, #d0bcff) 18%
  );
  --_logo-gem-lo: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 44%,
    #090711 56%
  );
  --_logo-shadow: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 36%,
    #07060d 64%
  );
}

.akari-logo__stop--base-0 {
  stop-color: var(--_logo-hi);
}

.akari-logo__stop--base-1 {
  stop-color: var(--_logo-mid);
}

.akari-logo__stop--base-2 {
  stop-color: var(--_logo-rich);
}

.akari-logo__stop--base-3 {
  stop-color: var(--_logo-deep);
}

.akari-logo__stop--caustic-0 {
  stop-color: var(--_logo-caustic);
}

.akari-logo__stop--caustic-1 {
  stop-color: var(--_logo-caustic-mid);
}

.akari-logo__stop--caustic-2 {
  stop-color: var(--_logo-deep);
}

.akari-logo__stop--bevel-0 {
  stop-color: var(--_logo-bevel-a);
}

.akari-logo__stop--bevel-1 {
  stop-color: var(--_logo-bevel-b);
}

.akari-logo__stop--bevel-2 {
  stop-color: var(--_logo-bevel-c);
}

.akari-logo__stop--bevel-3 {
  stop-color: var(--_logo-bevel-d);
}

.akari-logo__stop--ring-0 {
  stop-color: var(--_logo-bevel-c);
}

.akari-logo__stop--ring-1 {
  stop-color: var(--_logo-bevel-b);
}

.akari-logo__stop--ring-2 {
  stop-color: var(--_logo-bevel-a);
}

.akari-logo__stop--star-0 {
  stop-color: var(--_logo-star-hi);
}

.akari-logo__stop--star-1 {
  stop-color: var(--_logo-star-mid);
}

.akari-logo__stop--star-2 {
  stop-color: var(--_logo-star-lo);
}

.akari-logo__stop--core-0 {
  stop-color: var(--_logo-core-hi);
}

.akari-logo__stop--core-1 {
  stop-color: var(--_logo-core-mid);
}

.akari-logo__stop--core-2 {
  stop-color: var(--_logo-core-lo);
}

.akari-logo__stop--gem-0 {
  stop-color: var(--_logo-gem-hi);
}

.akari-logo__stop--gem-1 {
  stop-color: var(--_logo-gem-lo);
}

.akari-logo__shadow {
  fill: var(--_logo-shadow);
}

@media (forced-colors: active) {
  .akari-logo .akari-logo__base {
    fill: Canvas;
    stroke: CanvasText;
    stroke-width: 8px;
  }

  .akari-logo .akari-logo__caustic,
  .akari-logo .akari-logo__inner-rim,
  .akari-logo .akari-logo__shadow {
    display: none;
  }

  .akari-logo .akari-logo__bevel,
  .akari-logo .akari-logo__ring {
    stroke: CanvasText;
  }

  .akari-logo .akari-logo__star {
    fill: Highlight;
  }

  .akari-logo .akari-logo__core {
    fill: Canvas;
    stroke: CanvasText;
    stroke-width: 4px;
  }

  .akari-logo .akari-logo__gem {
    fill: CanvasText;
  }
}
</style>
