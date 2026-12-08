# psql Prompt Generator

Visual builder for PostgreSQL `psql` prompts. Compose `PROMPT1`, `PROMPT2` and `PROMPT3` from escapes, text and colors, preview session states, import/export `.psqlrc`, and copy ready-to-paste `\set` lines.

![Demo](docs/demo.gif)

## Usage

Paste into `~/.psqlrc`, then restart `psql` or run `\i ~/.psqlrc`:

```psqlrc
\set PROMPT1 '%[%033[36;1m%]%n%[%033[0m%]@%m:%/%R%# '
\set PROMPT2 '%w%R%# '
\set PROMPT3 'copy> '
```

## Development

Node.js 20.19+:

```bash
npm install
npm run dev
npm test
npm run build
```

Build output: `dist/`.

## License

[MIT](LICENSE)
