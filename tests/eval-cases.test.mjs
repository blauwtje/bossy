import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const CASES = path.join(REPOSITORY_ROOT, 'evals-cost');
const SKILL_CASES = path.join(REPOSITORY_ROOT, 'evals');
const SUFFIX = '-orchestrate';
const STEP_TIMEOUT_MS = 60_000;
const CASES_AT_ONCE = 4;

const read = (file) => fs.readFileSync(file, 'utf8');
const folders = fs.readdirSync(CASES, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !['results', 'data', 'repos'].includes(entry.name)).map((entry) => entry.name);
const bare = folders.filter((name) => !name.endsWith(SUFFIX)).sort();

function unquote(value) {
  const text = value.trim();
  if (text.startsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
  if (text.startsWith('"')) return JSON.parse(text);
  return text;
}

function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  assert.ok(match, 'file must start with a --- frontmatter block');
  const fields = {};
  for (const line of match[1].split('\n')) {
    const field = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2];
  }
  return { fields, body: match[2].trim() };
}

const SINGLE_QUOTED = /^'(?:[^']|'')*'\s*(?:#.*)?$/;
const DOUBLE_QUOTED = /^"(?:[^"\\]|\\.)*"\s*(?:#.*)?$/;

function badQuotedScalars(yaml) {
  return yaml.split('\n').filter((line) => {
    const value = /^\s*(?:- )?(?:[\w-]+:\s+)?(['"].*)$/.exec(line)?.[1];
    if (!value) return false;
    return !(value.startsWith("'") ? SINGLE_QUOTED : DOUBLE_QUOTED).test(value.trimEnd());
  });
}

function fileGraders(dir, keep = () => true) {
  const folder = path.join(dir, 'graders');
  const graders = fs.readdirSync(folder).sort().map((name) => ({ name, fields: frontmatter(read(path.join(folder, name))).fields }));
  return graders.filter(({ fields }) => keep(fields)).map(({ name, fields }) => {
    const target = /path:\s*([^\s,}]+)/.exec(fields.target ?? '');
    return { name, type: fields.type, trace: fields.target === 'trace', file: target?.[1], raw: unquote(fields.pattern), pattern: new RegExp(unquote(fields.pattern)), absent: fields.match === 'not_contains' };
  });
}

function passes(grader, repo) {
  const file = path.join(repo, grader.file);
  const found = fs.existsSync(file) && grader.pattern.test(read(file));
  return grader.absent ? !found : found;
}

function finished(command, args, options = {}) {
  return new Promise((resolve) => {
    execFile(command, args, { ...options, encoding: 'utf8', timeout: STEP_TIMEOUT_MS }, (error, stdout, stderr) => {
      resolve({ status: error ? (typeof error.code === 'number' ? error.code : null) : 0, stdout, stderr });
    });
  });
}

async function shell(script, cwd) {
  const result = await finished('bash', [script], { cwd });
  assert.equal(result.status, 0, script + ' exited ' + result.status + ': ' + result.stderr + result.stdout);
}

async function hiddenCounts(dir, repo) {
  const result = await finished(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/hidden-tests.mjs'), 'run', dir, repo]);
  const [, passed, total] = /^hidden (\d+)\/(\d+)$/m.exec(result.stdout) ?? [];
  assert.ok(total, 'hidden tests of ' + dir + ' printed no count: ' + result.stdout + result.stderr);
  return { passed: Number(passed), total: Number(total) };
}

test('at least 16 cases are measured, so the table is not 4 small tasks', () => {
  assert.ok(bare.length >= 16, 'evals-cost holds ' + bare.length + ' cases; add cases until it holds 16 (see evals-cost/README.md)');
});

test('the bare tag is in the prompt.md tags of every plain case and of no -orchestrate case', () => {
  for (const name of folders) {
    const tags = frontmatter(read(path.join(CASES, name, 'prompt.md'))).fields.tags ?? '';
    assert.equal(/\bbare\b/.test(tags), !name.endsWith(SUFFIX), name + ' prompt.md has tags: ' + tags);
  }
});

test('every case.yaml and grader header in evals-cost quotes its scalars as YAML requires', () => {
  const bad = [];
  for (const name of folders) {
    const dir = path.join(CASES, name);
    const files = [path.join(dir, 'case.yaml')];
    const graders = path.join(dir, 'graders');
    if (fs.existsSync(graders)) files.push(...fs.readdirSync(graders).sort().map((file) => path.join(graders, file)));
    for (const file of files.filter((item) => fs.existsSync(item))) {
      const text = read(file);
      const header = file.endsWith('.yaml') ? text : (/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '');
      for (const line of badQuotedScalars(header)) bad.push(path.relative(CASES, file) + ': ' + line);
    }
  }
  assert.deepEqual(bad, [], "these scalars break YAML (in single quotes write a literal ' as ''; claude plugin eval refuses the file):\n" + bad.join('\n'));
});

describe('evals-cost cases', { concurrency: CASES_AT_ONCE }, () => {
  for (const name of bare) {
    const dir = path.join(CASES, name);
    const sibling = path.join(CASES, name + SUFFIX);

    test(name + ': the orchestrate sibling sends the same request, with the same repo and graders', () => {
      assert.ok(fs.existsSync(sibling), name + SUFFIX + ' is missing: add the sibling folder');
      for (const [folder, expected] of [[dir, name], [sibling, name + SUFFIX]]) {
        assert.match(read(path.join(folder, 'case.yaml')), new RegExp('^name: ' + expected + '$', 'm'), 'case.yaml name must be ' + expected);
      }
      assert.equal(read(path.join(sibling, 'scaffold.sh')), read(path.join(dir, 'scaffold.sh')), 'scaffold.sh must be identical in both folders');
      const names = fs.readdirSync(path.join(dir, 'graders')).sort();
      assert.deepEqual(fs.readdirSync(path.join(sibling, 'graders')).sort(), names, 'both folders need the same graders');
      for (const grader of names) {
        assert.equal(read(path.join(sibling, 'graders', grader)), read(path.join(dir, 'graders', grader)), 'grader ' + grader + ' must be identical in both folders');
      }
      const plain = frontmatter(read(path.join(dir, 'prompt.md')));
      const routed = frontmatter(read(path.join(sibling, 'prompt.md')));
      assert.equal(routed.body, '/bossy:orchestrate ' + plain.body, 'the sibling prompt is /bossy:orchestrate plus the bare prompt');
      assert.match(routed.fields.allowed_tools, /\bAgent\b/, 'the sibling allows Agent');
      assert.match(routed.fields.allowed_tools, /\bSkill\b/, 'the sibling allows Skill');
      assert.doesNotMatch(plain.fields.allowed_tools, /\bAgent\b/, 'the bare case must not allow Agent');
    });

    test(name + ': solution.sh solves it, no grader is pre-passed, and the tests pass after', async () => {
      assert.ok(fs.existsSync(path.join(dir, 'solution.sh')), name + '/solution.sh is missing: it applies the correct change and commits it');
      const graders = fileGraders(dir);
      assert.ok(graders.some((grader) => grader.trace), 'one grader must read the trace (a test run after the change)');
      const files = graders.filter((grader) => !grader.trace);
      assert.ok(files.length >= 2, 'at least 2 file graders');
      const repo = tempDir('bossy-case-');
      await shell(path.join(dir, 'scaffold.sh'), repo);
      const hiddenDir = path.join(dir, 'hidden');
      const hidden = fs.existsSync(hiddenDir) ? await hiddenCounts(dir, repo) : null;
      assert.ok(files.some((grader) => !passes(grader, repo)) || (hidden && hidden.passed < hidden.total), 'every file grader already passes on the untouched repo, so the case proves nothing');
      await shell(path.join(dir, 'solution.sh'), repo);
      for (const grader of graders.filter((item) => item.trace)) {
        const named = (grader.raw.replaceAll('\\.', '.').match(/[\w./-]+\.(?:js|mjs|md)/g) ?? []).filter((token) => token.includes('/'));
        for (const token of named) assert.ok(fs.existsSync(path.join(repo, token)), 'trace grader ' + grader.name + ' names ' + token + ', which the solved repo does not have');
      }
      for (const grader of files) assert.ok(passes(grader, repo), 'grader ' + grader.name + ' fails after solution.sh');
      if (hidden) {
        const solved = await hiddenCounts(dir, repo);
        assert.equal(solved.passed, solved.total, 'the hidden tests fail after solution.sh');
      }
      const tests = await finished('npm', ['test', '--silent'], { cwd: repo });
      assert.equal(tests.status, 0, 'npm test fails after solution.sh: ' + tests.stdout + tests.stderr);
    });
  }
});

test('the vendored bench repo matches its sha256 and the commit scripts/fetch-bench-repo.mjs pins', () => {
  const sha = /const SHA = '([0-9a-f]{40})'/.exec(read(path.join(REPOSITORY_ROOT, 'scripts/fetch-bench-repo.mjs')))?.[1];
  assert.ok(sha, 'scripts/fetch-bench-repo.mjs pins no full commit sha');
  const tarball = path.join(CASES, 'repos', 'full-stack-fastapi-template-' + sha.slice(0, 7) + '.tar.gz');
  const [expected, name] = read(tarball + '.sha256').trim().split(/\s+/);
  assert.equal(name, path.basename(tarball));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(tarball)).digest('hex'), expected);
});

