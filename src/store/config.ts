import { defineStore } from 'pinia'
import { collectWarnings, elementWarnings, type ConfigWarning } from '@/domain/validate'
import { exportLines } from '@/domain/export'
import {
  PROMPT_KEYS,
  cloneElement,
  clonePrompts,
  createDefaultConfig,
  isPromptKey,
  type Config,
  type PromptElement,
  type PromptKey,
  type PromptSet,
  type SessionContext,
  type Theme,
} from '@/domain/model'
import type { Style } from '@/domain/colors'

export const HISTORY_LIMIT = 50
export const HISTORY_COALESCE_MS = 600

function detectSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function asConfig(state: { prompts: PromptSet; context: SessionContext; theme: Theme }): Config {
  return { prompts: state.prompts, context: state.context, theme: state.theme }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => deepEqual(value, b[index]))
  }
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  )
}

function elementPatchFields(element: PromptElement, patch: Partial<PromptElement>): string[] {
  const fields: string[] = []
  for (const key of Object.keys(patch) as (keyof PromptElement)[]) {
    if (key === 'style') {
      const previousStyle = element.style
      const nextStyle = patch.style
      const styleKeys = new Set([
        ...Object.keys(previousStyle ?? {}),
        ...Object.keys(nextStyle ?? {}),
      ])
      for (const styleKey of styleKeys) {
        const typedKey = styleKey as keyof Style
        if (!deepEqual(previousStyle?.[typedKey], nextStyle?.[typedKey])) {
          fields.push(`style:${styleKey}`)
        }
      }
    } else if (!deepEqual(element[key], patch[key])) {
      fields.push(key)
    }
  }
  return fields.sort()
}

