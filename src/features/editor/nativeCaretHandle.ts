// The Android WebView paints the native text-caret handle in a compositor
// layer above all DOM content, and can leave it on screen after the tap that
// placed the caret — the small dark box that "stays fixed" on the phone. No
// DOM element can cover it, so it has to be dismissed through the selection:
// Chromium only shows the handle for GESTURE-made selections, while a
// programmatically re-applied, identical range hides it. Re-applying keeps
// the selection, the editor focus and therefore the soft keyboard intact;
// clearing the range instead would dismiss the IME.
//
// The remove+add pair runs in one synchronous task, so there is no observable
// empty-selection frame. This is the same mechanism the toolbar's panel menu
// already uses; it is shared here so tap-placed carets get it too.
export interface ReapplyEditorSelectionOptions {
  /**
   * Only act on a caret (or a zero-width cross-block range — Chromium can
   * produce those from a tap near a line edge). Expanded selections keep the
   * native drag handles owned by the user's gesture.
   */
  caretOnly?: boolean
}

export function reapplyEditorSelection(
  host: HTMLElement | null,
  options: ReapplyEditorSelectionOptions = {},
): boolean {
  if (!host) {
    return false
  }

  const selection = document.getSelection()
  if (!selection || selection.rangeCount === 0) {
    return false
  }

  if (options.caretOnly && !selection.isCollapsed && selection.toString().length > 0) {
    return false
  }

  const ranges = Array.from({ length: selection.rangeCount }, (_, index) =>
    selection.getRangeAt(index),
  )
  if (!ranges.some(range => host.contains(range.commonAncestorContainer))) {
    return false
  }

  const clones = ranges.map(range => range.cloneRange())
  selection.removeAllRanges()
  for (const range of clones) {
    selection.addRange(range)
  }

  return true
}

// Give Muya's click handler the frame it schedules to adopt the caret and
// rebuild the block, then hide the handle. A second frame covers WebViews
// that publish the final selection one frame later.
export function scheduleNativeCaretHandleReset(host: HTMLElement | null): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      reapplyEditorSelection(host, { caretOnly: true })
    })
  })
}
