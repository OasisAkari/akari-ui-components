<script lang="ts">
import type { MotionCurve } from '../motion'
import type {
  PostCardCoverPosition,
  PostCardNavigatePayload,
  PostCardProps,
  PostCardType,
} from './PostCard.vue'

export type PostCardGridType = 'grid' | 'bento' | 'magazine' | 'list' | 'compact'
export type PostCardGridColumns = 'auto' | 1 | 2 | 3
export type PostCardGridCardType = 'auto' | PostCardType
export type PostCardGridCoverPosition = 'auto' | PostCardCoverPosition

export interface PostCardGridItem extends Omit<PostCardProps, 'type' | 'coverPosition'> {
  id?: string
  type?: PostCardType
  coverPosition?: PostCardCoverPosition
}

export interface PostCardGridProps {
  items: readonly PostCardGridItem[]
  type?: PostCardGridType
  columns?: PostCardGridColumns
  cardType?: PostCardGridCardType
  coverPosition?: PostCardGridCoverPosition
  sharedTransition?: boolean
  animated?: boolean
  curve?: MotionCurve
}

const POST_CARD_GRID_TYPES: readonly PostCardGridType[] = [
  'grid',
  'bento',
  'magazine',
  'list',
  'compact',
]
const POST_CARD_GRID_COLUMNS: readonly PostCardGridColumns[] = ['auto', 1, 2, 3]
const POST_CARD_GRID_CARD_TYPES: readonly PostCardGridCardType[] = [
  'auto',
  'elevated',
  'filled',
  'outlined',
]
const POST_CARD_GRID_COVER_POSITIONS: readonly PostCardGridCoverPosition[] = [
  'auto',
  'top',
  'side',
  'end',
  'overlay',
]
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useUiVariant } from '../core'
import { StateTransitionGroup } from '../motion'
import PostCard from './PostCard.vue'

type SlotRole =
  | 'grid-item'
  | 'bento-hero'
  | 'bento-tall'
  | 'bento-half'
  | 'bento-wide'
  | 'magazine-lead'
  | 'magazine-sub'
  | 'list-item'
  | 'compact-item'

interface ResolvedSlotLayout {
  role: SlotRole
  span: number
  autoCover: PostCardCoverPosition
}

const props = withDefaults(defineProps<PostCardGridProps>(), {
  sharedTransition: false,
  animated: true,
  curve: 'm3-expressive',
})

const emit = defineEmits<{
  navigate: [payload: PostCardNavigatePayload]
  selectCategory: [category: string]
}>()

const variant = useUiVariant(
  'PostCardGrid',
  {
    get type() {
      return props.type
    },
    get columns() {
      return props.columns
    },
    get cardType() {
      return props.cardType
    },
    get coverPosition() {
      return props.coverPosition
    },
  },
  {
    type: 'grid' as PostCardGridType,
    columns: 'auto' as PostCardGridColumns,
    cardType: 'auto' as PostCardGridCardType,
    coverPosition: 'auto' as PostCardGridCoverPosition,
  },
  {
    type: POST_CARD_GRID_TYPES,
    columns: POST_CARD_GRID_COLUMNS,
    cardType: POST_CARD_GRID_CARD_TYPES,
    coverPosition: POST_CARD_GRID_COVER_POSITIONS,
  },
)

const resolvedType = computed<PostCardGridType>(() => variant.value.type)
const resolvedColumns = computed<PostCardGridColumns>(() => variant.value.columns)
const resolvedCardType = computed<PostCardGridCardType>(() => variant.value.cardType)
const resolvedCoverPosition = computed<PostCardGridCoverPosition>(
  () => variant.value.coverPosition,
)

const gridStyle = computed<Record<string, string> | undefined>(() => {
  if (resolvedType.value === 'grid' && typeof resolvedColumns.value === 'number') {
    return { '--_cols': String(resolvedColumns.value) }
  }
  return undefined
})

function resolveItemKey(item: PostCardGridItem, index: number): string {
  return item.id || item.sharedId || item.url || `post-${index}`
}

function resolveSlotLayout(index: number, total: number): ResolvedSlotLayout {
  switch (resolvedType.value) {
    case 'bento': {
      const pos = index % 4
      if (pos === 0) {
        if (index === total - 1) {
          return { role: 'bento-wide', span: 6, autoCover: 'side' }
        }
        return { role: 'bento-hero', span: 4, autoCover: 'overlay' }
      }
      if (pos === 1) {
        return { role: 'bento-tall', span: 2, autoCover: 'top' }
      }
      if (pos === 2) {
        if (index === total - 1) {
          return { role: 'bento-wide', span: 6, autoCover: 'side' }
        }
        return { role: 'bento-half', span: 3, autoCover: 'top' }
      }
      return { role: 'bento-half', span: 3, autoCover: 'top' }
    }
    case 'magazine': {
      if (index === 0) {
        return { role: 'magazine-lead', span: 6, autoCover: 'side' }
      }
      const rest = total - 1
      if (rest === 1) {
        return { role: 'magazine-sub', span: 6, autoCover: 'side' }
      }
      if (rest % 3 === 0) {
        return { role: 'magazine-sub', span: 2, autoCover: 'top' }
      }
      if (rest % 2 === 0) {
        return { role: 'magazine-sub', span: 3, autoCover: 'top' }
      }
      return {
        role: 'magazine-sub',
        span: index - 1 < rest - 2 ? 2 : 3,
        autoCover: 'top',
      }
    }
    case 'list':
      return { role: 'list-item', span: 1, autoCover: 'side' }
    case 'compact':
      return { role: 'compact-item', span: 1, autoCover: 'end' }
    case 'grid':
    default:
      return { role: 'grid-item', span: 1, autoCover: 'top' }
  }
}

