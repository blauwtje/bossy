---
type: regex
target: { source: file, path: backend/app/models.py }
pattern: 'title: str \| None = Field\([^)]*max_length=100\b'
---

ItemUpdate caps title at 100 characters.
