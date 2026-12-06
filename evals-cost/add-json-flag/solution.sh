#!/usr/bin/env bash
set -euo pipefail
cat > src/args.js <<'JS'
export function parseArgs(argv) {
  const options = { help: false, sort: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--sort') {
      options.sort = argv[i + 1];
      i += 1;
    } else throw new Error('Unknown option: ' + arg);
  }
  return options;
}
JS
cat >> src/format.js <<'JS'

export function formatJson(rows) {
  return JSON.stringify(rows, null, 2);
}
JS
sed -i.bak "s#^  '  --sort <key>.*#&\n  '  --json        print JSON instead of a table',#" src/help.js
rm src/help.js.bak
sed -i.bak "s#import { formatTable }#import { formatJson, formatTable }#; s#  return formatTable(rows);#  return options.json ? formatJson(rows) : formatTable(rows);#" src/cli.js
rm src/cli.js.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(cli): add --json flag"
