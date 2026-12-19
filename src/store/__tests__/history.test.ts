import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { createApp, nextTick } from 'vue'
import { HISTORY_COALESCE_MS, HISTORY_LIMIT, useConfigStore } from '../config'
import { clonePrompts, createDefaultConfig, createElement } from '@/domain/model'

function freshStore() {
  setActivePinia(createPinia())
  return useConfigStore()
}

function installPinia(pinia: ReturnType<typeof createPinia>) {
  createApp({ render: () => null }).use(pinia)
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

  it('coalesces style.fg and style.bg separately', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const target = store.prompts.prompt1[1]
    expect(target.style).toBeUndefined()

    store.setElementStyle(target.id, { fg: 'red' })
    vi.advanceTimersByTime(100)
    store.setElementStyle(target.id, { fg: 'blue' })
    vi.advanceTimersByTime(100)
    store.setElementStyle(target.id, { fg: 'blue', bg: 'black' })
    vi.advanceTimersByTime(100)
    store.setElementStyle(target.id, { fg: 'green', bg: 'black' })

    store.undo()
    expect(store.prompts.prompt1[1].style).toEqual({ fg: 'blue', bg: 'black' })
    store.undo()
    expect(store.prompts.prompt1[1].style).toEqual({ fg: 'blue' })
    store.undo()
    expect(store.prompts.prompt1[1].style).toBeUndefined()
    expect(store.canUndo).toBe(false)
  })

  it('records one history step for a completed drag transaction', () => {
    const store = useConfigStore()
    const initialIds = store.prompts.prompt1.map((element) => element.id)
    const reordered = [...store.prompts.prompt1].reverse()
    const intermediate = [...store.prompts.prompt1]
    intermediate.splice(1, 0, intermediate.splice(0, 1)[0])

    store.beginHistoryTransaction()
    store.setElements('prompt1', intermediate)
    store.setElements('prompt1', reordered)
    store.commitHistoryTransaction()

    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(
      reordered.map((element) => element.id),
    )
    store.undo()
    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(initialIds)
    expect(store.canUndo).toBe(false)

    store.redo()
    expect(store.prompts.prompt1.map((element) => element.id)).toEqual(
      reordered.map((element) => element.id),
    )
  })

  it('does not record a step for a drag transaction without changes', () => {
    const store = useConfigStore()
    store.addElement(createElement('text', 'saved'))
    store.undo()
    expect(store.canRedo).toBe(true)

    store.beginHistoryTransaction()
    store.commitHistoryTransaction()
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)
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

  it('keeps earlier history after importPrompts', () => {
    const store = useConfigStore()
    const initialLength = store.prompts.prompt1.length
    store.addElement(createElement('text', 'before import'))
    store.importPrompts({ prompt1: [createElement('text', 'imported')] })

    store.undo()
    expect(store.prompts.prompt1).toHaveLength(initialLength + 1)
    expect(store.prompts.prompt1.at(-1)?.value).toBe('before import')

    store.undo()
    expect(store.prompts.prompt1).toHaveLength(initialLength)
    expect(store.canUndo).toBe(false)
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

  it('resets history when applying a startup config', () => {
    const store = useConfigStore()
    store.addElement(createElement('text', 'temp'))
    expect(store.canUndo).toBe(true)

    const config = createDefaultConfig('light')
    config.prompts.prompt1 = [createElement('text', 'shared')]
    store.applyConfig(config, { history: 'reset' })

    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['shared'])
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(false)

    store.undo()
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['shared'])

    store.addElement(createElement('text', 'after'))
    store.undo()
    expect(store.prompts.prompt1.map((element) => element.value)).toEqual(['shared'])
    expect(store.canUndo).toBe(false)
  })

  it('does not record steps for unchanged import, applyConfig or setElements', () => {
    const store = useConfigStore()
    const prompt1 = store.prompts.prompt1.map((element) => ({ ...element }))

    store.importPrompts({ prompt1 })
    expect(store.canUndo).toBe(false)

    store.setElements('prompt1', [...store.prompts.prompt1])
    expect(store.canUndo).toBe(false)

    store.applyConfig({
      prompts: clonePrompts(store.prompts),
      context: { ...store.context },
      theme: store.theme,
    })
    expect(store.canUndo).toBe(false)
  })

  it('does not create extra steps on undo and redo', () => {
    const store = useConfigStore()
    store.addElement(createElement('text', 'one'))
    store.undo()
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)

    store.redo()
    expect(store.canUndo).toBe(true)
    expect(store.canRedo).toBe(false)

    store.undo()
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)
  })

  it('does not create history steps when persisted state is rehydrated', async () => {
    const data = new Map<string, string>()
    const storage: Storage = {
      get length() {
        return data.size
      },
      clear: () => data.clear(),
      getItem: (key) => data.get(key) ?? null,
      key: (index) => Array.from(data.keys())[index] ?? null,
      removeItem: (key) => {
        data.delete(key)
      },
      setItem: (key, value) => {
        data.set(key, value)
      },
    }

    const pinia1 = createPinia()
    pinia1.use(createPersistedState({ storage }))
    installPinia(pinia1)
    setActivePinia(pinia1)
    const first = useConfigStore()
    first.addElement(createElement('text', 'persisted'))
    await nextTick()

    const stored = JSON.parse(data.get('psql-prompt-generator') ?? '{}') as Record<string, unknown>
    expect((stored.prompts as { prompt1: Array<{ value: string }> }).prompt1.at(-1)?.value).toBe(
      'persisted',
    )
    expect(stored).not.toHaveProperty('historyPast')
    expect(stored).not.toHaveProperty('historyFuture')

    const pinia2 = createPinia()
    pinia2.use(createPersistedState({ storage }))
    installPinia(pinia2)
    setActivePinia(pinia2)
    const second = useConfigStore()
    expect(second.prompts.prompt1.at(-1)?.value).toBe('persisted')
    expect(second.canUndo).toBe(false)
    expect(second.canRedo).toBe(false)

    second.undo()
    expect(second.prompts.prompt1.at(-1)?.value).toBe('persisted')
  })

  it('resets coalescing on blur', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const target = store.prompts.prompt1[0]

    store.updateElement(target.id, { value: 'a' })
    store.breakHistoryCoalescing()
    store.updateElement(target.id, { value: 'ab' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('a')
    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
  })

  it('resets coalescing when selecting another element', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    const store = freshStore()
    const [first, second] = store.prompts.prompt1

    store.selectElement(first.id)
    store.updateElement(first.id, { value: 'a' })
    store.selectElement(second.id)
    store.selectElement(first.id)
    store.updateElement(first.id, { value: 'ab' })

    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('a')
    store.undo()
    expect(store.prompts.prompt1[0].value).toBe('')
  })

  it('drops a missing selectedId after undo and keeps a valid one', () => {
    const store = useConfigStore()
    store.addElement(createElement('text', 'new'))
    expect(store.selectedId).toBe(store.prompts.prompt1.at(-1)?.id)

    store.undo()
    expect(store.selectedId).toBeNull()

    const target = store.prompts.prompt1[0]
    store.selectElement(target.id)
    store.updateElement(target.id, { value: 'edited' })
    store.undo()
    expect(store.selectedId).toBe(target.id)
  })

  it('preserves ids, styleGroup and raw across undo and redo', () => {
    const store = useConfigStore()
    const grouped = createElement('escape', '', {
      escape: 'user',
      style: { fg: 'red' },
      styleGroup: 'group-1',
      raw: true,
    })

    store.setElements('prompt1', [grouped])
    store.setElements('prompt1', [])
    store.undo()
    expect(store.prompts.prompt1).toHaveLength(1)
    expect(store.prompts.prompt1[0]).toMatchObject({
      id: grouped.id,
      styleGroup: 'group-1',
      raw: true,
      style: { fg: 'red' },
    })

    store.redo()
    store.undo()
    expect(store.prompts.prompt1[0].id).toBe(grouped.id)
  })
})
