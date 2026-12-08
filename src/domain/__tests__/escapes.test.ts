import { describe, expect, it } from 'vitest'
import {
  ESCAPE_META,
  ESCAPE_META_BY_CODE,
  defaultValueForEscape,
  escapeAvailableInPrompt,
  escapeMeta,
  escapeSupported,
  escapeSyntax,
  syntaxToEscape,
} from '../escapes'
import { ESCAPE_CODES } from '../model'

describe('escape metadata', () => {
  it('covers every escape code exactly once', () => {
    expect(ESCAPE_META).toHaveLength(ESCAPE_CODES.length)
    expect(new Set(ESCAPE_META.map((meta) => meta.code)).size).toBe(ESCAPE_CODES.length)
    for (const code of ESCAPE_CODES) {
      expect(ESCAPE_META_BY_CODE[code].code).toBe(code)
      expect(escapeMeta(code).label).toBeTruthy()
      expect(escapeMeta(code).description).toBeTruthy()
    }
  })

  it('formats parameterised and simple syntax', () => {
    expect(escapeSyntax('user')).toBe('%n')
    expect(escapeSyntax('database')).toBe('%/')
    expect(escapeSyntax('percent')).toBe('%%')
    expect(escapeSyntax('variable', 'VERSION_NAME')).toBe('%:VERSION_NAME:')
    expect(escapeSyntax('command', 'date +%H')).toBe('%`date +%H`')
    expect(escapeSyntax('octal', '033')).toBe('%033')
  })

  it('maps syntax back to escape codes', () => {
    expect(syntaxToEscape('n')).toBe('user')
    expect(syntaxToEscape('/')).toBe('database')
    expect(syntaxToEscape('R')).toBe('r')
    expect(syntaxToEscape('?')).toBeUndefined()
  })

  it('gates escapes by psql version', () => {
    expect(escapeSupported('command', 13)).toBe(false)
    expect(escapeSupported('command', 14)).toBe(true)
    expect(escapeSupported('service', 17)).toBe(false)
    expect(escapeSupported('service', 18)).toBe(true)
    expect(escapeSupported('searchPath', 18)).toBe(false)
    expect(escapeSupported('searchPath', 19)).toBe(true)
  })

  it('restricts %w to PROMPT2', () => {
    expect(escapeAvailableInPrompt('width', 'prompt1', 19)).toBe(false)
    expect(escapeAvailableInPrompt('width', 'prompt2', 19)).toBe(true)
    expect(escapeAvailableInPrompt('width', 'prompt3', 19)).toBe(false)
    expect(escapeAvailableInPrompt('user', 'prompt1', 19)).toBe(true)
  })

  it('provides sensible parameter defaults', () => {
    expect(defaultValueForEscape('variable')).toBe('VERSION_NAME')
    expect(defaultValueForEscape('command')).toBe('date +%H:%M')
    expect(defaultValueForEscape('octal')).toBe('033')
    expect(defaultValueForEscape('user')).toBe('')
  })
})
