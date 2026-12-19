import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { HISTORY_COALESCE_MS, HISTORY_LIMIT, useConfigStore } from '../config'
import { createDefaultConfig, createElement } from '@/domain/model'

function freshStore() {
  setActivePinia(createPinia())
  return useConfigStore()
}

describe('prompt edit history', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('undoes and redoes adding an element', () => {
    const store = useConfigStore()
    const initialLength = store.prompts.prompt1.length

    store.addElement(createElement('text', 'hello'))
    expect(store.prompts.prompt1).toHaveLength(initialLength + 1)
    expect(store.prompts.prompt1.at(-1)?.value).toBe('hello')
    expect(store.canUndo).toBe(true)
    expect(store.canRedo).toBe(false)

    store.undo()
    expect(store.prompts.prompt1).toHaveLength(initialLength)
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)

    store.redo()
    expect(store.prompts.prompt1).toHaveLength(initialLength + 1)
    expect(store.prompts.prompt1.at(-1)?.value).toBe('hello')
    expect(store.canUndo).toBe(true)
    expect(store.canRedo).toBe(false)
  })

  it('undoes and redoes duplicating an element', () => {
    const store = useConfigStore()
    const source = store.prompts.prompt1[0]
    const initialLength = store.prompts.prompt1.length

    store.duplicateElement(source.id)
    expect(store.prompts.prompt1).toHaveLength(initialLength + 1)
    expect(store.prompts.prompt1[1].value).toBe(source.value)
    expect(store.prompts.prompt1[1].id).not.toBe(source.id)

    store.undo()
    expect(store.prompts.prompt1).toHaveLength(initialLength)
    expect(store.prompts.prompt1[0].id).toBe(source.id)

    store.redo()
    expect(store.prompts.prompt1).toHaveLength(initialLength + 1)
    expect(store.prompts.prompt1[1].value).toBe(source.value)
  })

  it('undoes and redoes removing an element', () => {
    const store = useConfigStore()
    const target = store.prompts.prompt1[1]
    const initialIds = store.prompts.prompt1.map((element) => element.id)

    store.removeElement(target.id)
    expect(store.prompts.prompt1.map((element) => element.id)).not.toContain(target.id)
    expect(store.selectedId).toBeNull()

    store.undo()
    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(initialIds)

    store.redo()
    expect(store.prompts.prompt1.map((element) => element.id)).not.toContain(target.id)
  })

  it('undoes and redoes text and style changes', () => {
    const store = useConfigStore()
    const target = store.prompts.prompt1[0]
    const originalValue = target.value
    const originalStyle = { ...target.style }

    store.updateElement(target.id, { value: 'edited' })
    expect(store.prompts.prompt1[0].value).toBe('edited')

    store.setElementStyle(target.id, { fg: 'red', bold: true })
    expect(store.prompts.prompt1[0].style).toEqual({ fg: 'red', bold: true })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('edited')
    expect(store.prompts.prompt1[0].style).toEqual(originalStyle)

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe(originalValue)
    expect(store.prompts.prompt1[0].style).toEqual(originalStyle)

    store.redo()
    expect(store.prompts.prompt1[0].value).toBe('edited')
    expect(store.prompts.prompt1[0].style).toEqual(originalStyle)

    store.redo()
    expect(store.prompts.prompt1[0].style).toEqual({ fg: 'red', bold: true })
  })

  it('undoes and redoes drag reorder through setElements and moveElement', () => {
    const store = useConfigStore()
    const originalIds = store.prompts.prompt1.map((element) => element.id)
    const reversed = [...store.prompts.prompt1].reverse()

    store.setElements('prompt1', reversed)
    const reversedIds = store.prompts.prompt1.map((element) => element.id)
    expect(reversedIds).toEqual([...originalIds].reverse())

    store.undo()
    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(originalIds)
    store.redo()
    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(reversedIds)

    const movedId = store.prompts.prompt1[0].id
    store.moveElement(movedId, 1)
    expect(store.prompts.prompt1[1].id).toBe(movedId)
    store.undo()
    expect(store.prompts.prompt1[0].id).toBe(movedId)
    store.redo()
    expect(store.prompts.prompt1[1].id).toBe(movedId)
  })

  it('undoes and redoes clearing a prompt as one step', () => {
    const store = useConfigStore()
    store.setPrompt('prompt1')
    const original = store.prompts.prompt1.map((element) => ({ ...element }))

    store.clearCurrentPrompt()
    expect(store.prompts.prompt1).toEqual([])

    store.undo()
    expect(store.prompts.prompt1).toEqual(original)

    store.redo()
    expect(store.prompts.prompt1).toEqual([])
  })

  it('coalesces rapid edits of the same field on the same element', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const target = store.prompts.prompt1[0]

    store.updateElement(target.id, { value: 'a' })
    vi.advanceTimersByTime(200)
    store.updateElement(target.id, { value: 'ab' })
    vi.advanceTimersByTime(200)
    store.updateElement(target.id, { value: 'abc' })
    expect(store.prompts.prompt1[0].value).toBe('abc')

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
    expect(store.canUndo).toBe(false)

    store.redo()
    expect(store.prompts.prompt1[0].value).toBe('abc')
  })

  it('starts a new step after the coalesce window or for another field', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const target = store.prompts.prompt1[0]
    const originalStyle = { ...target.style }

    store.updateElement(target.id, { value: 'a' })
    vi.advanceTimersByTime(100)
    store.setElementStyle(target.id, { fg: 'red' })
    vi.advanceTimersByTime(HISTORY_COALESCE_MS + 1)
    store.updateElement(target.id, { value: 'ab' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('a')
    expect(store.prompts.prompt1[0].style).toEqual({ fg: 'red' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('a')
    expect(store.prompts.prompt1[0].style).toEqual(originalStyle)

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
    expect(store.canUndo).toBe(false)
  })

  it('keeps drag reorder and deletion as separate steps inside the coalesce window', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const firstId = store.prompts.prompt1[0].id
    const secondId = store.prompts.prompt1[1].id
    const initialLength = store.prompts.prompt1.length

    store.moveElement(firstId, 1)
    store.removeElement(secondId)
    expect(store.prompts.prompt1).toHaveLength(initialLength - 1)

    store.undo()
    expect(store.prompts.prompt1).toHaveLength(initialLength)
    expect(store.prompts.prompt1.map((element) => element.id).indexOf(firstId)).toBe(1)

    store.undo()
    expect(store.prompts.prompt1[0].id).toBe(firstId)
  })

  it('limits history to fifty steps', () => {
    const store = useConfigStore()
    const initialLength = store.prompts.prompt1.length

    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      store.addElement(createElement('text', `item ${index}`))
    }

    let undos = 0
    while (store.canUndo) {
      store.undo()
      undos += 1
    }

    expect(undos).toBe(HISTORY_LIMIT)
    expect(store.prompts.prompt1).toHaveLength(initialLength + 5)
    expect(store.prompts.prompt1.slice(initialLength).map((element) => element.value)).toEqual([
      'item 0',
      'item 1',
      'item 2',
      'item 3',
      'item 4',
    ])
  })

  it('clears redo history after a new edit', () => {
    const store = useConfigStore()
    store.addElement(createElement('text', 'one'))
    store.undo()
    expect(store.canRedo).toBe(true)

    store.addElement(createElement('text', 'two'))
    expect(store.canRedo).toBe(false)
    expect(store.prompts.prompt1.at(-1)?.value).toBe('two')

    store.redo()
    expect(store.prompts.prompt1.at(-1)?.value).toBe('two')
  })

  it('does not record prompt switching or selection as history steps', () => {
    const store = useConfigStore()
    const elementId = store.prompts.prompt2[0].id

    store.setPrompt('prompt2')
    store.selectElement(elementId)
    store.setPrompt('prompt3')
    store.setPrompt('prompt1')

    expect(store.canUndo).toBe(false)
    expect(store.currentPrompt).toBe('prompt1')
  })

  it('keeps history across prompt switching without changing the active prompt on undo', () => {
    const store = useConfigStore()
    const prompt1Length = store.prompts.prompt1.length
    const prompt2Length = store.prompts.prompt2.length

    store.addElement(createElement('text', 'p1 edit'))
    store.setPrompt('prompt2')
    store.addElement(createElement('text', 'p2 edit'))

    store.undo()
    expect(store.currentPrompt).toBe('prompt2')
    expect(store.prompts.prompt2).toHaveLength(prompt2Length)
    expect(store.prompts.prompt1).toHaveLength(prompt1Length + 1)

    store.undo()
    expect(store.currentPrompt).toBe('prompt2')
    expect(store.prompts.prompt1).toHaveLength(prompt1Length)
    expect(store.canUndo).toBe(false)
  })

  it('breaks text coalescing when switching prompts', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const target = store.prompts.prompt1[0]

    store.updateElement(target.id, { value: 'a' })
    vi.advanceTimersByTime(100)
    store.setPrompt('prompt2')
    store.setPrompt('prompt1')
    store.updateElement(target.id, { value: 'ab' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('a')
    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
  })

  it('does not include session context or theme in history', () => {
    const store = useConfigStore()
    store.updateContext({ user: 'alice' })
    store.toggleTheme()
    expect(store.canUndo).toBe(false)

    const target = store.prompts.prompt1[0]
    store.updateElement(target.id, { value: 'changed' })
    store.updateContext({ user: 'bob' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
    expect(store.context.user).toBe('bob')
  })

  it('undoes and redoes importPrompts as one step', () => {
    const store = useConfigStore()
    const originalPrompt1 = store.prompts.prompt1.map((element) => ({ ...element }))
    const originalPrompt2 = store.prompts.prompt2.map((element) => ({ ...element }))
    const originalPrompt3 = store.prompts.prompt3.map((element) => ({ ...element }))

    store.importPrompts({
      prompt1: [createElement('text', 'imported 1')],
      prompt3: [createElement('text', 'imported 3')],
    })
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['imported 1'])
    expect(store.prompts.prompt3.map((element) => element.value)).toEqual(['imported 3'])
    expect(store.prompts.prompt2).toEqual(originalPrompt2)

    store.undo()
    expect(store.prompts.prompt1).toEqual(originalPrompt1)
    expect(store.prompts.prompt2).toEqual(originalPrompt2)
    expect(store.prompts.prompt3).toEqual(originalPrompt3)

    store.redo()
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['imported 1'])
    expect(store.prompts.prompt3.map((element) => element.value)).toEqual(['imported 3'])
  })

  it('undoes and redoes applyConfig as one step without restoring context', () => {
    const store = useConfigStore()
    const originalPrompts = {
      prompt1: store.prompts.prompt1.map((element) => ({ ...element })),
      prompt2: store.prompts.prompt2.map((element) => ({ ...element })),
      prompt3: store.prompts.prompt3.map((element) => ({ ...element })),
    }
    const config = createDefaultConfig('light')
    config.prompts = {
      prompt1: [createElement('text', 'shared 1')],
      prompt2: [createElement('text', 'shared 2')],
      prompt3: [createElement('text', 'shared 3')],
    }
    config.context.user = 'shared-user'

    store.applyConfig(config)
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['shared 1'])
    expect(store.context.user).toBe('shared-user')
    expect(store.theme).toBe('light')
    expect(store.canUndo).toBe(true)

    store.undo()
    expect(store.prompts).toEqual(originalPrompts)
    expect(store.context.user).toBe('shared-user')
    expect(store.theme).toBe('light')
    expect(store.canUndo).toBe(false)

    store.redo()
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['shared 1'])
    expect(store.prompts.prompt2.map((element) => element.value)).toEqual(['shared 2'])
    expect(store.prompts.prompt3.map((element) => element.value)).toEqual(['shared 3'])
  })
})
