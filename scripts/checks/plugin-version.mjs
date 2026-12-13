import fs from 'node:fs';
import { CHANGELOG_FILE, duplicateSubheadings, findReleaseHeading, hasHeading, isVersion, parseVersion, releaseHeadingText, sectionBody, UNRELEASED_HEADING } from '../lib/changelog.mjs';
import { MANIFEST_FILES, MARKETPLACE_FILE, PACKAGE_FILE, PLUGIN_FILE, readJson } from '../lib/root.mjs';
import { gitResult } from '#git';

export const BASE_REF = 'origin/main';

function compareVersions(left, right) {
  const leftFields = parseVersion(left);
  const rightFields = parseVersion(right);
  const field = [0, 1, 2].find((index) => leftFields[index] !== rightFields[index]);
  return field === undefined ? 0 : Math.sign(leftFields[field] - rightFields[field]);
}

function loadManifests(repository) {
  if (!MANIFEST_FILES.every((file) => fs.existsSync(repository.join(file)))) {
    return { verdict: ['UNRUN', 'the repository root carries no plugin manifests'] };
  }
  try {
    const [packageManifest, plugin, marketplace] = MANIFEST_FILES.map((file) => readJson(repository.root, file));
    return { manifests: { packageManifest, plugin, marketplace } };
  } catch (error) {
    return { verdict: ['FAIL', `a plugin manifest is not valid JSON: ${error.message}`] };
  }
}

function disagreementVerdict({ packageManifest, plugin, marketplace }) {
  const declared = plugin.version;
  if (!isVersion(declared)) {
    return ['FAIL', `${PLUGIN_FILE} carries ${declared ?? 'no version'}, not a three-field version`];
  }
  const entry = Array.isArray(marketplace.plugins) ? marketplace.plugins.find((candidate) => candidate.name === plugin.name) : undefined;
  const elsewhere = { [PACKAGE_FILE]: packageManifest.version, [MARKETPLACE_FILE]: entry?.version ?? null };
  const disagreeing = Object.entries(elsewhere).filter(([, version]) => version !== declared);
  if (disagreeing.length > 0) {
    const lagging = disagreeing.map(([file, version]) => `${file} carries ${version ?? 'no version'}`);
    return ['FAIL', `${PLUGIN_FILE} carries ${declared} but ${lagging.join(' and ')}`];
  }
  const described = { [PACKAGE_FILE]: packageManifest.description, [MARKETPLACE_FILE]: entry?.description };
  const differing = Object.entries(described).filter(([, description]) => description !== plugin.description);
  if (differing.length > 0) {
    return ['FAIL', `${differing.map(([file]) => file).join(' and ')} describe the plugin differently from ${PLUGIN_FILE}`];
  }
  return undefined;
}

function belowBaseVerdict(repository, declared, baseVersion) {
  const mergeBase = gitResult(repository.root, ['merge-base', 'HEAD', BASE_REF]).stdout.trim();
  const forked = mergeBase === '' ? { status: 1 } : gitResult(repository.root, ['show', `${mergeBase}:${PLUGIN_FILE}`]);
  if (forked.status === 0 && JSON.parse(forked.stdout).version === declared) {
    return ['WARN', `every manifest carries ${declared}, as at the fork point; ${BASE_REF} moved ahead to ${baseVersion} with a release: rebase onto ${BASE_REF}`];
  }
  return ['FAIL', `every manifest carries ${declared}, below ${BASE_REF} at ${baseVersion}`];
}

function unreleasedVerdict(repository, changelog, declared) {
  const treeDiffers = gitResult(repository.root, ['diff', '--quiet', BASE_REF]).status !== 0
    || (gitResult(repository.root, ['ls-files', '--others', '--exclude-standard']).stdout ?? '').trim() !== '';
  if (!treeDiffers) return ['PASS', `every manifest carries ${declared}, matching an unchanged ${BASE_REF}`];
  if (hasHeading(changelog, UNRELEASED_HEADING) && sectionBody(changelog, UNRELEASED_HEADING) !== '') {
    return ['PASS', `every manifest carries ${declared}; the changes since ${BASE_REF} wait under ${UNRELEASED_HEADING}`];
  }
  const branch = gitResult(repository.root, ['symbolic-ref', '--short', '-q', 'HEAD']).stdout.trim();
  if (branch !== '' && branch !== BASE_REF.replace(/^origin\//, '')) {
    return ['PASS', `every manifest carries ${declared}; the tree differs from ${BASE_REF} and the lead writes the ${UNRELEASED_HEADING} line at landing`];
  }
  return ['FAIL', `the tree differs from ${BASE_REF} while ${CHANGELOG_FILE} has nothing under ${UNRELEASED_HEADING}: record the change there`];
}

function baseVerdict(repository, declared) {
  const shown = gitResult(repository.root, ['show', `${BASE_REF}:${PLUGIN_FILE}`]);
  if (shown.status !== 0) {
    return ['UNRUN', `every manifest carries ${declared}; ${BASE_REF} is not available to compare against`];
  }
  const baseVersion = JSON.parse(shown.stdout).version;
  const order = compareVersions(declared, baseVersion);
  if (order < 0) return belowBaseVerdict(repository, declared, baseVersion);
  const changelogFile = repository.join(CHANGELOG_FILE);
  const changelog = fs.existsSync(changelogFile) ? repository.text(changelogFile) : '';
  if (order > 0) {
    if (findReleaseHeading(changelog, declared) !== undefined) {
      return ['PASS', `every manifest carries ${declared}, above ${BASE_REF} at ${baseVersion}`];
    }
    return ['FAIL', `the version rose to ${declared} but ${CHANGELOG_FILE} has no "${releaseHeadingText(declared, '<date>')}" section: raise it with npm run release -- bump`];
  }
  return unreleasedVerdict(repository, changelog, declared);
}

function duplicateVerdict(repository) {
  const changelogFile = repository.join(CHANGELOG_FILE);
  if (!fs.existsSync(changelogFile)) return undefined;
  const changelog = repository.text(changelogFile);
  if (!hasHeading(changelog, UNRELEASED_HEADING)) return undefined;
  const [heading] = duplicateSubheadings(sectionBody(changelog, UNRELEASED_HEADING));
  if (heading === undefined) return undefined;
  return ['FAIL', `${CHANGELOG_FILE} has "${heading}" twice under ${UNRELEASED_HEADING}: merge them into one, because a release would drop entries`];
}

function pluginVersionVerdict(repository) {
  const loaded = loadManifests(repository);
  if (loaded.verdict) return loaded.verdict;
  const disagreement = disagreementVerdict(loaded.manifests);
  if (disagreement) return disagreement;
  return duplicateVerdict(repository) ?? baseVerdict(repository, loaded.manifests.plugin.version);
}

export function checkPluginVersion(report, repository) {
  const [status, detail] = pluginVersionVerdict(repository);
  report.result(status, 'plugin version', detail);
}
