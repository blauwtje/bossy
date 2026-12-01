import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const PACKAGE_FILE = 'package.json';
export const README_FILE = 'README.md';
export const PLUGIN_FILE = '.claude-plugin/plugin.json';
export const MARKETPLACE_FILE = '.claude-plugin/marketplace.json';
export const MANIFEST_FILES = [PACKAGE_FILE, PLUGIN_FILE, MARKETPLACE_FILE];

export function readJson(root, file) {
  return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
}
