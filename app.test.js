'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise state changes without a browser or network. HTML/CSS layout is
// deliberately outside this test. Catch missing element IDs against index.html.
function openKit() {
  const source = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const fields = ['role', 'responsibility', 'plan', 'proof'];
  const makeNode = () => ({
    children: [], textContent: '', value: '',
    append(...items) { this.children.push(...items); },
    replaceChildren() { this.children = []; },
    setAttribute(k, v) { this[k] = v; },
    focus() {}
  });
  const nodes = Object.fromEntries([...source('index.html').matchAll(/ id="([^"]+)"/g)].map(m => [m[1], makeNode()]));
  const checks = Array.from({length: 4}, () => ({checked: false}));
  nodes.checks.querySelectorAll = () => checks;
  nodes.personal.reset = () => fields.forEach(key => { nodes[key].value = ''; });
  const document = {getElementById: key => nodes[key], createElement: makeNode};
  let calls = 0;
  const window = {
    MaintainerReport: require('./report.js'),
    Evidence: {
      parseRepo: require('./evidence.js').parseRepo,
      async inspectRepo(repo) {
        ++calls;
        if (calls === 2) throw new Error('rate-limited');
        return {
          repo, url: 'https://github.com/' + repo, stars: 0, forks: 1, readme: true,
          merged: 3, closed: null, warnings: ['Closed issues: rate-limited'],
          checkedAt: '2026-02-15T00:00:00Z'
        };
      }
    }
  };
  vm.runInNewContext(source('app.js'), {window, document});
  return {
    nodes, checks, calls: () => calls,
    async lookup(repo) {
      if (repo !== nodes.repo.value) {
        nodes.repo.value = repo;
        nodes.repo.oninput();
      }
      await nodes.lookup.onsubmit({preventDefault() {}});
    }
  };
}

test('demo never calls the API or enables export, invalid input stays local', async () => {
  const {nodes, calls, lookup} = openKit();
  nodes.demo.onclick();
  assert.equal(nodes.copy.disabled, true);
  assert.equal(nodes.download.disabled, true);
  assert.match(nodes.result.textContent, /Fictional/);
  await lookup('https://example.com/foo/bar');
  assert.equal(calls(), 0);
  assert.equal(nodes.download.disabled, true);
});

test('only a matching proof link can be included in a personal statement', async () => {
  const {nodes, lookup} = openKit();
  await lookup('org/project');
  nodes.role.value = 'primary';
  nodes.responsibility.value = 'I fixed CSV parsing.';
  nodes.proof.value = 'https://github.com/org/other/pull/10';
  nodes.personal.oninput();
  assert.equal(nodes.download.disabled, true);
  assert.doesNotMatch(nodes.result.textContent, /org\/other/);
  nodes.proof.value = 'https://github.com/org/project/pull/10';
  nodes.personal.oninput();
  assert.equal(nodes.download.disabled, false);
  assert.match(nodes.result.textContent, /primary maintainer/);
  assert.match(nodes.result.textContent, /org\/project\/pull\/10/);
  assert.match(nodes.result.textContent, /rate-limited/);
});

test('a failed recheck cannot transfer claims to another repository', async () => {
  const {nodes, checks, lookup} = openKit();
  await lookup('org/first');
  nodes.role.value = 'core';
  nodes.plan.value = 'Review changes in the first project.';
  checks[0].checked = true;
  nodes.checks.onchange();
  assert.equal(nodes.progress.textContent, '1 / 4');
  await lookup('org/first');
  assert.equal(nodes.download.disabled, true);
  await lookup('org/second');
  assert.equal(nodes.download.disabled, false);
  assert.doesNotMatch(nodes.result.textContent, /core maintainer|first project/);
  assert.equal(nodes.progress.textContent, '0 / 4');
});
