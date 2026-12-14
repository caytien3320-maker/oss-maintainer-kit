#!/usr/bin/env node
'use strict';

const usage = `Usage: node cli.js <owner/repository | https://github.com/owner/repository> [--json]
Write a Markdown report on a public GitHub repository to standard output.
Use --json for the same evidence as structured data, or --help for this message.`;

// Keep terminal controls, bidirectional overrides and line breaks out of reports.
function oneLine(value) {
  return String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ').trim();
}

const { markdown } = require('./report.js');

async function main(args, evidence, io = console) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    io.log(usage);
    return 0;
  }
  const names = args.filter(a => a !== '--json');
  if (names.length !== 1 || args.length > 2 || !names[0].trim() || names[0].startsWith('-')) {
    io.error(usage);
    return 2;
  }
  try {
    const result = await (evidence || require('./evidence.js')).inspectRepo(names[0]);
    io.log(args.includes('--json') ? JSON.stringify(result, null, 2) : markdown(result));
    return 0;
  } catch (error) {
    io.error('Inspection failed: ' + oneLine(error.message || error));
    return 1;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, markdown };
