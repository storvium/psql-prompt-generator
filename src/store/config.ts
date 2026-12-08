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

function detectSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function asConfig(state: { prompts: PromptSet; context: SessionContext; theme: Theme }): Config {
  return { prompts: state.prompts, context: state.context, theme: state.theme }
}

export const useConfigStore = defineStore('config', {
  state: () => ({
    ...createDefaultConfig(detectSystemTheme()),
    currentPrompt: 'prompt1' as PromptKey,
    selectedId: null as string | null,
  }),

  getters: {
    config(state): Config {
      return asConfig(state)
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
    setPrompt(key: PromptKey) {
      if (!isPromptKey(key)) return
      this.currentPrompt = key
      this.selectedId = null
    },
    selectElement(id: string | null) {
      this.selectedId = id
    },
    setElements(key: PromptKey, elements: PromptElement[]) {
      this.prompts[key] = elements
    },
    addElement(template: PromptElement) {
      const element = cloneElement(template)
      this.prompts[this.currentPrompt].push(element)
      this.selectedId = element.id
    },
    updateElement(id: string, patch: Partial<PromptElement>) {
      const element = this.prompts[this.currentPrompt].find((item) => item.id === id)
      if (!element) return
      Object.assign(element, patch)
      if ('style' in patch) delete element.styleGroup
    },
    setElementStyle(id: string, style?: Style) {
      this.updateElement(id, { style })
    },
    removeElement(id: string) {
      this.prompts[this.currentPrompt] = this.prompts[this.currentPrompt].filter(
        (element) => element.id !== id,
      )
      if (this.selectedId === id) this.selectedId = null
    },
    moveElement(id: string, delta: number) {
      const elements = this.prompts[this.currentPrompt]
      const index = elements.findIndex((element) => element.id === id)
      if (index === -1) return
      const target = index + delta
      if (target < 0 || target >= elements.length) return
      const [element] = elements.splice(index, 1)
      elements.splice(target, 0, element)
    },
    updateContext(patch: Partial<SessionContext>) {
      Object.assign(this.context, patch)
    },
    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark'
    },
    applyConfig(config: Config) {
      this.prompts = clonePrompts(config.prompts)
      this.context = { ...this.context, ...config.context }
      this.theme = config.theme
      this.selectedId = null
    },
    importPrompts(prompts: Partial<PromptSet>) {
      for (const key of PROMPT_KEYS) {
        if (prompts[key]) this.prompts[key] = prompts[key] as PromptElement[]
      }
      this.selectedId = null
    },
    clearCurrentPrompt() {
      this.prompts[this.currentPrompt] = []
      this.selectedId = null
    },
  },

  persist: {
    key: 'psql-prompt-generator',
    pick: ['prompts', 'context', 'theme'],
  },
})
