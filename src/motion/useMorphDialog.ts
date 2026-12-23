import {
  computed,
  getCurrentInstance,
  readonly,
  ref,
  shallowRef,
  watch,
  type Ref,
} from 'vue'
import { useUiContext } from '../core'

/** Open state of a dialog that grows out of the button that opened it. */
export interface AkariMorphDialogApi {
  isOpen: Readonly<Ref<boolean>>
  /** The button the dialog grows out of and returns to. */
  trigger: Readonly<Ref<HTMLElement | null>>
  open(trigger: HTMLElement): void
  close(): void
  /** Called by the dialog once its closing animation has ended. */
  finalizeClose(): void
}

export interface MorphDialogOptions {
  /** Custom reactive source whose changes dismiss the open dialog. */
  watchSource?: () => unknown
  /** Dismiss automatically when `useUiContext().value.pagePath` changes. Defaults to `true`. */
  closeOnNavigate?: boolean
}

/**
 * Creates the state of one morph dialog. Closing returns focus to whatever
 * had it before, and leaving the page dismisses the dialog.
 */
export function createMorphDialog(
  options?: MorphDialogOptions,
): AkariMorphDialogApi {
  const isOpen = ref(false)
  const trigger = shallowRef<HTMLElement | null>(null)
  let previousFocus: HTMLElement | null = null

  function open(element: HTMLElement): void {
    if (isOpen.value) return

    if (typeof document !== 'undefined') {
      const active = document.activeElement
      previousFocus = active instanceof HTMLElement ? active : null
    } else {
      previousFocus = null
    }
    trigger.value = element
    isOpen.value = true
  }

  function close(): void {
    isOpen.value = false
  }

  function finalizeClose(): void {
    const focusTarget = previousFocus?.isConnected
      ? previousFocus
      : trigger.value
    focusTarget?.focus({ preventScroll: true })
    previousFocus = null
  }

  if (options?.watchSource) {
    watch(options.watchSource, close)
  } else if (options?.closeOnNavigate !== false && getCurrentInstance()) {
    const uiContext = useUiContext()
    watch(() => uiContext.value.pagePath, close)
  }

  return {
    isOpen: readonly(isOpen),
    trigger: computed(() => trigger.value),
    open,
    close,
    finalizeClose,
  }
}
