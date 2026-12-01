const STATUSES = ['PASS', 'FAIL', 'WARN', 'UNRUN'];

export function createReport() {
  const results = [];

  function result(status, name, detail) {
    if (!STATUSES.includes(status)) throw new Error(`unknown status ${status}`);
    results.push({ status, name, detail });
    console.log(`[${status}] ${name}: ${detail}`);
  }

  return {
    result,
    assert(condition, name, details) {
      result(condition ? 'PASS' : 'FAIL', name, condition ? details.pass : details.fail);
    },
    counts() {
      const counts = { PASS: 0, FAIL: 0, WARN: 0, UNRUN: 0 };
      for (const entry of results) counts[entry.status] += 1;
      return counts;
    }
  };
}

export const prefixErrors = (file, messages) => messages.map((message) => `${file}: ${message}`);

export function assertNoProblems(report, problems, inspected, name, pass) {
  if (inspected === 0) {
    report.assert(false, name, { pass, fail: 'inspected nothing' });
    return;
  }
  report.assert(problems.length === 0, name, { pass, fail: problems.join('; ') });
}
