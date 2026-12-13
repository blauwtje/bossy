#!/usr/bin/env bash
set -euo pipefail
cat > src/marks.js <<'JS'
export function getMarks(cls) {
  return cls.mro.flatMap((klass) => klass.attrs.marks ?? []);
}

export function mark(cls, name) {
  cls.attrs.marks = [name, ...(cls.attrs.marks ?? [])];
  return cls;
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(marks): collect the marks of every class in MRO order"
