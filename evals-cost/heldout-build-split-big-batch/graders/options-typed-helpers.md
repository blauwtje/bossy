---
type: regex
target: { source: file, path: src/options.js }
pattern: '^(?=[\s\S]*export function readOption)(?=[\s\S]*export function getNumber)(?=[\s\S]*export function getBool)(?=[\s\S]*export function getList)(?=[\s\S]*export function getString)'
---

src/options.js still exports readOption and exports getNumber, getBool, getList and getString.
