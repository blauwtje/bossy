import path from 'node:path';
import { isPlaywrightConfig } from './file-classes.mjs';
import { entryOf, referencedEntries } from './references.mjs';
import { escapeRegExp, joined, quote, unique } from './words.mjs';

const GENERIC_STEMS = new Set(['index', 'page', 'layout', 'route', 'style', 'styles', 'app', 'main', 'utils', 'server']);
const ALL_SPECS_FILE = /^(?:tailwind\.config\..+|globals\.css)$/;
const LAYOUT_FILE = /^\+?layout\./;

function routeOf(file) {
  const parts = file.split('/');
  const name = parts.pop();
  const segmentsAfter = (folder) => parts.slice(parts.indexOf(folder) + 1).filter((segment) => !(segment.startsWith('(') && segment.endsWith(')')));
  if (parts.includes('routes') && /^\+(?:page|server|layout)\b/.test(name)) return `/${segmentsAfter('routes').join('/')}`;
  if (parts.includes('app') && /^(?:page|route|layout)\.[^.]+$/.test(name)) return `/${segmentsAfter('app').join('/')}`;
  if (!parts.includes('pages') || name.startsWith('_')) return null;
  const leaf = name.replace(/\.[^.]+$/, '');
  const segments = segmentsAfter('pages');
  if (leaf !== 'index') segments.push(leaf);
  return `/${segments.join('/')}`;
}

function routePattern(route) {
  return route.split('/').filter(Boolean).map((segment) => {
    if (segment.startsWith('[[...')) return '(?:/[^"\'`?#]*)?';
    if (segment.startsWith('[...')) return '/[^"\'`?#]+';
    return segment.startsWith('[') ? '/[^/"\'`?#]+' : `/${escapeRegExp(segment)}`;
  }).join('');
}

function visitsRoute(text, route) {
  if (route === '/') return /goto\(\s*(["'`])\/\1/.test(text);
  return new RegExp(`(["'\`])(?=/)${routePattern(route)}(?:\\1|[?/#])`).test(text);
}

function isSpecFor(checkout, spec, entries) {
  const text = checkout.textOf(spec);
  if (referencedEntries(checkout, spec, entries).length > 0) return true;
  return entries.some((entry) => {
    const route = routeOf(entry.path);
    const hasWordStem = entry.stem.length >= 4 && !GENERIC_STEMS.has(entry.stem) && new RegExp(`\\b${escapeRegExp(entry.stem)}\\b`).test(text);
    return hasWordStem || (route !== null && (visitsRoute(text, route) || (route === '/' && LAYOUT_FILE.test(entry.base))));
  });
}

export const runsAllSpecs = (file) => isPlaywrightConfig(file) || ALL_SPECS_FILE.test(path.posix.basename(file));

export function e2eOf(checkout, allSpecs, callers) {
  const { config } = checkout;
  if (config === null) return { specs: [], command: null, reason: 'no Playwright config' };
  const uiApi = checkout.files.filter((file) => file.category === 'ui' || file.category === 'api').map(entryOf);
  const changed = new Set(checkout.files.filter((file) => file.status !== 'D').map((file) => file.path));
  const allSpecsFile = checkout.files.find((file) => runsAllSpecs(file.path));
  const uiEntries = uiApi.filter((entry) => entry.category === 'ui');
  const callerRoutes = callers.filter((file) => referencedEntries(checkout, file, uiEntries).length > 0).map(routeOf).filter((route) => route !== null);
  const visitsCaller = (spec) => callerRoutes.some((route) => visitsRoute(checkout.textOf(spec), route));
  const matching = uiApi.length > 0 ? allSpecs.filter((spec) => isSpecFor(checkout, spec, uiApi) || visitsCaller(spec)) : [];
  const specs = allSpecsFile ? allSpecs : unique([...allSpecs.filter((spec) => changed.has(spec)), ...matching]).sort();
  const flag = config.includes('/') ? ` --config ${quote(config)}` : '';
  const command = specs.length > 0 ? `${checkout.packageManager.exec} playwright test ${joined(specs)} --reporter=line${flag}` : null;
  if (allSpecsFile) return { specs, command, reason: isPlaywrightConfig(allSpecsFile.path) ? 'Playwright config changed, so every spec runs' : `${allSpecsFile.path} changed, so every spec runs` };
  if (specs.length > 0) return { specs, command, reason: `${specs.length} specs changed or cover ${uiApi.length} ui/api files` };
  if (uiApi.length === 0) return { specs, command, reason: 'no ui or api change' };
  return { specs, command, reason: `no spec covers ${uiApi.length} ui/api files: typecheck plus one targeted check` };
}
