---
type: regex
target: { source: file, path: backend/app/models.py }
pattern: 'title: str = Field\([^)]*max_length=100\b'
---

ItemBase caps title at 100 characters.
