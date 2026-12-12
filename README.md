# psql Prompt Generator

**[psql-prompt-generator.com](https://psql-prompt-generator.com/)**

Visual builder for PostgreSQL `psql` prompts. Compose `PROMPT1`, `PROMPT2` and `PROMPT3` from escapes, text and colors, preview session states, import/export `.psqlrc`, and copy ready-to-paste `\set` lines.

![Demo](docs/demo.gif)

## Usage

Paste into `~/.psqlrc`, then restart `psql` or run `\i ~/.psqlrc`:

```psqlrc
\set PROMPT1 '%[%033[36;1m%]%n%[%033[0m%]@%m:%/%R%# '
\set PROMPT2 '%w%R%# '
\set PROMPT3 'copy> '
```

## License

[MIT](LICENSE)
