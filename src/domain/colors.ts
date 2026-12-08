export const COLOR_IDS = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'white',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightMagenta',
  'brightCyan',
  'brightWhite',
] as const

export type ColorId = (typeof COLOR_IDS)[number]

export interface Style {
  fg?: ColorId
  bg?: ColorId
  bold?: boolean
}

export const COLOR_LABELS: Record<ColorId, string> = {
  black: 'Black',
  red: 'Red',
  green: 'Green',
  yellow: 'Yellow',
  blue: 'Blue',
  magenta: 'Magenta',
  cyan: 'Cyan',
  white: 'White',
  brightBlack: 'Bright black',
  brightRed: 'Bright red',
  brightGreen: 'Bright green',
  brightYellow: 'Bright yellow',
  brightBlue: 'Bright blue',
  brightMagenta: 'Bright magenta',
  brightCyan: 'Bright cyan',
  brightWhite: 'Bright white',
}

/** ANSI SGR foreground codes (30-37, 90-97). */
export const FG_CODES: Record<ColorId, number> = {
  black: 30,
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  white: 37,
  brightBlack: 90,
  brightRed: 91,
  brightGreen: 92,
  brightYellow: 93,
  brightBlue: 94,
  brightMagenta: 95,
  brightCyan: 96,
  brightWhite: 97,
}

/** ANSI SGR background codes (40-47, 100-107). */
export const BG_CODES: Record<ColorId, number> = {
  black: 40,
  red: 41,
  green: 42,
  yellow: 43,
  blue: 44,
  magenta: 45,
  cyan: 46,
  white: 47,
  brightBlack: 100,
  brightRed: 101,
  brightGreen: 102,
  brightYellow: 103,
  brightBlue: 104,
  brightMagenta: 105,
  brightCyan: 106,
  brightWhite: 107,
}

/** Terminal-ish palette used by the preview and color picker (not exported). */
export const COLOR_CSS: Record<ColorId, string> = {
  black: '#1b1d23',
  red: '#d75f5f',
  green: '#5faf5f',
  yellow: '#d7af5f',
  blue: '#5f87d7',
  magenta: '#af5faf',
  cyan: '#5fafaf',
  white: '#d7d7d7',
  brightBlack: '#6b7280',
  brightRed: '#ff7b86',
  brightGreen: '#9ee493',
  brightYellow: '#ffd479',
  brightBlue: '#7cc4ff',
  brightMagenta: '#e39ff6',
  brightCyan: '#7fe3ee',
  brightWhite: '#ffffff',
}

export function isColorId(value: unknown): value is ColorId {
  return typeof value === 'string' && (COLOR_IDS as readonly string[]).includes(value)
}

export function isStyleEmpty(style?: Style): boolean {
  return !style || (!style.fg && !style.bg && !style.bold)
}

/** Canonical order: foreground, background, bold. This order is used by the exporter. */
export function styleToAnsiCodes(style?: Style): number[] {
  if (isStyleEmpty(style)) return []
  const codes: number[] = []
  if (style?.fg) codes.push(FG_CODES[style.fg])
  if (style?.bg) codes.push(BG_CODES[style.bg])
  if (style?.bold) codes.push(1)
  return codes
}

/** `%033[31;1m` (prompt-layer octal ESC, no surrounding `%[ … %]`). */
export function styleToAnsiSequence(style?: Style): string {
  const codes = styleToAnsiCodes(style)
  if (codes.length === 0) return ''
  return `%033[${codes.join(';')}m`
}

/** The complete zero-width opening wrapper recommended by psql docs. */
export function styleOpenSequence(style?: Style): string {
  const seq = styleToAnsiSequence(style)
  return seq ? `%[${seq}%]` : ''
}

export const STYLE_CLOSE_SEQUENCE = '%[%033[0m%]'

export function parseAnsiCodes(codes: number[]): Style {
  const style: Style = {}
  for (const code of codes) {
    if (code === 1) style.bold = true
    else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
      style.fg = COLOR_IDS.find((id) => FG_CODES[id] === code)
    } else if ((code >= 40 && code <= 47) || (code >= 100 && code <= 107)) {
      style.bg = COLOR_IDS.find((id) => BG_CODES[id] === code)
    }
  }
  return style
}

export function stylesEqual(a?: Style, b?: Style): boolean {
  return a?.fg === b?.fg && a?.bg === b?.bg && Boolean(a?.bold) === Boolean(b?.bold)
}
