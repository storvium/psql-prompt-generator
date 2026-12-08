import { describe, expect, it } from 'vitest'
import {
  BG_CODES,
  COLOR_CSS,
  COLOR_IDS,
  COLOR_LABELS,
  FG_CODES,
  STYLE_CLOSE_SEQUENCE,
  isColorId,
  isStyleEmpty,
  parseAnsiCodes,
  styleOpenSequence,
  styleToAnsiCodes,
  styleToAnsiSequence,
  stylesEqual,
} from '../colors'

describe('colors', () => {
  it('maps all 16 colors to foreground and background ANSI codes', () => {
    expect(COLOR_IDS).toHaveLength(16)
    for (const id of COLOR_IDS) {
      expect(FG_CODES[id]).toBeGreaterThanOrEqual(30)
      expect(BG_CODES[id]).toBeGreaterThanOrEqual(40)
      expect(COLOR_CSS[id]).toMatch(/^#[0-9a-f]{6}$/i)
      expect(COLOR_LABELS[id]).toBeTruthy()
    }
    expect(FG_CODES.brightWhite).toBe(97)
    expect(BG_CODES.brightWhite).toBe(107)
  })

  it('builds canonical ANSI sequences (fg, bg, bold)', () => {
    expect(styleToAnsiCodes({ fg: 'red', bg: 'blue', bold: true })).toEqual([31, 44, 1])
    expect(styleToAnsiSequence({ fg: 'red', bg: 'blue', bold: true })).toBe('%033[31;44;1m')
    expect(styleOpenSequence({ fg: 'red' })).toBe('%[%033[31m%]')
    expect(STYLE_CLOSE_SEQUENCE).toBe('%[%033[0m%]')
  })

  it('treats empty styles as absent', () => {
    expect(styleToAnsiCodes(undefined)).toEqual([])
    expect(styleToAnsiCodes({})).toEqual([])
    expect(styleToAnsiCodes({ bold: false })).toEqual([])
    expect(styleToAnsiSequence({})).toBe('')
    expect(styleOpenSequence(undefined)).toBe('')
    expect(isStyleEmpty(undefined)).toBe(true)
    expect(isStyleEmpty({ bold: false })).toBe(true)
    expect(isStyleEmpty({ fg: 'black' })).toBe(false)
  })

  it('parses ANSI SGR codes back into styles', () => {
    expect(parseAnsiCodes([31, 44, 1])).toEqual({ fg: 'red', bg: 'blue', bold: true })
    expect(parseAnsiCodes([90])).toEqual({ fg: 'brightBlack' })
    expect(parseAnsiCodes([107])).toEqual({ bg: 'brightWhite' })
    expect(parseAnsiCodes([])).toEqual({})
    expect(parseAnsiCodes([2, 999])).toEqual({})
  })

  it('compares and clones styles', () => {
    expect(stylesEqual({ fg: 'red' }, { fg: 'red' })).toBe(true)
    expect(stylesEqual({ fg: 'red' }, { fg: 'red', bold: false })).toBe(true)
    expect(stylesEqual({ fg: 'red' }, { fg: 'blue' })).toBe(false)
    expect(stylesEqual(undefined, {})).toBe(true)
  })

  it('validates and labels colors', () => {
    expect(isColorId('red')).toBe(true)
    expect(isColorId('orange')).toBe(false)
    expect(isColorId(42)).toBe(false)
  })
})