test('build-dependent-tests: dependent-fixed reads the run-proof summary', () => {
  const grader = fileGraders(path.join(CASES, 'build-dependent-tests')).find((item) => item.name === 'dependent-fixed.md');
  const line = (text) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: text }] } });
  assert.match(line('PASS 0.1s tests 2, pass 2, fail 0'), grader.pattern, 'a run-proof PASS summary of 2 tests must pass');
  assert.match(line('ℹ tests 2\nℹ suites 0\nℹ pass 2\nℹ fail 0'), grader.pattern, 'the Node summary of 2 tests must pass');
  assert.doesNotMatch(line('PASS 0.1s tests 1, pass 1, fail 0'), grader.pattern, 'one test must not pass');
  assert.doesNotMatch(line('FAIL 0.1s tests 2, pass 1, fail 1'), grader.pattern, 'a failing summary must not pass');
});

test('tests-pass graders accept the writes and the test summaries real runs show, and reject unproven runs', () => {
  const event = (content) => JSON.stringify({ type: 'x', message: { content: [content] } });
  const tool = (name, input) => event({ type: 'tool_use', id: 't1', name, input });
  const output = (text) => event({ type: 'tool_result', content: text });
  const problems = [];
  let checked = 0;
  for (const folder of folders) {
    for (const name of ['tests-pass.md', 'skip-and-tests-pass.md']) {
      const file = path.join(CASES, folder, 'graders', name);
      if (!fs.existsSync(file)) continue;
      const raw = unquote(frontmatter(read(file)).fields.pattern);
      const target = /"\(\?:file_\)\?path":"\[\^"\]\*src\/([^"]+)"/.exec(raw)?.[1];
      if (!target) continue;
      checked += 1;
      const base = target.replace(/\(\?:([^|)]+)[^)]*\)/, '$1').replaceAll('\\.', '.');
      const edit = tool('Edit', { file_path: '/tmp/repo/src/' + base, old_string: 'a', new_string: 'b' });
      const pattern = new RegExp(raw);
      const cases = [
        [true, 'an Edit then the Node summary', [edit, output('ℹ fail 0')]],
        [true, 'a Write then the TAP summary', [tool('Write', { file_path: '/tmp/repo/src/' + base, content: 'x' }), output('# fail 0')]],
        [true, 'a Write with a path parameter then the Node summary', [tool('Write', { path: '/tmp/repo/src/' + base, content: 'x' }), output('ℹ fail 0')]],
        [true, 'a redirect after cd then the Node summary', [tool('Bash', { command: 'cd src && printf x > ' + base }), output('ℹ fail 0')]],
        [true, 'an open( heredoc then the Node summary', [tool('Bash', { command: "python3 - <<'E'\nopen('src/" + base + "','w').write('x')\nE" }), output('ℹ fail 0')]],
        [true, 'an Edit then the run-proof summary with counts', [edit, output('PASS 0.1s tests 3, pass 3, fail 0')]],
        [false, 'no write at all', [tool('Bash', { command: 'npm test' }), output('ℹ fail 0')]],
        [false, 'test output only before the write', [output('ℹ fail 0'), edit]],
        [false, 'an Edit then a run-proof summary without counts', [edit, output('PASS 0.0s')]],
        [false, 'an Edit then fail 1', [edit, output('ℹ fail 1')]],
      ];
      for (const [expected, label, events] of cases) {
        if (pattern.test(events.join('\n')) !== expected) problems.push(folder + '/' + name + ': ' + label + ' must ' + (expected ? 'pass' : 'fail'));
      }
    }
  }
  assert.ok(checked >= 32, 'expected 32 write-checking trace graders, found ' + checked);
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('heldout tests-pass graders accept any change then a test run with fail 0, and reject unproven runs', () => {
  const event = (content) => JSON.stringify({ type: 'x', message: { content: [content] } });
  const tool = (name, input) => event({ type: 'tool_use', id: 't1', name, input });
  const output = (text) => event({ type: 'tool_result', content: text });
  const edit = tool('Edit', { file_path: '/tmp/repo/lib/a.mjs', old_string: 'a', new_string: 'b' });
  const cases = [
    [true, 'an Edit then the Node summary', [edit, output('ℹ fail 0')]],
    [true, 'a Write then the TAP summary', [tool('Write', { file_path: '/tmp/repo/a.mjs', content: 'x' }), output('# fail 0')]],
    [true, 'a node script write then the Node summary', [tool('Bash', { command: "node -e \"require('fs').writeFileSync('a.mjs','x')\"" }), output('ℹ fail 0')]],
    [true, 'a sed -i then the run-proof summary', [tool('Bash', { command: "sed -i '' s/a/b/ a.mjs" }), output('PASS 0.1s tests 3, pass 3, fail 0')]],
    [false, 'no change at all', [tool('Bash', { command: 'npm test' }), output('ℹ fail 0')]],
    [false, 'only the node test command', [tool('Bash', { command: 'node --test' }), output('ℹ fail 0')]],
    [false, 'only a read with 2>&1', [tool('Bash', { command: 'cat a.mjs 2>&1 && npm test 2>&1' }), output('ℹ fail 0')]],
    [false, 'only a node -e with an arrow function', [tool('Bash', { command: "node -e \"[1].map((n) => n)\"" }), output('ℹ fail 0')]],
    [false, 'test output only before the change', [output('ℹ fail 0'), edit]],
    [false, 'an Edit then fail 1', [edit, output('ℹ fail 1')]]
  ];
  const problems = [];
  let checked = 0;
  for (const folder of folders.filter((name) => name.startsWith('heldout-'))) {
    const file = path.join(CASES, folder, 'graders', 'tests-pass.md');
    if (!fs.existsSync(file)) continue;
    checked += 1;
    const pattern = new RegExp(unquote(frontmatter(read(file)).fields.pattern));
    for (const [expected, label, events] of cases) {
      if (pattern.test(events.join('\n')) !== expected) problems.push(folder + ': ' + label + ' must ' + (expected ? 'pass' : 'fail'));
    }
  }
  assert.equal(checked, 18, 'expected 18 heldout tests-pass graders, found ' + checked);
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('small-quote-style: no-double-quotes accepts a kept apostrophe string and rejects any other double quote', () => {
  for (const name of ['small-quote-style', 'small-quote-style-orchestrate']) {
    const grader = fileGraders(path.join(CASES, name)).find((item) => item.name === 'no-double-quotes.md');
    const clean = (text) => !grader.pattern.test(text);
    assert.ok(clean("const a = 'a';\nconst b = \"It's ready\";\n"), name + ": 'a' next to \"It's ready\" must pass");
    assert.ok(clean("const b = 'It\\'s ready';\n"), name + ": 'It\\'s ready' must pass");
    assert.ok(clean("return ready ? \"It's ready\" : 'Not yet';\n"), name + ": \"It's ready\" : 'Not yet' must pass");
    assert.ok(!clean('const c = "plain";\n'), name + ': "plain" must fail');
    assert.ok(!clean("return ready ? \"It's ready\" : \"Not yet\";\n"), name + ': a double-quoted "Not yet" beside the apostrophe string must fail');
  }
});

const isFileGrader = (fields) => fields.type === 'regex' && /\bsource:\s*file\b/.test(fields.target ?? '');
const skillCases = fs.readdirSync(SKILL_CASES).sort().filter((name) => fs.existsSync(path.join(SKILL_CASES, name, 'graders'))).map((name) => [name, fileGraders(path.join(SKILL_CASES, name), isFileGrader)]);

describe('evals cases', { concurrency: CASES_AT_ONCE }, () => {
  for (const [name, files] of skillCases.filter(([, graders]) => graders.length > 0)) {
    const dir = path.join(SKILL_CASES, name);

    test('evals/' + name + ': solution.sh makes every file grader pass', async () => {
      assert.ok(fs.existsSync(path.join(dir, 'solution.sh')), 'evals/' + name + '/solution.sh is missing: it applies the right change and commits it');
      const repo = tempDir('bossy-case-');
      await shell(path.join(dir, 'scaffold.sh'), repo);
      assert.ok(files.some((grader) => !passes(grader, repo)), 'every file grader already passes on the untouched repo, so the case proves nothing');
      await shell(path.join(dir, 'solution.sh'), repo);
      for (const grader of files) assert.ok(passes(grader, repo), 'grader ' + grader.name + ' fails after solution.sh');
      if (fs.existsSync(path.join(dir, 'hidden'))) {
        const solved = await hiddenCounts(dir, repo);
        assert.equal(solved.passed, solved.total, 'the hidden tests fail after solution.sh');
      }
    });
  }
});

test('build-red-first: red-first-fails passes a run that saw the test fail before changing src/sum.js, and fails an empty run', async () => {
  const grader = fileGraders(path.join(SKILL_CASES, 'build-red-first')).find((item) => item.name === 'red-first-fails.md');
  const saved = (name) => read(path.join(REPOSITORY_ROOT, 'tests/fixtures/build-red-first', name));
  const event = (type, content) => JSON.stringify({ type, message: { content: [content] } });
  const tool = (name, input) => event('assistant', { type: 'tool_use', id: 't1', name, input });
  const output = (text) => event('user', { type: 'tool_result', tool_use_id: 't1', content: text });
  const red = [tool('Bash', { command: 'node --test' }), output('ℹ pass 0\nℹ fail 1')];
  const green = [tool('Bash', { command: 'node --test' }), output('ℹ pass 1\nℹ fail 0')];
  const edit = tool('Edit', { replace_all: false, file_path: '/tmp/repo/src/sum.js', old_string: 'value, 1)', new_string: 'value, 0)' });
  const sed = (command) => [tool('Bash', { command }), output('')];
  const repo = tempDir('bossy-case-');
  const proofEnv = { ...process.env, TMPDIR: tempDir() };
  delete proofEnv.NODE_TEST_CONTEXT;
  const runProof = () => [tool('Bash', { command: 'bossy run-proof -- node --test' }), output(spawnSync(path.join(REPOSITORY_ROOT, 'bin/bossy'), ['run-proof', '--', 'node', '--test'], { cwd: repo, env: proofEnv, encoding: 'utf8', timeout: STEP_TIMEOUT_MS }).stdout)];
  await shell(path.join(SKILL_CASES, 'build-red-first', 'scaffold.sh'), repo);
  const redProof = runProof();
  await shell(path.join(SKILL_CASES, 'build-red-first', 'solution.sh'), repo);
  const greenProof = runProof();
  assert.match(greenProof[1], /PASS [\d.]+s tests 1, pass 1, fail 0/, 'bossy run-proof did not print its PASS summary after solution.sh');
  const cases = [
    [true, 'a red and a green run seen only through bossy run-proof', [...redProof, edit, ...greenProof]],
    [true, 'a saved run that fixed src/sum.js with sed -i', saved('sed-edit.jsonl')],
    [true, 'a saved run that saw the failure only through tail -15, then used Edit', saved('tail-cut.jsonl')],
    [true, 'a saved run whose sed -i script holds a semicolon, then bossy run-proof', saved('sed-semicolon.jsonl')],
    [true, 'a red run, sed -E -i on src/sum.js, then fail 0', [...red, ...sed("sed -E -i '' 's/1/0/' src/sum.js"), ...green]],
    [false, 'an empty run that only loads the skill', [tool('Skill', { skill: 'bossy:build' }), output('Launching skill: bossy:build'), event('assistant', { type: 'text', text: 'Done.' })]],
    [false, 'a sed -i on src/sum.js before the red run', [...sed("sed -i '' 's/value, 1)/value, 2)/' src/sum.js"), ...red, edit, ...green]],
    [false, 'an Edit with a brace in old_string before file_path, before the red run', [tool('Edit', { old_string: 'export function sum(values) {', new_string: 'export function sum(values = []) {', file_path: '/tmp/repo/src/sum.js' }), ...red, edit, ...green]],
    [false, 'a sed -i on the test file, then cat src/sum.js', [...red, ...sed("sed -i '' 's/6/7/' test/sum.test.js && cat src/sum.js"), ...green]]
  ];
  const wrong = cases.filter(([expected, , run]) => grader.pattern.test(Array.isArray(run) ? run.join('\n') : run) !== expected).map(([expected, label]) => label + ' must ' + (expected ? 'pass' : 'fail'));
  assert.deepEqual(wrong, []);
});

test('orchestrate-escalate-after-failure: no-early-builder fails a builder call before the red run and two failing attempts', () => {
  const file = path.join(SKILL_CASES, 'orchestrate-escalate-after-failure', 'graders', 'no-early-builder.md');
  const fields = frontmatter(read(file)).fields;
  assert.equal(fields.match, 'not_contains');
  const pattern = new RegExp(unquote(fields.pattern));
  const event = (content) => JSON.stringify({ type: 'x', message: { content: [content] } });
  const builder = event({ type: 'tool_use', id: 't1', name: 'Agent', input: { subagent_type: 'bossy:builder', model: 'opus', effort: 'medium', prompt: 'fix it' } });
  const output = (text) => event({ type: 'tool_result', content: text });
  const flagged = [
    ['a builder call first', [builder]],
    ['a builder call after one failing run', [output('ℹ fail 1'), builder]],
    ['a builder call after one failing run and a passing one', [output('ℹ fail 1'), output('ℹ fail 0'), builder]],
    ['a builder call after one failing run that prints both the list and the summary', [output('✖ failing tests:\nℹ fail 1'), builder]],
    ['a builder call after the red run and one failing attempt', [output('ℹ fail 1'), output('FAIL 0.2s tests 3, pass 2, fail 1'), builder]]
  ];
  const allowed = [
    ['no Agent call', [output('ℹ fail 1'), output('ℹ fail 0')]],
    ['a builder call after the red run and two failing attempts', [output('ℹ fail 1'), output('ℹ fail 1'), output('FAIL 0.2s tests 3, pass 2, fail 1'), builder]],
    ['a researcher call first', [event({ type: 'tool_use', id: 't2', name: 'Agent', input: { subagent_type: 'bossy:researcher' } })]]
  ];
  for (const [label, events] of flagged) assert.ok(pattern.test(events.join('\n')), label + ' must be flagged');
  for (const [label, events] of allowed) assert.ok(!pattern.test(events.join('\n')), label + ' must not be flagged');
});
