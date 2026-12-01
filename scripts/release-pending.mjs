import { readChangelog, sectionBody, UNRELEASED_HEADING } from './lib/changelog.mjs';
import { ROOT } from './lib/root.mjs';

const changelog = readChangelog(ROOT);
console.log(sectionBody(changelog, UNRELEASED_HEADING) ? 'yes' : 'no');
