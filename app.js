(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const checks = [...el('checks').querySelectorAll('input')];
  const { markdown, literal } = window.MaintainerReport;
  const demo = Object.freeze({
    repo: 'example/demo-project', url: '', stars: 24, forks: 3, merged: 7, closed: 9,
    readme: true, license: 'MIT', latestCommit: {date: '2026-01-27'}, latestRelease: {tag: 'v0.2.0'}
  });
  let record = null;
  let loading = false;
  // Keep personal notes tied to their source, even if a retry fails.
  let lastRepo = '';
  const digits = new Intl.NumberFormat('en');
  const text = (tag, value, cls) => {
    const node = document.createElement(tag);
    node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  function link(label, href) {
    if (!href) return text('strong', label);
    const a = text('a', label + ' ↗');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function progress() {
    const n = checks.filter(x => x.checked).length;
    el('progress').textContent = n + ' / ' + checks.length;
    el('track').value = n;
  }
  function resetPersonal() {
    el('personal').reset();
    checks.forEach(c => { c.checked = false; });
    progress();
  }
  function overview() {
    const d = record;
    const example = d === demo;
    el('badge').className = 'badge' + (example ? ' demo' : d ? ' live' : '');
    el('badge').textContent = example ? '虚构示例' : d ? '公开数据' : loading ? '读取中' : '等待读取';
    const box = el('data');
    box.replaceChildren();
    if (d) {
      const title = link(d.repo, d.url);
      title.className = 'repoName';
      box.append(title);
    }
    const stats = text('div', '', 'stats');
    for (const [key, label] of [['stars','Stars'],['forks','Forks'],['merged','合并 PR'],['closed','关闭问题']]) {
      const item = document.createElement('div');
      const v = d?.[key];
      item.append(text('b', v == null ? (d ? '未知' : '—') : digits.format(v)), text('span', label));
      if (v != null) item.title = digits.format(v) + ' ' + label;
      stats.append(item);
    }
    box.append(stats);
    function row(label, value, href) {
      const item = text('div', '', 'row');
      item.append(text('span',label), link(d ? value : '—', href));
      box.append(item);
    }
    const missing = term => d?.warnings?.some(w => w.startsWith(term)) ? '未知' : '暂无';
    row('README', d?.readme == null ? '未知' : d.readme ? '已找到' : '未找到', d?.url && d.readme && d.url + '#readme');
    row('开源许可证', d?.license || '未识别');
    row('最近提交（UTC）', d?.latestCommit?.date.slice(0, 10) || missing('Latest commit'), d?.latestCommit?.url);
    row('最近正式版', d?.latestRelease?.tag || missing('Latest release'), d?.latestRelease?.url);
    if (d && !example) {
      box.append(text('p', '合并 PR 和关闭问题按最近 90 天统计。查询时间为 ' +
        d.checkedAt.slice(0, 16).replace('T', ' ') + ' UTC。','note'));
      if (d.archived) box.append(text('p', '该项目已归档，请核实当前维护状态。','note warning'));
      if (d.fork) box.append(text('p', '这是派生仓库，请区分本人工作与上游贡献。','note warning'));
      if (d.warnings.length) box.append(text('p', '有数据未能核实，具体原因见下方报告。','note warning'));
    } else if (example) {
      box.append(text('p', '示例数据为虚构内容，仅用于演示，不能导出。','note warning'));
    }
  }
  function makeDraft() {
    const d = record;
    const role = el('role').value;
    const what = el('responsibility').value.trim();
    const proof = el('proof').value.trim();
    const plan = el('plan').value.trim();
    const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull\/\d+|issues\/\d+|commit\/[a-f0-9]{7,64}|releases\/tag\/[\w.%+/-]+)\/?(?:#[\w-]+)?$/i.exec(proof);
    let valid = true;
    if (proof && (!match || (d && d !== demo && match[1].toLowerCase() !== d.repo.toLowerCase()) ||
        /(^|\/)\.{1,2}(\/|$)|%2e/i.test(proof))) valid = false;
    el('proofError').textContent = valid ? '' : '请使用本仓库的 PR、Issue、提交或发布页直链，去掉查询参数。';
    el('proof').setAttribute('aria-invalid', String(!valid));
    const personal = [];
    if (role) personal.push('I am a ' + role + ' maintainer of ' + d?.repo + '.');
    if (what) personal.push('Work I have done — ' + literal(what));
    if (proof && valid) personal.push('[Supporting record](' + proof + ')');
    if (plan) personal.push('Planned Codex task — ' + literal(plan));
    let out = '读取公开仓库或试用示例后，这里会显示可核查的维护记录。';
    if (d === demo) {
      out = '# Fictional example · Do not submit\n\n' + d.repo + ' · Sample data only\n\n' +
        '24 stars and 3 forks. Across the project, 7 pull requests were merged and 9 issues were closed in the sample 90-day period.';
    } else if (d) out = markdown(d);
    if (d && personal.length) out += '\n\n## Maintainer statement (self-reported)\n\n' + personal.join('\n\n');
    el('result').textContent = out;
    el('copy').disabled = el('download').disabled = !d || d === demo || !valid || loading;
    el('reportStatus').textContent = d === demo ? '此示例不会用于申请。' : '';
  }
  function refresh() {
    overview();
    makeDraft();
    el('run').disabled = el('demo').disabled = el('repo').disabled = loading;
    el('run').textContent = loading ? '正在查询…' : '读取仓库 →';
  }
  el('demo').onclick = () => {
    record = demo;
    lastRepo = 'demo';
    el('repo').value = '';
    el('message').textContent = '';
    resetPersonal();
    refresh();
  };
  el('repo').oninput = () => {
    el('message').textContent = '';
    if (record || lastRepo) {
      record = null;
      lastRepo = '';
      resetPersonal();
      refresh();
    }
  };
  el('lookup').onsubmit = async e => {
    e.preventDefault();
    if (loading) return;
    const input = el('repo').value;
    try { window.Evidence.parseRepo(input); }
    catch {
      el('message').textContent = '请输入 owner/repo 或 https://github.com/owner/repo 格式的公开仓库地址。';
      el('repo').focus();
      return;
    }
    loading = true;
    if (record === demo) resetPersonal();
    record = null;
    el('message').textContent = '';
    refresh();
    try {
      record = await window.Evidence.inspectRepo(input);
      if (lastRepo && lastRepo !== record.repo.toLowerCase()) resetPersonal();
      lastRepo = record.repo.toLowerCase();
      el('repo').value = record.repo;
    } catch (error) {
      const msg = error.message;
      el('message').textContent = msg.includes('not found') ? '找不到公开仓库，请核对地址和可见性。' :
        msg.includes('rate-limited') ? 'GitHub 暂时限制本次请求，请稍后再试。' :
        '暂时无法读取，请检查网络或试用离线示例。' + msg;
    } finally {
      loading = false;
      refresh();
    }
  };
  el('checks').onchange = progress;
  el('personal').oninput = makeDraft;
  el('personal').onsubmit = e => e.preventDefault();
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('result').textContent);
      el('reportStatus').textContent = '报告已复制。';
    } catch {
      const r = document.createRange();
      r.selectNodeContents(el('result'));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(r);
      el('reportStatus').textContent = '已选中报告，请使用系统复制功能。';
    }
  };
  el('download').onclick = () => {
    const url = URL.createObjectURL(new Blob([el('result').textContent + '\n'], {type:'text/markdown;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = record.repo.replace('/', '-') + '-report.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    el('reportStatus').textContent = '已生成 Markdown 文件，请在使用前复核内容。';
  };
  refresh();
  progress();
})();
