/* Shared by the static page and Node. No credentials or third-party services. */
(function (root) {
  'use strict';

  function parseRepo(input) {
    const raw = typeof input === 'string' ? input.trim() : '';
    const match = /^(?:https:\/\/github\.com\/)?([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([a-z0-9._-]+)\/?$/i.exec(raw);
    const name = match?.[2].replace(/\.git$/i, '');
    if (!name || name.length > 100 || /^\.+$/.test(name) || match[1].includes('--')) {
      throw new Error('Enter owner/repo or https://github.com/owner/repo.');
    }
    return match[1] + '/' + name;
  }

  function count(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid count.');
    return value;
  }

  function event(item, timestamp, base) {
    const url = item?.html_url;
    if (typeof url !== 'string' || !url.startsWith(base + '/') ||
        typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) {
      throw new Error('Invalid GitHub event.');
    }
    return { url, date: new Date(timestamp).toISOString() };
  }

  async function inspectRepo(input, { fetchImpl = globalThis.fetch, now = new Date() } = {}) {
    const requested = parseRepo(input);
    const checkedAt = now.toISOString();
    const start = new Date(now.getTime() - 90 * 86400000).toISOString();
    const range = [start, checkedAt].map(t => t.slice(0, 19) + 'Z').join('..');

    async function get(path, missingStatus) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetchImpl('https://api.github.com' + path, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal
        });
        if (response.status === missingStatus) return null;
        if (response.status === 403 || response.status === 429) {
          const remaining = response.headers?.get?.('x-ratelimit-remaining');
          const reset = response.headers?.get?.('x-ratelimit-reset');
          if (remaining === '0' && reset && /^\d+$/.test(reset)) {
            throw new Error('GitHub rate-limited this request. Try again after ' +
              new Date(Number(reset) * 1000).toISOString() + '.');
          }
          throw new Error('GitHub denied access or rate-limited this request. Try again later.');
        }
        if (response.status === 404) throw new Error('Public repository not found.');
        if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status + '.');
        const body = await response.json();
        if (!body || typeof body !== 'object') throw new Error('Invalid GitHub response.');
        return body;
      } catch (error) {
        if (controller.signal.aborted) throw new Error('GitHub request timed out.');
        if (error instanceof TypeError) throw new Error('Cannot reach the GitHub API.');
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }

    const meta = await get('/repos/' + requested);
    if (meta.private !== false || typeof meta.archived !== 'boolean' || typeof meta.fork !== 'boolean') {
      throw new Error('Could not verify public repository metadata.');
    }
    // Follow repository moves and case changes using GitHub's canonical name.
    const repo = parseRepo(meta.full_name);
    const url = 'https://github.com/' + repo;
    const api = '/repos/' + repo;
    const spdx = meta.license?.spdx_id;
    const prs = 'is:pr is:merged merged:' + range;
    const issues = 'is:issue is:closed closed:' + range;
    const warnings = [];
    const result = {
      repo, url, description: typeof meta.description === 'string' ? meta.description : '',
      stars: count(meta.stargazers_count), forks: count(meta.forks_count),
      archived: meta.archived, fork: meta.fork, checkedAt,
      mergedUrl: url + '/pulls?q=' + encodeURIComponent(prs),
      closedUrl: url + '/issues?q=' + encodeURIComponent(issues),
      license: typeof spdx === 'string' && spdx && !['NOASSERTION', 'NONE'].includes(spdx) ? spdx : null,
      warnings
    };

    async function search(filter) {
      const query = 'repo:' + repo + ' ' + filter;
      const data = await get('/search/issues?q=' + encodeURIComponent(query) + '&per_page=1');
      if (data.incomplete_results !== false) throw new Error('Search results incomplete.');
      return count(data.total_count);
    }

    // Missing content and a failed check have different meanings. In particular,
    // never convert a failed or incomplete search into a count of zero.
    const checks = {
      readme: async () => (await get(api + '/readme', 404)) !== null,
      latestCommit: async () => {
        const list = await get(api + '/commits?per_page=1', 409);
        if (list === null || (Array.isArray(list) && !list.length)) return null;
        if (!Array.isArray(list)) throw new Error('Invalid commit list.');
        const item = list[0];
        return event(item, item?.commit?.committer?.date, url);
      },
      latestRelease: async () => {
        const release = await get(api + '/releases/latest', 404);
        if (!release) return null;
        if (typeof release.tag_name !== 'string' || !release.tag_name) throw new Error('Missing tag.');
        return { ...event(release, release.published_at, url), tag: release.tag_name };
      },
      merged: () => search(prs),
      closed: () => search(issues)
    };
    const labels = ['README', 'Latest commit', 'Latest release', 'Merged PRs', 'Closed issues'];
    const settled = await Promise.allSettled(Object.values(checks).map(check => check()));
    Object.keys(checks).forEach((key, i) => {
      const check = settled[i];
      result[key] = check.status === 'fulfilled' ? check.value : null;
      if (check.status === 'rejected') warnings.push(labels[i] + ': ' + check.reason.message);
    });
    return result;
  }

  const api = Object.freeze({ parseRepo, inspectRepo });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Evidence = api;
})(globalThis);
