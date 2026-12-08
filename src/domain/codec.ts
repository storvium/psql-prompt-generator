import { isColorId, isStyleEmpty, type Style } from './colors'
import {
  ESCAPE_CODES,
  PROMPT_KEYS,
  PSQL_VERSIONS,
  SERVER_VERSIONS,
  createDefaultConfig,
  type Config,
  type EscapeCode,
  type PromptElement,
  type PromptSet,
  type SessionContext,
  type Theme,
} from './model'

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0
    const triple = (a << 16) | (b << 8) | c
    out += BASE64_ALPHABET[(triple >> 18) & 63]
    out += BASE64_ALPHABET[(triple >> 12) & 63]
    out += i + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : ''
    out += i + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : ''
  }
  return out
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/=+$/g, '')
  if (!/^[A-Za-z0-9_-]*$/.test(clean)) throw new Error('Invalid base64url characters')
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (const char of clean) {
    const value = BASE64_ALPHABET.indexOf(char)
    if (value === -1) throw new Error('Invalid base64url character')
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  return Uint8Array.from(bytes)
}

function toBase64Url(value: string): string {
  return bytesToBase64Url(new TextEncoder().encode(value))
}

function fromBase64Url(value: string): string {
  return new TextDecoder().decode(base64UrlToBytes(value))
}

export const SHARE_PREFIX = 'v1.'

export function encodeConfig(config: Config): string {
  const payload: Config = {
    prompts: config.prompts,
    context: config.context,
    theme: config.theme,
  }
  return `${SHARE_PREFIX}${toBase64Url(JSON.stringify(payload))}`
}

export function encodeShareUrl(config: Config, baseUrl: string): string {
  return `${baseUrl.split('#')[0]}#${encodeConfig(config)}`
}

type DecodeConfigResult = { ok: true; config: Config } | { ok: false; error: string }

export function extractFragment(input: string): string {
  const hashIndex = input.indexOf('#')
  return hashIndex === -1 ? input : input.slice(hashIndex + 1)
}

export function decodeConfig(fragment: string): DecodeConfigResult {
  try {
    const clean = extractFragment(fragment).trim()
    if (!clean) return { ok: false, error: 'The share link is empty.' }
    if (!clean.startsWith(SHARE_PREFIX)) {
      return { ok: false, error: 'Unsupported share link version.' }
    }
    const json = fromBase64Url(clean.slice(SHARE_PREFIX.length))
    const parsed: unknown = JSON.parse(json)
    const config = normalizeConfig(parsed)
    if (!config) return { ok: false, error: 'The share link does not contain a valid config.' }
    return { ok: true, config }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: `Could not read the share link: ${message}` }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeStyle(value: unknown): Style | undefined {
  if (!isRecord(value)) return undefined
  const style: Style = {}
  if (isColorId(value.fg)) style.fg = value.fg
  if (isColorId(value.bg)) style.bg = value.bg
  if (value.bold === true) style.bold = true
  return isStyleEmpty(style) ? undefined : style
}

const ESCAPE_SET = new Set<string>(ESCAPE_CODES)

export function normalizeElement(value: unknown): PromptElement | null {
  if (!isRecord(value)) return null
  const kind = value.kind
  if (kind !== 'text' && kind !== 'escape' && kind !== 'newline') return null
  const id = typeof value.id === 'string' && value.id ? value.id : undefined
  if (!id) return null
  const rawValue = typeof value.value === 'string' ? value.value : ''
  const escape =
    typeof value.escape === 'string' && ESCAPE_SET.has(value.escape)
      ? (value.escape as EscapeCode)
      : undefined
  if (kind === 'escape' && !escape) return null
  const style = normalizeStyle(value.style)
  return {
    id,
    kind,
    value: rawValue,
    ...(escape ? { escape } : {}),
    ...(style ? { style } : {}),
    ...(typeof value.styleGroup === 'string' ? { styleGroup: value.styleGroup } : {}),
    ...(value.raw === true ? { raw: true } : {}),
  }
}

export function normalizePromptSet(value: unknown): PromptSet | null {
  if (!isRecord(value)) return null
  const prompts = {} as PromptSet
  for (const key of PROMPT_KEYS) {
    const list = value[key]
    if (!Array.isArray(list)) return null
    const elements: PromptElement[] = []
    for (const item of list) {
      const element = normalizeElement(item)
      if (!element) return null
      elements.push(element)
    }
    prompts[key] = elements
  }
  return prompts
}

function normalizeContext(value: unknown): SessionContext | null {
  if (!isRecord(value)) return null
  const defaults = createDefaultConfig().context
  const context: SessionContext = { ...defaults }
  const stringKeys = [
    'user',
    'database',
    'hostShort',
    'hostFull',
    'searchPath',
    'service',
    'sampleCommand',
  ] as const
  for (const key of stringKeys) {
    if (typeof value[key] === 'string') context[key] = value[key] as string
  }
  if (typeof value.port === 'number' && Number.isFinite(value.port)) context.port = value.port
  if (typeof value.lineNumber === 'number' && Number.isFinite(value.lineNumber)) {
    context.lineNumber = value.lineNumber
  }
  if (typeof value.isDefaultDb === 'boolean') context.isDefaultDb = value.isDefaultDb
  if (typeof value.superuser === 'boolean') context.superuser = value.superuser
  if (typeof value.singleline === 'boolean') context.singleline = value.singleline
  if (typeof value.disconnected === 'boolean') context.disconnected = value.disconnected
  if (typeof value.inInactiveIf === 'boolean') context.inInactiveIf = value.inInactiveIf
  if (
    value.txnState === 'idle' ||
    value.txnState === 'in' ||
    value.txnState === 'failed' ||
    value.txnState === 'unknown'
  ) {
    context.txnState = value.txnState
  }
  if (value.pipeline === 'off' || value.pipeline === 'on' || value.pipeline === 'abort') {
    context.pipeline = value.pipeline
  }
  if (value.role === 'primary' || value.role === 'standby') context.role = value.role
  if (
    typeof value.psqlVersion === 'number' &&
    (PSQL_VERSIONS as readonly number[]).includes(value.psqlVersion)
  ) {
    context.psqlVersion = value.psqlVersion as SessionContext['psqlVersion']
  }
  if (
    typeof value.serverVersion === 'number' &&
    (SERVER_VERSIONS as readonly number[]).includes(value.serverVersion)
  ) {
    context.serverVersion = value.serverVersion as SessionContext['serverVersion']
  }
  return context
}

export function normalizeConfig(value: unknown): Config | null {
  if (!isRecord(value)) return null
  const prompts = normalizePromptSet(value.prompts)
  if (!prompts) return null
  const context = normalizeContext(value.context)
  if (!context) return null
  const theme: Theme = value.theme === 'light' ? 'light' : 'dark'
  return { prompts, context, theme }
}
