---
type: regex
target: { source: file, path: frontend/src/components/Items/EditItem.tsx }
pattern: 'title: z\s*\.string\(\)[\s\S]{0,200}?\.max\(100\b'
---

The edit item form caps the title at 100 characters.
