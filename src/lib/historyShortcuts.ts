export type HistoryShortcut = 'undo' | 'redo'

export interface HistoryShortcutEvent {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  defaultPrevented?: boolean
  isComposing?: boolean
  target?: unknown
  preventDefault: () => void
}

export interface HistoryShortcutActions {
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
}

export function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as { tagName?: unknown; isContentEditable?: unknown }
  const tagName = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : ''
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') return true
  return element.isContentEditable === true
}

export function historyShortcutFor(
  event: Omit<HistoryShortcutEvent, 'preventDefault'>,
  options: { modalOpen?: boolean } = {},
): HistoryShortcut | null {
  if (options.modalOpen) return null
  if (event.defaultPrevented || event.isComposing) return null
  if (isEditableTarget(event.target)) return null
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) return 'redo'
  return null
}

export function handleHistoryShortcut(
  event: HistoryShortcutEvent,
  actions: HistoryShortcutActions,
  options: { modalOpen?: boolean } = {},
): void {
  const shortcut = historyShortcutFor(event, options)
  if (shortcut === 'undo') {
    if (!actions.canUndo) return
    event.preventDefault()
    actions.undo()
    return
  }
  if (shortcut === 'redo') {
    if (!actions.canRedo) return
    event.preventDefault()
    actions.redo()
  }
}