export const useConfigStore = defineStore('config', {
  state: () => ({
    ...createDefaultConfig(detectSystemTheme()),
    currentPrompt: 'prompt1' as PromptKey,
    selectedId: null as string | null,
    historyPast: [] as PromptSet[],
    historyFuture: [] as PromptSet[],
    historyCoalesceKey: null as string | null,
    historyCoalesceAt: 0,
    historyTransactionBase: null as PromptSet | null,
  }),

  getters: {
    config(state): Config {
      return asConfig(state)
    },
    canUndo(state): boolean {
      return state.historyPast.length > 0
    },
    canRedo(state): boolean {
      return state.historyFuture.length > 0
    },
    currentElements(state): PromptElement[] {
      return state.prompts[state.currentPrompt]
    },
    selectedElement(state): PromptElement | null {
      if (!state.selectedId) return null
      for (const key of PROMPT_KEYS) {
        const element = state.prompts[key].find((item) => item.id === state.selectedId)
        if (element) return element
      }
      return null
    },
    warnings(state): ConfigWarning[] {
      return collectWarnings(asConfig(state))
    },
    warningsForElement(state) {
      return (prompt: PromptKey, elementId: string): ConfigWarning[] => {
        const config = asConfig(state)
        const element = state.prompts[prompt].find((item) => item.id === elementId)
        return element ? elementWarnings(config, prompt, element) : []
      }
    },
    exportedLines(state): Record<PromptKey, string> {
      return exportLines(state.prompts)
    },
  },

  actions: {
    _recordHistory(coalesceKey: string | null = null) {
      const now = Date.now()
      if (
        coalesceKey &&
        this.historyCoalesceKey === coalesceKey &&
        now - this.historyCoalesceAt <= HISTORY_COALESCE_MS
      ) {
        this.historyCoalesceAt = now
        this.historyFuture = []
        return
      }
      this.historyPast.push(clonePrompts(this.prompts))
      if (this.historyPast.length > HISTORY_LIMIT) {
        this.historyPast.splice(0, this.historyPast.length - HISTORY_LIMIT)
      }
      this.historyFuture = []
      this.historyCoalesceKey = coalesceKey
      this.historyCoalesceAt = coalesceKey ? now : 0
    },
    _resetHistoryCoalescing() {
      this.historyCoalesceKey = null
      this.historyCoalesceAt = 0
    },
    breakHistoryCoalescing() {
      this._resetHistoryCoalescing()
    },
    beginHistoryTransaction() {
      this.historyTransactionBase = clonePrompts(this.prompts)
    },
    commitHistoryTransaction() {
      const base = this.historyTransactionBase
      this.historyTransactionBase = null
      if (!base || deepEqual(base, this.prompts)) return
      this.historyPast.push(base)
      if (this.historyPast.length > HISTORY_LIMIT) {
        this.historyPast.splice(0, this.historyPast.length - HISTORY_LIMIT)
      }
      this.historyFuture = []
      this._resetHistoryCoalescing()
    },
    _dropInvalidSelection() {
      if (!this.selectedId) return
      const exists = PROMPT_KEYS.some((key) =>
        this.prompts[key].some((element) => element.id === this.selectedId),
      )
      if (!exists) this.selectedId = null
    },
    undo() {
      const previous = this.historyPast.pop()
      if (!previous) return
      this.historyTransactionBase = null
      this.historyFuture.push(clonePrompts(this.prompts))
      this.prompts = clonePrompts(previous)
      this._resetHistoryCoalescing()
      this._dropInvalidSelection()
    },
    redo() {
      const next = this.historyFuture.pop()
      if (!next) return
      this.historyTransactionBase = null
      this.historyPast.push(clonePrompts(this.prompts))
      if (this.historyPast.length > HISTORY_LIMIT) {
        this.historyPast.splice(0, this.historyPast.length - HISTORY_LIMIT)
      }
      this.prompts = clonePrompts(next)
      this._resetHistoryCoalescing()
      this._dropInvalidSelection()
    },
    setPrompt(key: PromptKey) {
      if (!isPromptKey(key)) return
      this.currentPrompt = key
      this.selectedId = null
      this._resetHistoryCoalescing()
    },
    selectElement(id: string | null) {
      if (this.selectedId !== id) this._resetHistoryCoalescing()
      this.selectedId = id
    },
    setElements(key: PromptKey, elements: PromptElement[]) {
      if (!isPromptKey(key)) return
      if (deepEqual(this.prompts[key], elements)) return
      if (!this.historyTransactionBase) this._recordHistory()
      this.prompts[key] = elements
    },
    addElement(template: PromptElement) {
      this._recordHistory()
      const element = cloneElement(template)
      this.prompts[this.currentPrompt].push(element)
      this.selectedId = element.id
    },
    duplicateElement(id: string) {
      const elements = this.prompts[this.currentPrompt]
      const index = elements.findIndex((item) => item.id === id)
      if (index === -1) return
      this._recordHistory()
      const copy = cloneElement(elements[index])
      elements.splice(index + 1, 0, copy)
      this.selectedId = copy.id
    },
    updateElement(id: string, patch: Partial<PromptElement>, options: { coalesce?: boolean } = {}) {
      const element = this.prompts[this.currentPrompt].find((item) => item.id === id)
      if (!element) return
      const changedFields = elementPatchFields(element, patch)
      if (changedFields.length === 0) return
      const fieldKey = changedFields.join(',')
      const coalesce = options.coalesce !== false
      this._recordHistory(coalesce ? `${this.currentPrompt}:${id}:${fieldKey}` : null)
      Object.assign(element, patch)
      if (patch.style) element.style = { ...patch.style }
      if ('style' in patch) delete element.styleGroup
    },
    setElementStyle(id: string, style?: Style) {
      this.updateElement(id, { style })
    },
    removeElement(id: string) {
      const elements = this.prompts[this.currentPrompt]
      if (!elements.some((element) => element.id === id)) return
      this._recordHistory()
      this.prompts[this.currentPrompt] = elements.filter((element) => element.id !== id)
      if (this.selectedId === id) this.selectedId = null
    },
    moveElement(id: string, delta: number) {
      const elements = this.prompts[this.currentPrompt]
      const index = elements.findIndex((element) => element.id === id)
      if (index === -1) return
      const target = index + delta
      if (target < 0 || target >= elements.length) return
      this._recordHistory()
      const [element] = elements.splice(index, 1)
      elements.splice(target, 0, element)
    },
    updateContext(patch: Partial<SessionContext>) {
      Object.assign(this.context, patch)
    },
    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark'
    },
    applyConfig(config: Config, options: { history?: 'step' | 'reset' } = {}) {
      const nextPrompts = clonePrompts(config.prompts)
      if (options.history === 'reset') {
        this.prompts = nextPrompts
        this.historyPast = []
        this.historyFuture = []
        this.historyTransactionBase = null
        this._resetHistoryCoalescing()
      } else if (!deepEqual(nextPrompts, this.prompts)) {
        this._recordHistory()
        this.prompts = nextPrompts
      }
      this.context = { ...this.context, ...config.context }
      this.theme = config.theme
      this.selectedId = null
    },
    importPrompts(prompts: Partial<PromptSet>) {
      const nextPrompts = clonePrompts(this.prompts)
      for (const key of PROMPT_KEYS) {
        if (prompts[key]) {
          nextPrompts[key] = prompts[key].map((element) => cloneElement(element, false))
        }
      }
      if (!deepEqual(nextPrompts, this.prompts)) {
        this._recordHistory()
        this.prompts = nextPrompts
      }
      this.selectedId = null
    },
    clearCurrentPrompt() {
      if (this.prompts[this.currentPrompt].length === 0) {
        this.selectedId = null
        return
      }
      this._recordHistory()
      this.prompts[this.currentPrompt] = []
      this.selectedId = null
    },
  },

  persist: {
    key: 'psql-prompt-generator',
    pick: ['prompts', 'context', 'theme'],
  },
})
