<script lang="ts">
import type { LinkCardImageFit, LinkCardSurface } from '../prose'

export type LinkCardGridType = 'compact' | 'cover' | 'post'
export type LinkCardGridSurface = LinkCardSurface

export interface LinkDirectoryItem {
  title: string
  url: string
  description?: string
  avatar?: string
  domain?: string
  tags?: readonly string[]
  accentColor?: string
  accentColorDark?: string
}

export interface LinkCardGridProps {
  items: readonly LinkDirectoryItem[]
  heading?: string
  columns?: 1 | 2 | 3
  imageFit?: LinkCardImageFit
  surface?: LinkCardGridSurface
  type?: LinkCardGridType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useUiVariant } from '../core'
import { LinkCard } from '../prose'

const props = withDefaults(defineProps<LinkCardGridProps>(), {
  heading: '',
  imageFit: undefined,
  surface: undefined,
})

type LinkCardGridSurfaceOption = 'auto' | LinkCardGridSurface

const LINK_GRID_TYPES: readonly LinkCardGridType[] = ['compact', 'cover', 'post']
const LINK_GRID_SURFACES: readonly LinkCardGridSurfaceOption[] = ['auto', 'tonal', 'luminous']
const LINK_GRID_COLUMNS: readonly (1 | 2 | 3)[] = [1, 2, 3]

const variant = useUiVariant(
  'LinkCardGrid',
  {
    get type() {
      return props.type
    },
    get surface(): LinkCardGridSurfaceOption | undefined {
      return props.surface
    },
    get columns() {
      return props.columns
    },
  },
  {
    type: 'compact',
    surface: 'auto' as LinkCardGridSurfaceOption,
    columns: 2 as 1 | 2 | 3,
  },
  {
    type: LINK_GRID_TYPES,
    surface: LINK_GRID_SURFACES,
    columns: LINK_GRID_COLUMNS,
  },
)

const resolvedType = computed<LinkCardGridType>(() => variant.value.type)
const resolvedSurface = computed<LinkCardGridSurfaceOption>(() => variant.value.surface)
const resolvedColumns = computed<1 | 2 | 3>(() => variant.value.columns)
const gridStyle = computed<Record<string, string>>(() => ({
  '--akari-link-grid-cols': String(resolvedColumns.value),
}))
</script>

<template>
  <section
    class="akari-link-card-grid"
    :class="`akari-link-card-grid--type-${resolvedType}`"
    :style="gridStyle"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-surface="resolvedSurface === 'auto' ? undefined : resolvedSurface"
  >
    <h2 v-if="props.heading" class="akari-link-card-grid__heading">
      {{ props.heading }}
    </h2>

    <div class="akari-link-card-grid__items">
      <LinkCard
        v-for="(item, index) in props.items"
        :key="`${item.url}-${index}`"
        :title="item.title"
        :url="item.url"
        :description="item.description"
        :image="item.avatar"
        :domain="item.domain"
        :tags="item.tags"
        :accent-color="item.accentColor"
        :accent-color-dark="item.accentColorDark"
        :image-fit="props.imageFit ?? 'cover'"
        :surface="resolvedSurface === 'auto' ? undefined : resolvedSurface"
        :type="resolvedType"
      />
    </div>
  </section>
</template>

<style scoped>
.akari-link-card-grid {
  --akari-link-grid-cols: 2;
  margin-block: 24px;
}

.akari-link-card-grid__heading {
  margin: 0 0 14px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.35;
}

.akari-link-card-grid__items {
  display: grid;
  grid-template-columns: repeat(var(--akari-link-grid-cols, 2), minmax(0, 1fr));
  gap: 14px;
}

.akari-link-card-grid__items :deep(.link-card-wrap),
.akari-link-card-grid__items :deep(.link-card) {
  margin: 0;
  block-size: 100%;
}

@media (max-width: 720px) {
  .akari-link-card-grid__items {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
