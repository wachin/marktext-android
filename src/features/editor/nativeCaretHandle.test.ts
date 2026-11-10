// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest'
import { reapplyEditorSelection } from './nativeCaretHandle'

function appendEditorHost() {
  const host = document.createElement('div')
  host.innerHTML
    = '<span class="mu-content" contenteditable="true">alpha beta</span>'
      + '<span class="mu-content" contenteditable="true">second paragraph</span>'
  document.body.appendChild(host)

  const [first, second] = Array.from(host.querySelectorAll('span'))
  return {
    host,
    first: first.firstChild as Text,
    second: second.firstChild as Text,
  }
}

function selectRange(startNode: Node, startOffset: number, endNode: Node, endOffset: number) {
  const range = document.createRange()
  range.setStart(startNode, startOffset)
  range.setEnd(endNode, endOffset)
  const selection = document.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
}

afterEach(() => {
  document.getSelection()?.removeAllRanges()
  document.body.innerHTML = ''
})

describe('reapplyEditorSelection', () => {
  it('re-applies a collapsed caret inside the editor without moving it', () => {
    const { host, first } = appendEditorHost()
    selectRange(first, 2, first, 2)

    expect(reapplyEditorSelection(host, { caretOnly: true })).toBe(true)

    const selection = document.getSelection()!
    expect(selection.rangeCount).toBe(1)
    expect(selection.isCollapsed).toBe(true)
    expect(selection.anchorOffset).toBe(2)
    expect(host.contains(selection.anchorNode)).toBe(true)
  })

  it('leaves an expanded selection alone in caret-only mode', () => {
    const { host, first } = appendEditorHost()
    selectRange(first, 0, first, 4)

    expect(reapplyEditorSelection(host, { caretOnly: true })).toBe(false)
    expect(document.getSelection()!.toString()).toBe('alph')
  })

  it('also dismisses the handle for a zero-width cross-block range', () => {
    const { host, first, second } = appendEditorHost()
    // Chromium can produce exactly this from a tap near a line edge: the
    // range spans blocks but selects no character.
    selectRange(first, first.length, second, 0)
    expect(document.getSelection()!.isCollapsed).toBe(false)
    expect(document.getSelection()!.toString()).toBe('')

    expect(reapplyEditorSelection(host, { caretOnly: true })).toBe(true)
  })

  it('ignores a selection outside the editor', () => {
    const { host } = appendEditorHost()
    const outside = document.createElement('p')
    outside.textContent = 'outside text'
    document.body.appendChild(outside)
    selectRange(outside.firstChild!, 0, outside.firstChild!, 3)

    expect(reapplyEditorSelection(host, { caretOnly: true })).toBe(false)
  })

  it('returns false when there is no selection or no host', () => {
    const { host } = appendEditorHost()
    document.getSelection()!.removeAllRanges()

    expect(reapplyEditorSelection(host)).toBe(false)
    expect(reapplyEditorSelection(null)).toBe(false)
  })
})
