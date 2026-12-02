/**
 * Jest reporter that writes a log file for every local test run.
 *
 *   logs/test-runs/<timestamp>_PASS|FAIL.log  full report for that run
 *   logs/test-runs/latest.log                 copy of the most recent run
 *   logs/test-runs/history.log                one summary line per run
 *
 * Runs next to Jest's default reporter (see "reporters" in package.json).
 * Options: { outputDir = "logs/test-runs", keep = 50 } — older run files are pruned.
 * The logs directory is gitignored.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ANSI = /\u001b\[[0-9;]*m/g;
const strip = (s) => (s || '').replace(ANSI, '');

function git(cmd, cwd) {
  try {
    return execSync(`git ${cmd}`, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

function stamp(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

class JestRunLogger {
  constructor(globalConfig, options = {}) {
    this.rootDir = globalConfig.rootDir;
    this.outputDir = path.resolve(this.rootDir, options.outputDir || 'logs/test-runs');
    this.keep = Number.isInteger(options.keep) ? options.keep : 50;
    this.watch = Boolean(globalConfig.watch || globalConfig.watchAll);
  }

  onRunComplete(_contexts, results) {
    try {
      this.write(results);
    } catch (err) {
      // Never fail or disrupt a test run because logging failed.
      process.stderr.write(`[jestRunLogger] could not write test log: ${err.message}\n`);
    }
  }

  write(results) {
    const started = new Date(results.startTime);
    const durationS = ((Date.now() - results.startTime) / 1000).toFixed(1);
    // Not results.success: Jest only sets it after reporters' onRunComplete has run.
    const failed =
      results.numFailedTests > 0 ||
      results.numFailedTestSuites > 0 ||
      results.numRuntimeErrorTestSuites > 0 ||
      Boolean(results.snapshot && results.snapshot.failure);
    const status = failed ? 'FAIL' : 'PASS';
    const branch = git('rev-parse --abbrev-ref HEAD', this.rootDir);
    const commit = git('rev-parse --short HEAD', this.rootDir);
    const dirty = git('status --porcelain', this.rootDir) ? ' (uncommitted changes)' : '';
    const args = process.argv.slice(2).join(' ');

    const totals =
      `suites ${results.numPassedTestSuites}/${results.numTotalTestSuites} passed` +
      (results.numFailedTestSuites ? `, ${results.numFailedTestSuites} failed` : '') +
      ` | tests ${results.numPassedTests}/${results.numTotalTests} passed` +
      (results.numFailedTests ? `, ${results.numFailedTests} failed` : '') +
      (results.numPendingTests ? `, ${results.numPendingTests} skipped` : '');

    const lines = [
      `Test run: ${status}`,
      `Started:  ${started.toString()}`,
      `Duration: ${durationS}s`,
      `Git:      ${branch}@${commit}${dirty}`,
      `Command:  jest ${args}${this.watch ? ' [watch mode]' : ''}`,
      `Totals:   ${totals}`,
      '',
      'Suites:',
    ];

    const suites = [...results.testResults].sort((a, b) => a.testFilePath.localeCompare(b.testFilePath));
    for (const s of suites) {
      const rel = path.relative(this.rootDir, s.testFilePath);
      const failed = s.numFailingTests > 0 || s.testExecError;
      const secs = s.perfStats && s.perfStats.runtime != null ? `${(s.perfStats.runtime / 1000).toFixed(1)}s` : '';
      lines.push(`  ${failed ? 'FAIL' : 'PASS'}  ${rel}  (${s.numPassingTests} passed, ${s.numFailingTests} failed${s.numPendingTests ? `, ${s.numPendingTests} skipped` : ''}) ${secs}`);
    }

    const failures = suites.filter((s) => s.numFailingTests > 0 || s.testExecError);
    if (failures.length) {
      lines.push('', 'Failures:');
      for (const s of failures) {
        lines.push('', `── ${path.relative(this.rootDir, s.testFilePath)}`);
        if (s.testExecError) lines.push(strip(s.testExecError.message || String(s.testExecError)));
        for (const t of s.testResults.filter((t) => t.status === 'failed')) {
          lines.push(`  ✕ ${t.fullName}`);
          for (const m of t.failureMessages) lines.push(strip(m).replace(/^/gm, '      '));
        }
      }
    }

    fs.mkdirSync(this.outputDir, { recursive: true });
    const body = lines.join('\n') + '\n';
    const file = `${stamp(started)}_${status}.log`;
    fs.writeFileSync(path.join(this.outputDir, file), body);
    fs.writeFileSync(path.join(this.outputDir, 'latest.log'), body);
    fs.appendFileSync(
      path.join(this.outputDir, 'history.log'),
      `${stamp(started)}  ${status}  ${durationS}s  ${totals}  ${branch}@${commit}${dirty ? '*' : ''}  jest ${args}\n`
    );
    this.prune();
  }

  prune() {
    const runs = fs
      .readdirSync(this.outputDir)
      .filter((f) => /_(PASS|FAIL)\.log$/.test(f))
      .sort();
    for (const f of runs.slice(0, Math.max(0, runs.length - this.keep))) {
      fs.unlinkSync(path.join(this.outputDir, f));
    }
  }
}

module.exports = JestRunLogger;
