import { describe, expect, it, vi } from 'vitest'
import { createCompositionGate } from '../compositionGate'

describe('composition gate', () => {
  it('commits regular input immediately', () => {
    const commit = vi.fn()
    const gate = createCompositionGate(commit)

    gate.input('a')
    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenLastCalledWith('a')
  })

  it('does not commit IME input until compositionend', () => {
    const commit = vi.fn()
    const gate = createCompositionGate(commit)

    gate.input('k')
    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenLastCalledWith('k')

    gate.start()
    gate.input('kに')
    gate.input('kにほ')
    expect(gate.isComposing).toBe(true)
    expect(commit).toHaveBeenCalledTimes(1)

    gate.end('k日本')
    expect(gate.isComposing).toBe(false)
    expect(commit).toHaveBeenCalledTimes(2)
    expect(commit).toHaveBeenLastCalledWith('k日本')
  })

  it('ignores duplicate input events after compositionend', () => {
    const commit = vi.fn()
    const gate = createCompositionGate(commit)

    gate.start()
    gate.input('に')
    gate.end('日本')
    gate.input('日本')
    expect(commit).toHaveBeenCalledTimes(2)
    expect(commit).toHaveBeenLastCalledWith('日本')
  })
})