function resolveCardType(item: PostCardGridItem): PostCardType | undefined {
  if (item.type) return item.type
  return resolvedCardType.value === 'auto' ? undefined : resolvedCardType.value
}

function resolveCoverPosition(
  item: PostCardGridItem,
  layout: ResolvedSlotLayout,
): PostCardCoverPosition {
  if (item.coverPosition) return item.coverPosition
  if (resolvedCoverPosition.value !== 'auto') return resolvedCoverPosition.value
  return layout.autoCover
}

const resolvedItems = computed(() => {
  const total = props.items.length
  return props.items.map((item, index) => {
    const layout = resolveSlotLayout(index, total)
    const key = resolveItemKey(item, index)
    return {
      key,
      item,
      role: layout.role,
      span: layout.span,
      cardType: resolveCardType(item),
      coverPosition: resolveCoverPosition(item, layout),
      sharedId: item.sharedId || item.id || item.url || key,
      sharedTransition: item.sharedTransition ?? props.sharedTransition,
    }
  })
})
</script>

<template>
  <div
    class="akari-post-grid-wrap"
    :data-type="resolvedType"
    :data-columns="String(resolvedColumns)"
    :style="gridStyle"
  >
    <StateTransitionGroup
      :disabled="!props.animated"
      :curve="props.curve"
      class="akari-post-grid"
      :class="`akari-post-grid--type-${resolvedType}`"
      :data-type="resolvedType"
      :data-columns="String(resolvedColumns)"
    >
      <div
        v-for="entry in resolvedItems"
        :key="entry.key"
        :data-flip-key="entry.key"
        :data-role="entry.role"
        :data-span="String(entry.span)"
        class="akari-post-grid__slot"
      >
        <PostCard
          class="akari-post-grid__card"
          :title="entry.item.title"
          :url="entry.item.url"
          :excerpt="entry.item.excerpt"
          :date="entry.item.date"
          :formatted-date="entry.item.formattedDate"
          :categories="entry.item.categories"
          :cover="entry.item.cover"
          :cover-dark="entry.item.coverDark"
          :accent-color="entry.item.accentColor"
          :accent-color-dark="entry.item.accentColorDark"
          :views="entry.item.views"
          :reading-time="entry.item.readingTime"
          :pinned="entry.item.pinned"
          :shared-id="entry.sharedId"
          :shared-transition="entry.sharedTransition"
          :type="entry.cardType"
          :cover-position="entry.coverPosition"
          @navigate="emit('navigate', $event)"
          @select-category="emit('selectCategory', $event)"
        />
      </div>
    </StateTransitionGroup>
  </div>
</template>

<style scoped>
.akari-post-grid-wrap {
  container-type: inline-size;
  inline-size: 100%;
}

.akari-post-grid {
  display: grid;
  gap: 16px;
}

.akari-post-grid__slot {
  min-inline-size: 0;
  display: flex;
}

.akari-post-grid__card {
  flex: 1;
  inline-size: 100%;
  block-size: 100%;
}

/* 1. Uniform responsive grid */
.akari-post-grid--type-grid {
  grid-template-columns: repeat(auto-fill, minmax(264px, 1fr));
}

.akari-post-grid--type-grid[data-columns='1'] {
  grid-template-columns: minmax(0, 1fr);
}

