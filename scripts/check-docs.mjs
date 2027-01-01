#!/usr/bin/env node
// Checks the documents: the SRS requirement format (section 1.2 of the SRS)
// and every relative link in the repository's Markdown files.
// Usage: node scripts/check-docs.mjs [--srs <path>] [<markdown file>…]
// Without files it checks every Markdown file git tracks.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const srsFlag = args.indexOf('--srs');
const srsPath = srsFlag >= 0 ? args.splice(srsFlag, 2)[1] : 'docs/requirements/srs.md';
const files = args.length
  ? args
  : execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

const errors = [];
const fail = (file, line, message) => errors.push({ file, line, message });

// Lines outside fenced code blocks, as [line number, text].
function prose(text) {
  const out = [];
  let fence = null;
  text.split('\n').forEach((line, i) => {
    const open = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !line.trim().slice(open[1].length)) fence = null;
    } else if (open) fence = open[1];
    else out.push([i + 1, line]);
  });
  return out;
}

// SRS: section 1.2 of the SRS is the contract.
const HEADING = /^#### ((?:FR|NFR)-[A-Z]{2,4}-\d{3}): (.+)$/;
const ENUMS = {
  Priority: ['must', 'should', 'could', 'wont'],
  Status: ['proposed', 'approved', 'deferred', 'rejected', 'obsolete'],
  Verification: ['test', 'demonstration', 'inspection', 'analysis'],
};

function checkSrs(path) {
  const lines = prose(readFileSync(join(root, path), 'utf8'));
  const blocks = [];
  let current = null;
  for (const [n, line] of lines) {
    if (/^#{1,6} /.test(line)) {
      current = null;
      const m = line.match(HEADING);
      if (m) blocks.push((current = { id: m[1], line: n, body: [] }));
      else if (/^#### (FR|NFR)-/.test(line)) fail(path, n, `heading doesn't match the requirement format: ${line}`);
    } else if (current) current.body.push([n, line]);
  }

  const openIssues = new Set();
  let inOpenIssues = false;
  for (const [, line] of lines) {
    if (/^## /.test(line)) inOpenIssues = /^## \d+\. Open issues/.test(line);
    const row = inOpenIssues && line.match(/^\| (\d+) \|/);
    if (row) openIssues.add(row[1]);
  }

  const ids = new Map();
  for (const b of blocks) {
    const where = (message, line = b.line) => fail(path, line, `${b.id}: ${message}`);
    if (ids.has(b.id)) where(`duplicate ID, first at line ${ids.get(b.id)}`);
    else ids.set(b.id, b.line);

    const fields = {};
    const statement = [];
    let acItems = 0;
    let lastField = null;
    for (const [n, line] of b.body) {
      if (line.startsWith('- **')) {
        for (const part of line.slice(2).split(' · ')) {
          const f = part.match(/^\*\*([^*]+)\*\*:\s*(.*)$/);
          if (!f) where(`malformed field "${part}"`, n);
          else if (f[1] in fields) where(`field ${f[1]} given twice`, n);
          else fields[(lastField = f[1])] = f[2].trim();
        }
      } else if (/^\s+\d+\. \S/.test(line) && lastField === 'Acceptance criteria') acItems++;
      else if (line.trim() && lastField === null) statement.push(line.trim());
    }

    const shall = (statement.join(' ').match(/\bshall\b/g) ?? []).length;
    if (shall !== 1) where(`the statement needs exactly one "shall", found ${shall}`);
    for (const name of ['Priority', 'Status', 'Verification', 'Source']) {
      if (!fields[name]) where(`missing ${name}`);
    }
    for (const [name, values] of Object.entries(ENUMS)) {
      if (fields[name] && !values.includes(fields[name])) where(`${name} "${fields[name]}" isn't one of ${values.join(', ')}`);
    }
    if (b.id.startsWith('FR-')) {
      if (!fields['Acceptance criteria'] && acItems === 0) where('missing acceptance criteria');
    } else {
      if (!fields.Category) where('missing Category');
      if (!fields['Fit criterion']) where('missing Fit criterion');
    }
    b.dependsOn = fields['Depends on'];
    b.openIssue = fields['Open issue'];
  }

  for (const b of blocks) {
    for (const dep of b.dependsOn?.split(/[,\s]+/).filter(Boolean) ?? []) {
      if (!ids.has(dep)) fail(path, b.line, `${b.id}: Depends on names ${dep}, which isn't in the SRS`);
    }
    for (const issue of b.openIssue?.split(/[,\s]+/).filter(Boolean) ?? []) {
      if (!openIssues.has(issue)) fail(path, b.line, `${b.id}: open issue ${issue} isn't in the open issues table`);
    }
  }
  if (blocks.length === 0) fail(path, 1, 'no requirements found');
  return blocks.length;
}

// Relative links, outside code blocks and inline code.
function checkLinks(file) {
  let count = 0;
  for (const [n, line] of prose(readFileSync(join(root, file), 'utf8'))) {
    const text = line.replace(/(`+)[^`]*?\1/g, '');
    for (const m of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      const target = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
      count++;
      const path = decodeURIComponent(target.split(/[?#]/)[0]);
      if (!existsSync(normalize(join(root, dirname(file), path)))) fail(file, n, `broken link ${target}`);
    }
  }
  return count;
}

const requirements = checkSrs(srsPath);
const links = files.reduce((sum, file) => sum + checkLinks(file), 0);

for (const e of errors) {
  console.log(`::error file=${e.file},line=${e.line}::${e.message}`);
}
if (errors.length) {
  console.error(`${errors.length} problem(s) in the documents.`);
  process.exit(1);
}
console.log(`SRS: ${requirements} requirements follow the format. Links: ${links} relative links in ${files.length} files resolve.`);
