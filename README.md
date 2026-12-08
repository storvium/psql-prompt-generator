# psql Prompt Generator

A visual builder for PostgreSQL `psql` prompts. Compose `PROMPT1`, `PROMPT2` and `PROMPT3` from escapes, text and line breaks, preview session states, and copy ready-to-paste `\set` lines for `~/.psqlrc`.

[![MIT](https://img.shields.io/badge/license-MIT-c49000.svg)](LICENSE)

![Demo: editing prompts and cycling through psql states](docs/demo.gif)

## Features

- Drag-and-drop palette for all documented psql prompt escapes, text, spaces and line breaks.
- Live preview of the `%R`, `%x`, `%S` and `%i` states, with real ANSI colors.
- ANSI colors, backgrounds and bold with correct zero-width `%[ … %]` wrapping.
- Import `.psqlrc` with byte-exact round-trip.
- Share the full configuration in a URL fragment.
- Offline after the first load: no backend, accounts or telemetry.
- Light and dark themes.

## Requirements

- Node.js 20.19+
- npm

## Development

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Checks

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:coverage
```

## Usage

Paste the generated lines into `~/.psqlrc`, then restart `psql` or run `\i ~/.psqlrc`:

```psqlrc
\set PROMPT1 '%[%033[36;1m%]%n%[%033[0m%]@%m:%/%R%# '
\set PROMPT2 '%w%R%# '
\set PROMPT3 'copy> '
```

## Structure

```text
src/
├── domain/       # pure TypeScript: escapes, colors, render, export, parse, codec
├── store/        # Pinia store persisted to localStorage
├── components/   # editor UI
├── lib/          # clipboard helper
└── styles/
```

The domain layer has no Vue or DOM imports and is covered by Vitest.

## Deployment

Pushes to `main` are deployed to GitHub Pages by `.github/workflows/pages.yml`. In the repository settings choose **Pages → Source: GitHub Actions**.

The Vite base is relative, so the build also works with a custom domain.

## License

[MIT](LICENSE). Not affiliated with the PostgreSQL project.
