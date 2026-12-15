import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextVersion, parseVersion, sectionBody, UNRELEASED_HEADING } from '../scripts/lib/changelog.mjs';

const SEED = 20261128;
const SAMPLES = 500;
const FIELD_LIMIT = 1000;
const FIRST_MAJOR_NEVER_USED = 7;
const CHANGELOGS = 200;

function seededGenerator(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const below = (random, limit) => Math.floor(random() * limit);

function versions(random, count) {
  return Array.from({ length: count }, () => [below(random, FIELD_LIMIT), below(random, FIELD_LIMIT), below(random, FIELD_LIMIT)]);
}

test('above the numbers used before the restart, the next version is a greater three-field version that resets the lower fields', () => {
  for (const [offset, minor, patch] of versions(seededGenerator(SEED), SAMPLES)) {
    const major = FIRST_MAJOR_NEVER_USED + offset;
    const version = [major, minor, patch].join('.');
    const expected = { major: [major + 1, 0, 0], minor: [major, minor + 1, 0], patch: [major, minor, patch + 1] };
    for (const release of Object.keys(expected)) {
      const next = parseVersion(nextVersion(version, release));
      assert.deepEqual(next, expected[release], `${release} from ${version}`);
      assert.ok(next[0] > major || next[1] > minor || next[2] > patch, `${release} from ${version} is not greater`);
    }
  }
});

test('a version with a fourth field is rejected', () => {
  for (const [major, minor, patch] of versions(seededGenerator(SEED), SAMPLES)) {
    const version = [major, minor, patch, below(seededGenerator(major), FIELD_LIMIT)].join('.');
    assert.throws(() => nextVersion(version, 'patch'), /is not a three-field version/, version);
  }
});

function releaseSections(random) {
  const count = 1 + below(random, 4);
  return Array.from({ length: count }, () => {
    const [major, minor, patch] = versions(random, 1)[0];
    return `## ${major}.${minor}.${patch} - 2026-01-${String(1 + below(random, 28)).padStart(2, '0')}\n\n### Added\n- shipped ${below(random, FIELD_LIMIT)}\n`;
  });
}

test('a changelog without an unreleased heading throws naming it', () => {
  const random = seededGenerator(SEED);
  for (let index = 0; index < CHANGELOGS; index += 1) {
    const text = `# Changelog\n\n${releaseSections(random).join('\n')}`;
    assert.throws(() => sectionBody(text, UNRELEASED_HEADING), (error) => error.message.includes(UNRELEASED_HEADING));
  }
});

test('the unreleased body is the entry lines before the first release section', () => {
  const random = seededGenerator(SEED);
  for (let index = 0; index < CHANGELOGS; index += 1) {
    const entries = Array.from({ length: 1 + below(random, 5) }, () => `- entry ${below(random, FIELD_LIMIT)}`);
    const text = `# Changelog\n\n${UNRELEASED_HEADING}\n\n${entries.join('\n')}\n\n${releaseSections(random).join('\n')}`;
    assert.equal(sectionBody(text, UNRELEASED_HEADING), entries.join('\n'));
  }
});
