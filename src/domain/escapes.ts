import type { EscapeCode, PromptKey, PsqlVersion } from './model'

export interface EscapeMeta {
  code: EscapeCode
  /** Syntax with a neutral placeholder for parameterised escapes. */
  syntax: string
  label: string
  description: string
  example: string
  /** Oldest psql version that understands this escape. */
  minPsqlVersion: PsqlVersion
  /** Only offered in this prompt (currently only %w). */
  promptOnly?: PromptKey
}

export const ESCAPE_META: readonly EscapeMeta[] = [
  {
    code: 'user',
    syntax: '%n',
    label: 'User',
    description: 'Session user name.',
    example: 'app_admin',
    minPsqlVersion: 13,
  },
  {
    code: 'database',
    syntax: '%/',
    label: 'Database',
    description: 'Current database name.',
    example: 'shop',
    minPsqlVersion: 13,
  },
  {
    code: 'databaseTilde',
    syntax: '%~',
    label: 'Database (~)',
    description:
      'Like %/, but prints ~ instead of the name when the current database is your default database.',
    example: '~',
    minPsqlVersion: 13,
  },
  {
    code: 'hostShort',
    syntax: '%m',
    label: 'Host (short)',
    description: 'Host name truncated at the first dot; [local] for a Unix socket.',
    example: 'db1',
    minPsqlVersion: 13,
  },
  {
    code: 'hostFull',
    syntax: '%M',
    label: 'Host (full)',
    description: 'Full host name; [local:/dir] for a non-default socket directory.',
    example: 'db1.example.com',
    minPsqlVersion: 13,
  },
  {
    code: 'port',
    syntax: '%>',
    label: 'Port',
    description: 'Backend port number.',
    example: '5432',
    minPsqlVersion: 13,
  },
  {
    code: 'superuser',
    syntax: '%#',
    label: 'Superuser marker',
    description: '# when connected as a superuser, > otherwise.',
    example: '>',
    minPsqlVersion: 13,
  },
  {
    code: 'r',
    syntax: '%R',
    label: 'Context marker',
    description: 'Changes with the prompt and the state of the session (see the preview states).',
    example: '=',
    minPsqlVersion: 13,
  },
  {
    code: 'txnStatus',
    syntax: '%x',
    label: 'Transaction status',
    description:
      'Transaction marker: empty when idle, * inside a transaction, ! when the transaction is failed, ? when unknown. The Example Preview state tabs show each state.',
    example: '*',
    minPsqlVersion: 13,
  },
  {
    code: 'pid',
    syntax: '%p',
    label: 'Backend PID',
    description: 'PID of the backend process.',
    example: '99672',
    minPsqlVersion: 13,
  },
  {
    code: 'service',
    syntax: '%s',
    label: 'Service name',
    description:
      'Name from the connection service (the service= connection parameter or PGSERVICE). psql 18+. Empty when no service is used.',
    example: 'mypg',
    minPsqlVersion: 18,
  },
  {
    code: 'searchPath',
    syntax: '%S',
    label: 'Search path',
    description: 'Current search_path. psql 19+; renders ? against servers older than 18.',
    example: '"$user", public',
    minPsqlVersion: 19,
  },
  {
    code: 'primaryStandby',
    syntax: '%i',
    label: 'Primary / standby',
    description: 'Server role. psql 19+; renders ? against servers older than 14.',
    example: 'primary',
    minPsqlVersion: 19,
  },
  {
    code: 'pipeline',
    syntax: '%P',
    label: 'Pipeline status',
    description:
      'Pipeline mode: off, on or abort. psql 18+. The preview uses the sample value off.',
    example: 'off',
    minPsqlVersion: 18,
  },
  {
    code: 'lineNumber',
    syntax: '%l',
    label: 'Line number',
    description: 'Line number inside the current statement, starting at 1.',
    example: '1',
    minPsqlVersion: 13,
  },
  {
    code: 'variable',
    syntax: '%:name:',
    label: 'psql variable',
    description: 'Value of a psql variable, for example %:VERSION_NAME: or %:DBNAME:.',
    example: 'VERSION_NAME',
    minPsqlVersion: 13,
  },
  {
    code: 'command',
    syntax: '%`command`',
    label: 'Shell command',
    description:
      'Output of a shell command. Browsers cannot execute it, so the preview uses a sample string.',
    example: 'date +%H:%M',
    minPsqlVersion: 14,
  },
  {
    code: 'width',
    syntax: '%w',
    label: 'PROMPT1 width',
    description:
      'Spaces as wide as the last line of PROMPT1. psql only accepts it in PROMPT2, where it aligns continuation lines.',
    example: '      ',
    minPsqlVersion: 13,
    promptOnly: 'prompt2',
  },
  {
    code: 'octal',
    syntax: '%033',
    label: 'Octal character',
    description:
      'A character by its octal code. 033 is the ESC control character, which starts ANSI color sequences. Usually you do not need this: use the color controls instead.',
    example: '033',
    minPsqlVersion: 13,
  },
  {
    code: 'percent',
    syntax: '%%',
    label: 'Literal percent',
    description: 'A literal % character.',
    example: '%',
    minPsqlVersion: 13,
  },
]

export const ESCAPE_META_BY_CODE: Record<EscapeCode, EscapeMeta> = Object.fromEntries(
  ESCAPE_META.map((meta) => [meta.code, meta]),
) as Record<EscapeCode, EscapeMeta>

export function escapeMeta(code: EscapeCode): EscapeMeta {
  return ESCAPE_META_BY_CODE[code]
}

const SYNTAX_TO_CODE: Record<string, EscapeCode> = {
  n: 'user',
  '/': 'database',
  '~': 'databaseTilde',
  m: 'hostShort',
  M: 'hostFull',
  '>': 'port',
  '#': 'superuser',
  R: 'r',
  x: 'txnStatus',
  p: 'pid',
  s: 'service',
  S: 'searchPath',
  i: 'primaryStandby',
  P: 'pipeline',
  l: 'lineNumber',
  w: 'width',
}

export function syntaxToEscape(syntax: string): EscapeCode | undefined {
  return SYNTAX_TO_CODE[syntax]
}

export function escapeSyntax(code: EscapeCode, value = ''): string {
  switch (code) {
    case 'variable':
      return `%:${value}:`
    case 'command':
      return `%\`${value}\``
    case 'octal':
      return `%${value}`
    case 'percent':
      return '%%'
    default:
      return escapeMeta(code).syntax
  }
}

export function escapeSupported(code: EscapeCode, psqlVersion: PsqlVersion): boolean {
  return psqlVersion >= escapeMeta(code).minPsqlVersion
}

export function escapeAvailableInPrompt(
  code: EscapeCode,
  prompt: PromptKey,
  psqlVersion: PsqlVersion,
): boolean {
  if (!escapeSupported(code, psqlVersion)) return false
  return !escapeMeta(code).promptOnly || escapeMeta(code).promptOnly === prompt
}

export function defaultValueForEscape(code: EscapeCode): string {
  if (code === 'variable') return 'VERSION_NAME'
  if (code === 'command') return 'date +%H:%M'
  if (code === 'octal') return '033'
  return ''
}