.akari-post-grid--type-grid[data-columns='2'] {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.akari-post-grid--type-grid[data-columns='3'] {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

/* 2. Asymmetric 6-column M3 Expressive bento grid */
.akari-post-grid--type-bento {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 16px;
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-span='2'] {
  grid-column: span 2;
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-span='3'] {
  grid-column: span 3;
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-span='4'] {
  grid-column: span 4;
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-span='6'] {
  grid-column: span 6;
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-role='bento-hero'] :deep(.akari-post-card) {
  min-block-size: 292px;
  --akari-post-card-title-size: clamp(1.25rem, 2.2cqi, 1.6rem);
}

.akari-post-grid--type-bento .akari-post-grid__slot[data-role='bento-wide'] :deep(.akari-post-card) {
  --akari-post-card-side-width: clamp(220px, 42%, 380px);
  --akari-post-card-side-aspect: 16 / 10;
  --akari-post-card-title-size: clamp(1.2rem, 2cqi, 1.45rem);
}

/* 3. Editorial magazine lead + flush sub-story rows */
.akari-post-grid--type-magazine {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 18px;
}

.akari-post-grid--type-magazine .akari-post-grid__slot[data-span='2'] {
  grid-column: span 2;
}

.akari-post-grid--type-magazine .akari-post-grid__slot[data-span='3'] {
  grid-column: span 3;
}

.akari-post-grid--type-magazine .akari-post-grid__slot[data-span='6'] {
  grid-column: span 6;
}

.akari-post-grid--type-magazine
  .akari-post-grid__slot[data-role='magazine-lead']
  :deep(.akari-post-card) {
  --akari-post-card-side-width: clamp(240px, 44%, 420px);
  --akari-post-card-side-aspect: 16 / 10;
  --akari-post-card-title-size: clamp(1.35rem, 2.35cqi, 1.75rem);
  --akari-post-card-body-padding: 22px 26px;
}

/* 4. Single-column horizontal media list */
.akari-post-grid--type-list {
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}

.akari-post-grid--type-list :deep(.akari-post-card) {
  --akari-post-card-side-width: clamp(200px, 31%, 288px);
  --akari-post-card-side-aspect: 16 / 10;
  --akari-post-card-excerpt-lines: 2;
}

/* 5. High-density compact archive rows */
.akari-post-grid--type-compact {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.akari-post-grid--type-compact[data-columns='2'] {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
}

.akari-post-grid--type-compact :deep(.akari-post-card) {
  --akari-post-card-radius: 16px;
  --akari-post-card-media-inset: 10px;
  --akari-post-card-side-width: 76px;
  --akari-post-card-side-aspect: 1;
  --akari-post-card-title-size: 16px;
  --akari-post-card-body-padding: 12px 16px;
  --akari-post-card-excerpt-lines: 1;
}

.akari-post-grid--type-compact :deep(.akari-post-card__body) {
  justify-content: center;
  gap: 6px;
}

.akari-post-grid--type-compact :deep(.akari-post-card__media) {
  align-self: center;
  block-size: var(--akari-post-card-side-width);
}

@container (max-width: 820px) {
  .akari-post-grid--type-grid[data-columns='3'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .akari-post-grid--type-bento,
  .akari-post-grid--type-magazine {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .akari-post-grid--type-bento .akari-post-grid__slot[data-span],
  .akari-post-grid--type-magazine .akari-post-grid__slot[data-span] {
    grid-column: span 1;
  }

  .akari-post-grid--type-bento .akari-post-grid__slot[data-role='bento-hero'],
  .akari-post-grid--type-bento .akari-post-grid__slot[data-role='bento-wide'],
  .akari-post-grid--type-magazine .akari-post-grid__slot[data-role='magazine-lead'] {
    grid-column: span 2;
  }

  .akari-post-grid--type-compact[data-columns='2'] {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container (max-width: 560px) {
  .akari-post-grid--type-grid,
  .akari-post-grid--type-grid[data-columns='2'],
  .akari-post-grid--type-grid[data-columns='3'],
  .akari-post-grid--type-bento,
  .akari-post-grid--type-magazine {
    grid-template-columns: minmax(0, 1fr);
  }

  .akari-post-grid--type-bento .akari-post-grid__slot[data-span],
  .akari-post-grid--type-magazine .akari-post-grid__slot[data-span] {
    grid-column: span 1;
  }

  .akari-post-grid--type-compact :deep(.akari-post-card) {
    --akari-post-card-side-width: 64px;
    --akari-post-card-media-inset: 8px;
    --akari-post-card-body-padding: 10px 14px;
  }
}

@media (max-width: 640px) {
  /* Keep compact thumbnails inline and square on mobile viewports. */
  .akari-post-grid--type-compact :deep(.akari-post-card--cover-side.akari-post-card--has-cover) {
    flex-direction: row;
    align-items: center;
  }

  .akari-post-grid--type-compact :deep(.akari-post-card--cover-end.akari-post-card--has-cover) {
    flex-direction: row-reverse;
    align-items: center;
  }

  .akari-post-grid--type-compact :deep(.akari-post-card--cover-side .akari-post-card__media) {
    inline-size: var(--akari-post-card-side-width);
    block-size: var(--akari-post-card-side-width);
    aspect-ratio: 1;
    margin-block: var(--_media-inset);
    margin-inline: var(--_media-inset) 0;
  }

  .akari-post-grid--type-compact :deep(.akari-post-card--cover-end .akari-post-card__media) {
    inline-size: var(--akari-post-card-side-width);
    block-size: var(--akari-post-card-side-width);
    aspect-ratio: 1;
    margin-block: var(--_media-inset);
    margin-inline: 0 var(--_media-inset);
  }
}
</style>
