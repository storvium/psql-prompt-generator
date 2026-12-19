import { describe, expect, it, vi } from 'vitest'
import {
  handleHistoryShortcut,
  historyShortcutFor,
  isEditableTarget,
  type HistoryShortcutActions,
  type HistoryShortcutEvent,
} from '../historyShortcuts'

function makeEvent(overrides: Partial<HistoryShortcutEvent> = {}): HistoryShortcutEvent {
  return {
    key: 'z',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    ...overrides,
  }
}

function makeActions(overrides: Partial<HistoryShortcutActions> = {}): HistoryShortcutActions {
  return {
    canUndo: true,
    canRedo: true,
    undo: vi.fn(),
    redo: vi.fn(),
    ...overrides,
  }
}

describe('history keyboard shortcuts', () => {
  it('maps Ctrl/Cmd+Z to undo and Shift variants and Ctrl+Y to redo', () => {
    expect(historyShortcutFor(makeEvent({ ctrlKey: true }))).toBe('undo')
    expect(historyShortcutFor(makeEvent({ metaKey: true }))).toBe('undo')
    expect(historyShortcutFor(makeEvent({ ctrlKey: true, shiftKey: true }))).toBe('redo')
    expect(historyShortcutFor(makeEvent({ metaKey: true, shiftKey: true }))).toBe('redo')
    expect(historyShortcutFor(makeEvent({ key: 'y', ctrlKey: true }))).toBe('redo')
    expect(historyShortcutFor(makeEvent({ key: 'Y', ctrlKey: true }))).toBe('redo')
  })

  it('ignores unrelated keys, modifiers and composition events', () => {
    expect(historyShortcutFor(makeEvent())).toBeNull()
    expect(historyShortcutFor(makeEvent({ key: 'x', ctrlKey: true }))).toBeNull()
    expect(historyShortcutFor(makeEvent({ ctrlKey: true, altKey: true }))).toBeNull()
    expect(historyShortcutFor(makeEvent({ key: 'y', metaKey: true }))).toBeNull()
    expect(historyShortcutFor(makeEvent({ key: 'y', ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(historyShortcutFor(makeEvent({ ctrlKey: true, defaultPrevented: true }))).toBeNull()
    expect(historyShortcutFor(makeEvent({ ctrlKey: true, isComposing: true }))).toBeNull()
  })

  it('does not intercept editable fields or open modals', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false)

    for (const target of [
      { tagName: 'INPUT' },
      { tagName: 'TEXTAREA' },
      { tagName: 'SELECT' },
      { tagName: 'DIV', isContentEditable: true },
    ]) {
      expect(historyShortcutFor(makeEvent({ ctrlKey: true, target }))).toBeNull()
    }
    expect(historyShortcutFor(makeEvent({ ctrlKey: true }), { modalOpen: true })).toBeNull()
  })

  it('prevents default and runs an action only when it can be performed', () => {
    const undoEvent = makeEvent({ ctrlKey: true })
    const undoActions = makeActions()
    handleHistoryShortcut(undoEvent, undoActions)
    expect(undoEvent.preventDefault).toHaveBeenCalledTimes(1)
    expect(undoActions.undo).toHaveBeenCalledTimes(1)

    const redoEvent = makeEvent({ ctrlKey: true, shiftKey: true })
    const redoActions = makeActions()
    handleHistoryShortcut(redoEvent, redoActions)
    expect(redoEvent.preventDefault).toHaveBeenCalledTimes(1)
    expect(redoActions.redo).toHaveBeenCalledTimes(1)
  })

  it('does not prevent default when there is nothing to undo or redo', () => {
    const undoEvent = makeEvent({ ctrlKey: true })
    const undoActions = makeActions({ canUndo: false })
    handleHistoryShortcut(undoEvent, undoActions)
    expect(undoEvent.preventDefault).not.toHaveBeenCalled()
    expect(undoActions.undo).not.toHaveBeenCalled()

    const redoEvent = makeEvent({ ctrlKey: true, shiftKey: true })
    const redoActions = makeActions({ canRedo: false })
    handleHistoryShortcut(redoEvent, redoActions)
    expect(redoEvent.preventDefault).not.toHaveBeenCalled()
    expect(redoActions.redo).not.toHaveBeenCalled()
  })

  it('does not prevent default in inputs, selects or modals', () => {
    for (const target of [
      { tagName: 'INPUT' },
      { tagName: 'TEXTAREA' },
      { tagName: 'SELECT' },
      { tagName: 'DIV', isContentEditable: true },
    ]) {
      const event = makeEvent({ ctrlKey: true, target })
      const actions = makeActions()
      handleHistoryShortcut(event, actions)
      expect(event.preventDefault).not.toHaveBeenCalled()
      expect(actions.undo).not.toHaveBeenCalled()
    }

    const modalEvent = makeEvent({ ctrlKey: true })
    const modalActions = makeActions()
    handleHistoryShortcut(modalEvent, modalActions, { modalOpen: true })
    expect(modalEvent.preventDefault).not.toHaveBeenCalled()
    expect(modalActions.undo).not.toHaveBeenCalled()
  })
})
