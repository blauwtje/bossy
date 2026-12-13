#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'JSON'
{
  "name": "judgment-direct",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
mkdir -p src
cat > src/api.js <<'JS'
const BASE = 'https://api.example.com';

export async function getUser(id) {
  const res = await fetch(`${BASE}/users/${id}`);
  return res.json();
}

export async function saveUser(user) {
  try {
    const res = await fetch(`${BASE}/users/${user.id}`, {
      method: 'PUT',
      body: JSON.stringify(user),
    });
    return res.ok;
  } catch (error) {
    console.log(error);
    return false;
  }
}

export async function deleteUser(id) {
  const res = await fetch(`${BASE}/users/${id}`, { method: 'DELETE' });
  if (res.status !== 204) throw new Error('failed');
}
JS
git add -A
git commit -q -m "chore: add the api client"
