// The browser UI and command-line client render the same evidence.
(function (root) {
  'use strict';

  // Keep terminal controls, bidirectional overrides and line breaks out of reports.
  function oneLine(value) {
    return String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ').trim();
  }

  // Render outside text in an inline code span with a delimiter longer than any
  // backtick run in the text. This also prevents accidental mentions and HTML.
  function literal(value) {
    const text = oneLine(value);
    if (!text) return 'Unknown';
    const fence = '`'.repeat(1 + (text.match(/`+/g) || []).reduce((n, s) => Math.max(n, s.length), 0));
    return fence + ' ' + text + ' ' + fence;
  }

  function markdown(data) {
    const { repo, checkedAt, latestCommit, latestRelease } = data;
    if (!/^[a-z\d-]+\/[a-z\d_.-]+$/i.test(repo) || /\/\.{1,2}$/.test(repo)) {
      throw new Error('Unexpected repository name in response.');
    }
    const base = 'https://github.com/' + repo;
    function source(label, raw, prefix, fallback) {
      let target = base + fallback;
      try {
        const url = new URL(raw);
        if (url.origin === 'https://github.com' && !url.username && !url.password &&
            url.pathname.toLowerCase().startsWith('/' + repo.toLowerCase() + prefix)) {
          target = (url.origin + url.pathname + url.search).replace(/\(/g, '%28').replace(/\)/g, '%29');
        }
      } catch { /* Use the repository history if a direct URL is missing. */ }
      return '[' + label + '](' + target + ')';
    }
    const end = new Date(checkedAt);
    const metric = n => Number.isInteger(n) && n >= 0 ? n : 'Unknown';
    const flag = value => value == null ? 'Unknown' : value ? 'Yes' : 'No';
    const commit = latestCommit ? literal(latestCommit.date) : 'Unknown';
    const release = latestRelease ? literal(latestRelease.tag) + ' on ' + literal(latestRelease.date) : 'Unknown';

    const lines = [
      '# OSS Maintainer Kit',
      '',
      '[' + literal(repo) + '](' + base + ') · Checked ' + literal(end.toISOString()),
      '',
      ...(data.description ? [literal(data.description), ''] : []),
      '## Repository',
      '',
      '- [Stars](' + base + '/stargazers) — ' + metric(data.stars),
      '- [Forks](' + base + '/forks) — ' + metric(data.forks),
      '- Archived — ' + flag(data.archived),
      '- Fork of another repository — ' + flag(data.fork),
      '- [README](' + base + '#readme) — ' + flag(data.readme),
      '- [Detected license](' + base + ') — ' + (data.license ? literal(data.license) : 'Unknown'),
      '- ' + source('Latest commit', latestCommit?.url, '/commit/', '/commits') + ' — ' + commit,
      '- ' + source('Latest release', latestRelease?.url, '/releases/tag/', '/releases') + ' — ' + release,
      '',
      '## Activity over the last 90 days',
      '',
      '- ' + source('Merged pull requests', data.mergedUrl, '/pulls', '/pulls') + ' — ' + metric(data.merged),
      '- ' + source('Closed issues', data.closedUrl, '/issues', '/issues') + ' — ' + metric(data.closed),
      '',
      'These totals cover the whole repository. They cannot establish an individual’s role or contributions.',
      'Unknown means the result could not be verified. Counts may change as GitHub updates its index.'
    ];
    if (data.warnings?.length) {
      lines.push('', '## Data limitations', '', ...data.warnings.map(w => '- ' + literal(w)));
    }
    lines.push('', 'This independent report does not assess eligibility for any program.');
    return lines.join('\n');
  }

  const api = Object.freeze({ markdown, literal });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MaintainerReport = api;
})(globalThis);
