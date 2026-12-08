import { describe, expect, it } from 'vitest'
import { parsePsqlrc, parseSetValue, readQuoted, tokenizePromptValue } from '../parse'
import { elementsToPromptValue, exportPromptLine } from '../export'
import { escapeElement, newlineElement, textElement } from './fixtures'

describe('parseSetValue', () => {
  it('handles single quotes, doubled quotes and backslash escapes', () => {
    expect(parseSetValue("'plain'")).toEqual({ value: 'plain' })
    expect(parseSetValue("'it''s'")).toEqual({ value: "it's" })
    expect(parseSetValue("'a\\nb'")).toEqual({ value: 'a\nb' })
    expect(parseSetValue("'a\\tb\\\\c'")).toEqual({ value: 'a\tb\\c' })
    expect(parseSetValue("'\\x41\\101'")).toEqual({ value: 'AA' })
    expect(parseSetValue("'\\q'")).toEqual({ value: '\\q' })
  })

  it('handles double quotes, unquoted values and errors', () => {
    expect(parseSetValue('"a""b"')).toEqual({ value: 'a"b' })
    expect(parseSetValue('%n@%m')).toEqual({ value: '%n@%m' })
    expect(parseSetValue("'unterminated")).toEqual({
      value: 'unterminated',
      error: 'Unterminated quoted prompt value',
    })
  })

  it('reads quoted strings without consuming trailing text', () => {
    expect(readQuoted("'abc' tail", "'")).toEqual({ value: 'abc', rest: ' tail', closed: true })
    expect(readQuoted("'abc", "'")).toEqual({ value: 'abc', rest: '', closed: false })
  })
})

describe('tokenizePromptValue', () => {
  it('tokenises every base escape', () => {
    const elements = tokenizePromptValue(
      '%n %/ %~ %m %M %> %# %R %x %p %s %S %i %P %l %w %% %033 %:VERSION_NAME: %`date`',
    )
    const escapes = elements.filter((element) => element.kind === 'escape')
    expect(escapes.map((element) => element.escape)).toEqual([
      'user',
      'database',
      'databaseTilde',
      'hostShort',
      'hostFull',
      'port',
      'superuser',
      'r',
      'txnStatus',
      'pid',
      'service',
      'searchPath',
      'primaryStandby',
      'pipeline',
      'lineNumber',
      'width',
      'percent',
      'octal',
      'variable',
      'command',
    ])
    expect(escapes.find((element) => element.escape === 'octal')?.value).toBe('033')
    expect(escapes.find((element) => element.escape === 'variable')?.value).toBe('VERSION_NAME')
    expect(escapes.find((element) => element.escape === 'command')?.value).toBe('date')
  })

  it('reads text, newlines and tabs', () => {
    const elements = tokenizePromptValue('a\nb\tc')
    expect(elements.map((element) => element.kind)).toEqual(['text', 'newline', 'text'])
    expect(elements[0].value).toBe('a')
    expect(elements[2].value).toBe('b\tc')
  })

  it('maps ANSI color blocks and resets to styles', () => {
    const elements = tokenizePromptValue('%[%033[31;44;1m%]%n%[%033[0m%]')
    expect(elements).toHaveLength(1)
    expect(elements[0].value).toBe('')
    expect(elements[0].escape).toBe('user')
    expect(elements[0].style).toEqual({ fg: 'red', bg: 'blue', bold: true })
    expect(elements[0].styleGroup).toBeTruthy()
  })

  it('supports literal ESC in color blocks and zero-width wrappers', () => {
    const elements = tokenizePromptValue('%[\u001b[32m%]hello%[\u001b[0m%]')
    expect(elements[0].value).toBe('hello')
    expect(elements[0].style).toEqual({ fg: 'green' })
    expect(tokenizePromptValue('%[%]')).toEqual([])
  })

  it('keeps unknown escapes verbatim as raw text', () => {
    const elements = tokenizePromptValue('%q%:unterminated')
    expect(elements[0]).toMatchObject({ kind: 'text', value: '%q', raw: true })
    expect(elements.some((element) => element.kind === 'text' && element.value === '%:')).toBe(true)
  })

  it('keeps a trailing percent as text', () => {
    expect(tokenizePromptValue('abc%')[0].value).toBe('abc%')
  })
})

describe('parsePsqlrc', () => {
  it('extracts all three prompts and records ignored lines', () => {
    const source = [
      '-- comment',
      "\\set PROMPT1 '%n@%m'",
      '\\pset null ¤',
      '\\set PROMPT2 "[more] %R > "',
      "\\set PROMPT3 'copy> '",
      '',
    ].join('\n')
    const result = parsePsqlrc(source)
    expect(result.errors).toEqual([])
    expect(result.ignored.map((line) => line.text)).toEqual(['-- comment', '\\pset null ¤'])
    expect(elementsToPromptValue(result.prompts.prompt1 ?? [])).toBe('%n@%m')
    expect(elementsToPromptValue(result.prompts.prompt2 ?? [])).toBe('[more] %R > ')
    expect(elementsToPromptValue(result.prompts.prompt3 ?? [])).toBe('copy> ')
  })

  it('supports empty and unquoted values', () => {
    const result = parsePsqlrc("\\set PROMPT1 ''\n\\set PROMPT2 %R%#")
    expect(result.prompts.prompt1).toEqual([])
    expect(elementsToPromptValue(result.prompts.prompt2 ?? [])).toBe('%R%#')
  })

  it('accumulates a quoted value across physical lines', () => {
    const result = parsePsqlrc("\\set PROMPT1 'one\ntwo'")
    expect(elementsToPromptValue(result.prompts.prompt1 ?? [])).toBe('one\\ntwo')
  })

  it('reports unterminated values and ignores empty input', () => {
    const result = parsePsqlrc("\\set PROMPT1 'oops")
    expect(result.errors).toHaveLength(1)
    expect(parsePsqlrc('\n\n')).toEqual({ prompts: {}, ignored: [], errors: [] })
  })

  it('round-trips a hand-written colored prompt', () => {
    const line = "\\set PROMPT1 '%[%033[33;1m%]%x%[%033[0m%]%[%033[1m%]%/%[%033[0m%]%R%# '"
    const result = parsePsqlrc(line)
    expect(exportPromptLine('prompt1', result.prompts.prompt1 ?? [])).toBe(line)
  })

  it('round-trips literal quotes, backslashes, percent and newlines', () => {
    const elements = [textElement("it's 100% \\ ok"), newlineElement(), escapeElement('user')]
    const line = exportPromptLine('prompt1', elements)
    const result = parsePsqlrc(line)
    expect(exportPromptLine('prompt1', result.prompts.prompt1 ?? [])).toBe(line)
  })
})
