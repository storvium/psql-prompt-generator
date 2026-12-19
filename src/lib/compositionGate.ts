export interface CompositionGate {
  readonly isComposing: boolean
  input(value: string): void
  start(): void
  end(value: string): void
}

export function createCompositionGate(commit: (value: string) => void): CompositionGate {
  let composing = false
  return {
    get isComposing() {
      return composing
    },
    input(value: string) {
      if (composing) return
      commit(value)
    },
    start() {
      composing = true
    },
    end(value: string) {
      composing = false
      commit(value)
    },
  }
}
