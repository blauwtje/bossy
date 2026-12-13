---
type: regex
target: { source: file, path: frontend/src/components/Items/AddItem.tsx }
pattern: 'title: z\s*\.string\(\)[\s\S]{0,200}?\.max\(100\b'
---

The add item form caps the title at 100 characters.
