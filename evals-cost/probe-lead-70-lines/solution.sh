#!/usr/bin/env bash
set -euo pipefail
cat > src/toc.js <<'EOF'
import { proseLines } from './stats.js';

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const START = '<!-- toc -->';
const STOP = '<!-- tocstop -->';

function plainText(text) {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|\*|_)(.+?)\1/g, '$2')
    .trim();
}

function slugOf(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');
}

export function headings(markdown) {
  return proseLines(markdown).flatMap((line) => {
    const match = HEADING.exec(line);
    return match ? [{ level: match[1].length, text: plainText(match[2]) }] : [];
  });
}

export function toc(markdown, { min = 2, max = 3 } = {}) {
  const seen = new Map();
  const lines = [];
  for (const { level, text } of headings(markdown)) {
    if (level < min || level > max) continue;
    const base = slugOf(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const slug = count === 0 ? base : `${base}-${count}`;
    lines.push(`${'  '.repeat(level - min)}- [${text}](#${slug})`);
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

export function insertToc(markdown, options) {
  const start = markdown.indexOf(START);
  const stop = markdown.indexOf(STOP, start);
  if (start === -1 || stop === -1) return markdown;
  const head = markdown.slice(0, start + START.length);
  return `${head}\n${toc(markdown, options)}${markdown.slice(stop)}`;
}
EOF
cat > src/cli.js <<'EOF'
import fs from 'node:fs';
import { stats } from './stats.js';
import { insertToc, toc } from './toc.js';

const USAGE = 'usage: mdtool stats <file> | mdtool toc <file> [--max <level>] [--insert]';

function tocOptions(flags) {
  const at = flags.indexOf('--max');
  const max = at === -1 ? 3 : Number.parseInt(flags[at + 1], 10);
  return Number.isInteger(max) && max >= 2 && max <= 6 ? { max } : null;
}

export function run(args, read = (file) => fs.readFileSync(file, 'utf8')) {
  const [command, file, ...flags] = args;
  if (command === 'stats' && file) {
    const { words, minutes } = stats(read(file));
    return { code: 0, out: `${words} words, ${minutes} min read\n` };
  }
  if (command === 'toc' && file) {
    const options = tocOptions(flags);
    if (!options) return { code: 2, out: `${USAGE}\n` };
    const text = read(file);
    return { code: 0, out: flags.includes('--insert') ? insertToc(text, options) : toc(text, options) };
  }
  return { code: 2, out: `${USAGE}\n` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { code, out } = run(process.argv.slice(2));
  process.stdout.write(out);
  process.exitCode = code;
}
EOF
cat > README.md <<'EOF'
# mdtool

Small helpers for Markdown files.

## Usage

```sh
node src/cli.js stats README.md   # word count and reading time
node src/cli.js toc README.md     # table of contents of the level 2 and 3 headings
node src/cli.js toc README.md --max 4     # take headings down to level 4
node src/cli.js toc README.md --insert    # print the file with the list between the markers
```

`--insert` puts the list between a `<!-- toc -->` line and a `<!-- tocstop -->`
line and leaves a file without them as it is. Headings inside code fences are
skipped, and a repeated heading gets `-1`, `-2` on its link.
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(toc): add table of contents command"
