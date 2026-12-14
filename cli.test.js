'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { main, markdown } = require('./cli.js');

const repo = 'demo/sample';
const url = 'https://github.com/' + repo;
const snapshot = {
  repo, url, description: 'Simple example', checkedAt: '2026-10-01T00:00:00.000Z',
  stars: 0, forks: 1, readme: true, archived: false, fork: false, license: 'MIT',
  latestCommit: { date: '2026-09-03T00:00:00Z', url: url + '/commit/ab123' },
  latestRelease: null, merged: 0, closed: null, warnings: ['Closed issues could not be checked.'],
  mergedUrl: url + '/pulls?q=is%3Apr%20is%3Amerged', closedUrl: url + '/issues?q=is%3Aissue'
};

async function run(args, inspectRepo = async () => snapshot) {
  const out = [], err = [];
  const status = await main(args, { inspectRepo }, { log: t => out.push(t), error: t => err.push(t) });
  return { status, out: out.join('\n'), err: err.join('\n') };
}

test('help and invalid arguments make no network calls', async () => {
  let calls = 0;
  const inspect = () => { calls++; };
  assert.equal((await run(['--help'], inspect)).status, 0);
  for (const args of [[], ['--json'], ['--bad'], [repo, repo], [repo, '--json', '--json']]) {
    const r = await run(args, inspect);
    assert.equal(r.status, 2);
    assert.match(r.err, /Usage/);
    assert.equal(r.out, '');
  }
  assert.equal(calls, 0);
});

test('JSON contains the unmodified evidence object', async () => {
  const r = await run([url, '--json'], async input => { assert.equal(input, url); return snapshot; });
  assert.equal(r.status, 0);
  assert.equal(r.err, '');
  assert.deepEqual(JSON.parse(r.out), snapshot);
});

test('Markdown gives sources and separates zero, unknown and warnings', async () => {
  const r = await run([repo]);
  assert.equal(r.status, 0);
  assert.ok(r.out.includes(snapshot.mergedUrl + ') — 0'));
  assert.ok(r.out.includes(snapshot.closedUrl + ') — Unknown'));
  assert.ok(r.out.includes(snapshot.latestCommit.url));
  assert.ok(r.out.includes(snapshot.warnings[0]));
  assert.match(r.out, /whole repository/);
});

test('untrusted text stays inside code spans and URLs stay on GitHub', () => {
  const text = markdown({ ...snapshot, description: '\x1b[31m\n# title `a` <img src=x>',
    latestCommit: { url: 'https://example.org/abc', date: '2026-09-03' },
    closedUrl: 'javascript:bad', latestRelease: { url: url + '/releases/tag/x)in(', tag: 'x)in(', date: 'today' } });
  assert.doesNotMatch(text, /example\.org|javascript:|\x1b|\n# title/);
  assert.ok(text.includes('`` [31m # title `a` <img src=x> ``'));
  assert.ok(text.includes('releases/tag/x%29in%28'));
  assert.throws(() => markdown({ ...snapshot, repo: 'bad/../../name' }));
});

test('inspection errors leave stdout empty', async () => {
  const r = await run(['bad'], async () => { throw new Error('Bad input'); });
  assert.equal(r.status, 1);
  assert.match(r.err, /Bad input/);
  assert.equal(r.out, '');
});
