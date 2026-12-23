<script setup lang="ts">
import { ReviewSettings, useReview } from '../../../src/review'

const review = useReview()
</script>

<template>
  <section class="wb-section">
    <header class="wb-section__header">
      <h1 class="wb-section__title">Review Plugin</h1>
      <p class="wb-section__lead">
        Select any text inside the sample article below while Review mode is enabled to attach
        annotations, highlight ranges via the CSS Custom Highlight API, and export Markdown.
      </p>
    </header>

    <div class="wb-grid">
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <h2 class="wb-card__title">Inline <code>ReviewSettings</code></h2>
          <m3e-chip variant="outlined">
            {{ review.enabled.value ? 'Active' : 'Disabled' }} · {{ review.current.value.length }}
            notes
          </m3e-chip>
        </div>
        <div class="wb-stage">
          <ReviewSettings />
        </div>
      </m3e-card>

      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <h2 class="wb-card__title">How <code>ReviewTool</code> Works</h2>
        </div>
        <ul style="margin: 0; padding-inline-start: 20px; line-height: 1.7; font-size: 0.9rem">
          <li>
            <strong>Mode switching</strong>: Switch the global preset in the top bar between
            <code>expressive</code> (<code>floating</code>) and <code>clean-docs</code>
            (<code>compact</code>) to compare both overlay layouts.
          </li>
          <li>
            <strong>CSS Custom Highlight API</strong>: Annotations paint using
            <code>::highlight(akari-ui-review)</code> (or any custom <code>highlightName</code>)
            without mutating article DOM nodes.
          </li>
          <li>
            <strong>Markdown export</strong>: Copy all annotations directly from
            <code>ReviewSettings</code> or the compact bar.
          </li>
          <li>
            <strong>App-scoped state</strong>: Shared via <code>createReviewPlugin()</code> so the
            sidebar drawer and this section stay perfectly synchronized.
          </li>
        </ul>
      </m3e-card>
    </div>

    <m3e-card variant="outlined" class="wb-card">
      <div class="wb-card__header">
        <h2 class="wb-card__title">Selectable Sample Article</h2>
      </div>
      <div class="wb-stage" style="line-height: 1.75; font-size: 0.95rem">
        <h3 style="margin: 0">Designing Framework-Agnostic UI Libraries</h3>
        <p style="margin: 0">
          When a component library decouples itself from meta-frameworks, every layout decision
          flows through explicit contracts: reactive context objects, typed injection symbols, and
          scoped CSS custom properties that adapt cleanly to light, dark, and high-contrast themes.
        </p>
        <p style="margin: 0">
          With 4-tier variant resolution, a single page can override a card layout without rewriting
          global presets, while explicit component props retain the highest priority for one-off
          editorial moments.
        </p>
        <p style="margin: 0">
          Heavy optional engines such as shader meshes and markdown parsers stay lazy-loaded so the
          baseline bundle remains compact and immediately interactive across desktop and mobile
          viewports.
        </p>
      </div>
    </m3e-card>
  </section>
</template>
