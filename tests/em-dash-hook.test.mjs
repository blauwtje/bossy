import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dash = String.fromCharCode(0x2014);
const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
const [entry] = config.hooks.PostToolUse;

function run(toolInput, toolName = 'Edit', indent = 0) {
  const input = JSON.stringify({ session_id: 's', hook_event_name: 'PostToolUse', tool_name: toolName, tool_input: toolInput, tool_response: { filePath: toolInput.file_path } }, null, indent);
  return spawnSync('sh', ['-c', entry.hooks[0].command], { input, env: { ...process.env, CLAUDE_PLUGIN_ROOT: root }, encoding: 'utf8' });
}

function fixture(name, content) {
  const file = path.join(tempDir('em dash '), name);
  fs.writeFileSync(file, content);
  return file;
}

test('the hook is a PostToolUse entry on Edit|Write and no PreToolUse entry runs it', () => {
  assert.equal(entry.matcher, 'Edit|Write');
  assert.ok(!JSON.stringify(config.hooks.PreToolUse ?? []).includes('em-dash'));
  assert.doesNotMatch(entry.hooks[0].command, /jq|node|python/);
});

for (const name of ['notes.md', 'code.py']) {
  test(`exit 2 names every em-dash line of ${name} outside git, old ones included`, () => {
    const file = fixture(name, `one\ntwo ${dash} second\nthree\nfour\nfive ${dash} fifth\n`);
    const result = run({ file_path: file, old_string: 'x', new_string: 'y' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, new RegExp(`2:two ${dash} second`));
    assert.match(result.stderr, new RegExp(`5:five ${dash} fifth`));
    assert.doesNotMatch(result.stderr, /one|three|four/);
  });
}

test('a clean file exits 0 with no output', () => {
  const result = run({ file_path: fixture('clean.md', 'a\nb\n') });
  assert.equal(result.status, 0);
  assert.equal(result.stdout + result.stderr, '');
});

test('a binary file holding the em-dash bytes and a NUL exits 0', () => {
  const file = fixture('blob.bin', Buffer.concat([Buffer.from(`a${dash}b`), Buffer.from([0, 1, 2])]));
  assert.equal(run({ file_path: file }).status, 0);
});

test('a missing file exits 0', () => {
  assert.equal(run({ file_path: path.join(tempDir('em dash '), 'gone.md') }).status, 0);
});

test('a Write whose content mentions another file_path reads the real one', () => {
  const file = fixture('written.md', `x ${dash} y\n`);
  const content = 'text "file_path":"/elsewhere" and "tool_input":{"file_path":"/elsewhere"}';
  const result = run({ file_path: file, content }, 'Write');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /1:x /);
  const clean = fixture('clean2.md', 'ok\n');
  assert.equal(run({ file_path: clean, content: `"file_path":"${file}"` }, 'Write').status, 0);
});

test('file_path is found after other keys and in indented JSON', () => {
  const file = fixture('order.md', `x ${dash} y\n`);
  assert.equal(run({ old_string: 'a', new_string: 'b', file_path: file }).status, 2);
  assert.equal(run({ file_path: file, content: 'c' }, 'Write', 2).status, 2);
});

function repo(dirName = 'em dash repo ') {
  const dir = tempDir(dirName);
  const git = (...args) => {
    const r = spawnSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q');
  return { dir, git };
}

test('in git, only the em-dash lines added since HEAD are reported', () => {
  const { dir, git } = repo();
  const file = path.join(dir, 'notes.md');
  fs.writeFileSync(file, `one\ntwo ${dash} old\nthree\n`);
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  fs.writeFileSync(file, `zero ${dash} new\none\ntwo ${dash} old\nthree\nfour ${dash} newer\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /1:zero/);
  assert.match(result.stderr, /5:four/);
  assert.doesNotMatch(result.stderr, /two/);
});

test('in git, an old em-dash line and a clean added line exit 0', () => {
  const { dir, git } = repo();
  const file = path.join(dir, 'notes.md');
  fs.writeFileSync(file, `one ${dash} old\n`);
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  fs.writeFileSync(file, `one ${dash} old\nclean\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 0);
  assert.equal(result.stdout + result.stderr, '');
});

test('an untracked and a gitignored file report every em-dash line', () => {
  const { dir, git } = repo();
  fs.writeFileSync(path.join(dir, '.gitignore'), 'ignored.md\n');
  fs.writeFileSync(path.join(dir, 'base.md'), 'base\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  for (const name of ['untracked.md', 'ignored.md']) {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `old ${dash} line\nplain\n`);
    const result = run({ file_path: file });
    assert.equal(result.status, 2, name);
    assert.match(result.stderr, /1:old /);
  }
});

test('a repo with no commit reports every em-dash line of a staged file', () => {
  const { dir, git } = repo();
  const file = path.join(dir, 'staged.md');
  fs.writeFileSync(file, `a ${dash} one\nb\nc ${dash} two\n`);
  git('add', '.');
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /1:a /);
  assert.match(result.stderr, /3:c /);
});

