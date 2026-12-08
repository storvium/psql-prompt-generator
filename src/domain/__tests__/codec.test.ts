import { describe, expect, it } from 'vitest'
import {
  decodeConfig,
  encodeConfig,
  encodeShareUrl,
  extractFragment,
  normalizeConfig,
  normalizeElement,
  normalizePromptSet,
  SHARE_PREFIX,
} from '../codec'
import { createDefaultConfig } from '../model'
import { textElement } from './fixtures'

describe('share codec', () => {
  it('round-trips a config through base64url', () => {
    const config = createDefaultConfig('light')
    const encoded = encodeConfig(config)
    expect(encoded.startsWith(SHARE_PREFIX)).toBe(true)
    expect(encoded.slice(SHARE_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/)
    const decoded = decodeConfig(`#${encoded}`)
    expect(decoded.ok).toBe(true)
    if (decoded.ok) expect(decoded.config).toEqual(config)
  })

  it('preserves style groups and raw flags', () => {
    const config = createDefaultConfig('dark')
    const first = textElement('%q')
    first.raw = true
    first.styleGroup = 'g1'
    first.style = { fg: 'red' }
    config.prompts.prompt1 = [first]
    const decoded = decodeConfig(encodeConfig(config))
    expect(decoded.ok).toBe(true)
    if (decoded.ok) expect(decoded.config.prompts.prompt1[0]).toEqual(first)
  })

  it('builds a share URL and extracts its fragment', () => {
    const config = createDefaultConfig()
    const url = encodeShareUrl(config, 'https://example.com/app/?x=1#old')
    expect(url.startsWith('https://example.com/app/?x=1#v1.')).toBe(true)
    expect(extractFragment(url)).toBe(url.split('#')[1])
    expect(extractFragment('plain')).toBe('plain')
    expect(decodeConfig(url).ok).toBe(true)
  })

  it('rejects malformed links without throwing', () => {
    expect(decodeConfig('').ok).toBe(false)
    expect(decodeConfig('#v2.abc').ok).toBe(false)
    expect(decodeConfig('#v1.!').ok).toBe(false)
    expect(decodeConfig(`#v1.${btoa('not json')}`).ok).toBe(false)
    const badConfig = Buffer.from(JSON.stringify({ prompts: {} })).toString('base64url')
    expect(decodeConfig(`#v1.${badConfig}`).ok).toBe(false)
    expect(decodeConfig('#v1.🎉').ok).toBe(false)
  })

  it('normalizes partial context and unrecognized fields', () => {
    const config = createDefaultConfig('light')
    const raw = JSON.parse(JSON.stringify(config)) as Record<string, unknown>
    raw.theme = 'sepia'
    raw.context = { user: 'alice', port: 15432, psqlVersion: 99, txnState: 'weird' }
    const decoded = decodeConfig(
      `#${SHARE_PREFIX}${Buffer.from(JSON.stringify(raw)).toString('base64url')}`,
    )
    expect(decoded.ok).toBe(true)
    if (decoded.ok) {
      expect(decoded.config.theme).toBe('dark')
      expect(decoded.config.context.user).toBe('alice')
      expect(decoded.config.context.port).toBe(15432)
      expect(decoded.config.context.psqlVersion).toBe(19)
      expect(decoded.config.context.txnState).toBe('idle')
    }
  })

  it('validates individual shapes', () => {
    expect(normalizeConfig({ prompts: null })).toBeNull()
    expect(normalizePromptSet(null)).toBeNull()
    expect(normalizeElement(null)).toBeNull()
    expect(normalizeElement({ id: 'x', kind: 'escape', value: '' })).toBeNull()
    expect(
      normalizeElement({ id: 'x', kind: 'text', value: '', style: { fg: 'red', bg: 'bad' } }),
    ).toEqual({
      id: 'x',
      kind: 'text',
      value: '',
      style: { fg: 'red' },
    })
    expect(normalizeElement({ id: 'x', kind: 'text', value: '', style: { bold: false } })).toEqual({
      id: 'x',
      kind: 'text',
      value: '',
    })
    expect(normalizeElement({ id: 'x', kind: 'mystery', value: '' })).toBeNull()
    expect(normalizeElement({ id: '', kind: 'text', value: '' })).toBeNull()
    expect(normalizeElement({ id: 'x', kind: 'escape', value: '', escape: 'nope' })).toBeNull()
  })
})
