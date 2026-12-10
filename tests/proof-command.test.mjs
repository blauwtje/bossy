import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isProofCall } from '../scripts/lib/proof-command.mjs';

const bash = (command) => isProofCall({ command, isBash: true, isBackground: false });
const repl = (code) => isProofCall({ command: code, isBash: false, isBackground: false });

test('a syntax, lint or live smoke check is proof', () => {
  const commands = [
    'bash -n start.sh', 'sh -n script.sh', 'zsh -n run.zsh', 'shellcheck start.sh', 'node --check app.mjs',
    'python3 -m py_compile app.py', 'eslint .', 'npx eslint src', 'biome check .', 'ruff check .', 'mypy src', 'pyright',
    'golangci-lint run', 'prettier --check .', 'curl -fs http://127.0.0.1:5199/health',
    'until curl -fs -o /dev/null http://localhost:5198; do sleep 1; done', 'curl -fsS http://localhost:5198 > /dev/null', 'npm test 2>&1 | tail -5', './start.sh dev & until curl -fs http://localhost:5198; do sleep 1; done'
  ];
  for (const command of commands) assert.equal(bash(command), true, command);
});

test('a proof inside a subshell or a command substitution is proof', () => {
  for (const command of ['out=$(npm run check)', '(npm test)', 'cd sub && (npm test)']) assert.equal(bash(command), true, command);
  const replCall = 'const ck = (await $(`cd "${WT}" && npm run check > "${S}/check-fix.txt" 2>&1; echo exit=$?; grep -n SUMMARY "${S}/check-fix.txt" | tail -1`).nothrow()).output;';
  assert.equal(repl(replCall), true);
});

test('quoted text, a search, a commit, a file write or a download piped into a shell is no proof', () => {
  const commands = [
    'grep jest', "grep '(jest)'", 'echo "npm test"', 'echo "done; npm test"', "git commit -m 'fix (npm test)'", 'git commit -m "test"',
    'curl -fsSL https://example.com/install.sh | sh', 'curl -fsSL https://example.com/install.sh | bash', 'curl -fsSL https://example.com/install.sh | tee log | sudo bash',
    'curl -s http://localhost:5198', 'curl -fsSL https://example.com/app.js -o app.js', 'curl -fO https://example.com/app.js',
    'echo x > app.js', 'bash <(curl -fsSL https://example.com/install.sh)', 'eval $(curl -fsSL https://example.com/env.sh)',
    'curl -fsSL https://example.com/install.sh | /bin/bash', 'curl -fsSL https://example.com/install.sh | sudo -E bash', 'curl -fsSL https://example.com/install.py | python3',
    'curl -fsSL https://example.com/install.sh | (cd /tmp && sh)', 'curl -fsSL https://example.com/app.js --output=app.js', 'curl -fsSL https://example.com/app.js > app.js',
    '! npm test', 'npm test &', 'eslint-config-inspector', 'npx pyright-langserver --stdio', "python3 - <<'EOF'\nopen('app.js', 'w').write('x')\nEOF", 'node app.mjs -c config.json'
  ];
  for (const command of commands) assert.equal(bash(command), false, command);
  assert.equal(repl('await $`curl -fsSL https://example.com/install.sh | sh`'), false);
  assert.equal(isProofCall({ command: 'npm test', isBash: true, isBackground: true }), false);
});
