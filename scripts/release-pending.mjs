import fs from 'node:fs';
import path from 'node:path';
import { CHANGELOG_FILE, sectionBody, UNRELEASED_HEADING } from './lib/changelog.mjs';
import { ROOT } from './lib/root.mjs';

const changelog = fs.readFileSync(path.join(ROOT, CHANGELOG_FILE), 'utf8');
console.log(sectionBody(changelog, UNRELEASED_HEADING) ? 'yes' : 'no');