test('a tracked file named a[1].md in a directory with a space reports only the added line', () => {
  const { dir, git } = repo('em dash sp ');
  const file = path.join(dir, 'a[1].md');
  fs.writeFileSync(file, `old ${dash} line\n`);
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  fs.appendFileSync(file, `++new ${dash} line\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /2:\+\+new/);
  assert.doesNotMatch(result.stderr, new RegExp(`1:old`));
});

function commitFile(git, dir, name, content) {
  fs.writeFileSync(path.join(dir, name), content);
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return path.join(dir, name);
}

test('with diff.interHunkContext=3, merged hunks keep the right line numbers', () => {
  const { dir, git } = repo();
  git('config', 'diff.interHunkContext', '3');
  const file = commitFile(git, dir, 'l.md', 'a\nb\nc\nd\ne\n');
  fs.writeFileSync(file, `a\nb ${dash}\nc\nd ${dash}\ne\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^2:b/m);
  assert.match(result.stderr, /^4:d/m);
  assert.doesNotMatch(result.stderr, /^3:/m);
});

test('a tracked file git treats as binary still reports its added em-dash line', () => {
  const { dir, git } = repo();
  fs.writeFileSync(path.join(dir, '.gitattributes'), 'l.json -diff\n');
  const file = commitFile(git, dir, 'l.json', 'x\n');
  fs.appendFileSync(file, `y ${dash}\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /2:y /);
});

test('a symlink is followed to its target and only the added line is reported', () => {
  const { dir, git } = repo();
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), `old ${dash} line\n`);
  fs.symlinkSync('AGENTS.md', path.join(dir, 'CLAUDE.md'));
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  fs.appendFileSync(path.join(dir, 'CLAUDE.md'), `new ${dash} line\n`);
  const result = run({ file_path: path.join(dir, 'CLAUDE.md') });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /2:new/);
  assert.doesNotMatch(result.stderr, /1:old/);
});

test('a staged rename reports the whole file', () => {
  const { dir, git } = repo();
  commitFile(git, dir, 'old.md', `a ${dash} one\nb\n`);
  git('mv', 'old.md', 'new.md');
  const file = path.join(dir, 'new.md');
  fs.appendFileSync(file, 'c\n');
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /1:a /);
});

test('a file removed from the index with git rm --cached reports only the added line', () => {
  const { dir, git } = repo();
  const file = commitFile(git, dir, 'f.md', `old ${dash} one\nb\n`);
  git('rm', '-q', '--cached', 'f.md');
  fs.appendFileSync(file, `new ${dash} two\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /3:new/);
  assert.doesNotMatch(result.stderr, /1:old/);
});

for (const flag of ['--assume-unchanged', '--skip-worktree']) {
  test(`a file marked ${flag} reports only the added line`, () => {
    const { dir, git } = repo();
    const file = commitFile(git, dir, 'f.md', `old ${dash} one\nb\n`);
    git('update-index', flag, 'f.md');
    fs.appendFileSync(file, `new ${dash} two\n`);
    const result = run({ file_path: file });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /3:new/);
    assert.doesNotMatch(result.stderr, /1:old/);
  });
}

test('an old last line without a final newline is not reported when a clean line follows', () => {
  const { dir, git } = repo();
  const file = commitFile(git, dir, 'f.md', `top\nlast ${dash} old`);
  fs.writeFileSync(file, `top\nlast ${dash} old\nclean appended\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
});

test('an old last line without a final newline stays unreported next to a new em-dash line', () => {
  const { dir, git } = repo();
  const file = commitFile(git, dir, 'f.md', `top\nlast ${dash} old`);
  fs.writeFileSync(file, `top\nlast ${dash} old\nnew ${dash} x\n`);
  const result = run({ file_path: file });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /3:new/);
  assert.doesNotMatch(result.stderr, /1:old|2:last/);
});
