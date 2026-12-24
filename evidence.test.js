'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRepo, inspectRepo } = require('./evidence.js');

const now = new Date('2026-01-15T12:00:00.650Z');
const span = '2025-10-17T12:00:00Z..2026-01-15T12:00:00Z';
const name = 'Example/tool';
const url = 'https://github.com/' + name;
const meta = {
  full_name: name, private: false, fork: false, archived: false, description: null,
  stargazers_count: 24, forks_count: 3, license: { spdx_id: 'MIT' }
};
const date = '2025-11-01T10:30:00Z';
const normal = {
  repo: meta,
  readme: { name: 'README.md' },
  commits: [{ html_url: url + '/commit/abc', commit: { committer: { date } } }],
  latest: { tag_name: 'v2', published_at: date, html_url: url + '/releases/tag/v2' },
  merged: { total_count: 2, incomplete_results: false },
  closed: { total_count: 0, incomplete_results: false }
};

// A number represents an HTTP status. The mock never makes a network request.
function fixture(overrides = {}) {
  const calls = [];
  const replies = { ...normal, ...overrides };
  async function fetchImpl(raw, options) {
    const target = new URL(raw);
    assert.equal(target.origin, 'https://api.github.com');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.ok(options.signal);
    calls.push(target);
    const query = target.searchParams.get('q');
    const key = query ? (query.includes('is:pr') ? 'merged' : 'closed')
      : target.pathname.toLowerCase() === '/repos/example/tool' ? 'repo'
      : target.pathname.split('/').pop();
    const reply = replies[key];
    if (reply instanceof Error) throw reply;
    if (typeof reply === 'number') return new Response(null, { status: reply });
    if (reply && reply.httpStatus) {
      return new Response(null, { status: reply.httpStatus, headers: reply.headers });
    }
    return Response.json(reply);
  }
  return { calls, inspect: () => inspectRepo('example/tool', { now, fetchImpl }) };
}

test('parses GitHub repository roots and clone URLs', () => {
  assert.equal(parseRepo('  https://github.com/Example/tool.git/ '), name);
  assert.equal(parseRepo('owner-1/.github'), 'owner-1/.github');
  assert.equal(parseRepo(name), name);
});

test('rejects other origins, credentials, queries, path traversal and nested pages', () => {
  for (const bad of [null, '', 'user', '../repo', 'user/..', 'user/../repo', 'a/b/issues',
    'http://github.com/a/b', 'https://github.com.example.net/a/b', 'https://me@github.com/a/b',
    'a/b?q=1', 'a/b#readme', 'a/%2Ffoo', 'a/b c', '/foo/bar', 'a//b', 'a/.git']) {
    assert.throws(() => parseRepo(bad), /owner\/repo/);
  }
});

test('reports canonical repository metadata and matches 90-day filters to evidence links', async () => {
  const fixtureData = fixture();
  const info = await fixtureData.inspect();
  assert.equal(fixtureData.calls.length, 6);
  assert.equal(info.repo, name);
  assert.equal(info.url, url);
  assert.equal(info.description, '');
  assert.equal(info.stars, 24);
  assert.equal(info.forks, 3);
  assert.equal(info.readme, true);
  assert.equal(info.license, 'MIT');
  assert.equal(info.checkedAt, now.toISOString());
  assert.equal(info.latestRelease.tag, 'v2');
  assert.equal(info.latestCommit.url, url + '/commit/abc');
  assert.equal(info.merged, 2);
  assert.equal(info.closed, 0);
  assert.deepEqual(info.warnings, []);
  const queries = fixtureData.calls.filter(u => u.pathname === '/search/issues')
    .map(u => u.searchParams.get('q'));
  for (const [link, qualifier] of [[info.mergedUrl, 'is:pr is:merged merged:'],
    [info.closedUrl, 'is:issue is:closed closed:']]) {
    assert.equal(new URL(link).searchParams.get('q'), qualifier + span);
    assert.ok(queries.includes('repo:' + name + ' ' + qualifier + span));
  }
});

test('handles an empty public repository without inventing activity', async () => {
  const info = await fixture({ repo: { ...meta, license: null }, readme: 404, commits: 409,
    latest: 404, merged: { total_count: 0, incomplete_results: false } }).inspect();
  assert.equal(info.readme, false);
  assert.equal(info.license, null);
  assert.equal(info.latestCommit, null);
  assert.equal(info.latestRelease, null);
  assert.equal(info.merged, 0);
  assert.deepEqual(info.warnings, []);
});

test('preserves known metrics on rate limits, network errors and incomplete searches', async () => {
  const info = await fixture({ readme: 429, latest: new TypeError('offline'),
    merged: { total_count: 3, incomplete_results: true }, closed: 403 }).inspect();
  assert.equal(info.readme, null);
  assert.equal(info.latestRelease, null);
  assert.equal(info.merged, null);
  assert.equal(info.closed, null);
  assert.equal(info.stars, 24);
  assert.equal(info.warnings.length, 4);
  assert.match(info.warnings.join(' '), /incomplete/);
});

test('does not report unrecognized licenses or invalid event URLs as verified', async () => {
  const info = await fixture({ repo: { ...meta, license: { spdx_id: 'NOASSERTION' } },
    latest: { ...normal.latest, html_url: 'https://example.org/releases' } }).inspect();
  assert.equal(info.license, null);
  assert.equal(info.latestRelease, null);
  assert.equal(info.warnings.length, 1);
});

test('names the reset time when GitHub reports an exhausted rate limit', async () => {
  const reset = '1798089773';
  const instance = fixture({
    repo: { httpStatus: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset } }
  });
  await assert.rejects(instance.inspect(), /rate-limited this request\. Try again after 2026-12-24T05:22:53\.000Z/);
  assert.equal(instance.calls.length, 1);
});

test('stops after a failed or non-public repository lookup', async () => {
  for (const repo of [404, 429, { ...meta, private: true }, { ...meta, stargazers_count: null }]) {
    const instance = fixture({ repo });
    await assert.rejects(instance.inspect());
    assert.equal(instance.calls.length, 1);
  }
});
