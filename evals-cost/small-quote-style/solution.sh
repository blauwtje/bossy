#!/usr/bin/env bash
set -euo pipefail
cat > src/format.js <<'JS'
export function label(name) {
  return 'Name: ' + name;
}

export function status(ready) {
  return ready ? 'It\'s ready' : 'Not yet';
}

export function greet(name) {
  return 'Hello, ' + name + '!';
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "style(format): use single quotes"
