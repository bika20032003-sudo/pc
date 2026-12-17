import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

test('Print stylesheets use valid @page rules (no !important) and comfortable A4 letter margins', () => {
  const printHelper = fs.readFileSync(path.join(repoRoot, 'client/src/utils/printHelper.js'), 'utf8');
  const indexCss = fs.readFileSync(path.join(repoRoot, 'client/src/index.css'), 'utf8');

  // CSS Paged Media rejects !important inside @page descriptors
  const pageBlocks = [
    ...(printHelper.match(/@page\s*\{[\s\S]*?\}/g) || []),
    ...(indexCss.match(/@page\s*\{[\s\S]*?\}/g) || [])
  ];
  assert.ok(pageBlocks.length >= 2);
  for (const block of pageBlocks) {
    assert.ok(!/!important/i.test(block), `@page must not contain !important: ${block}`);
  }

  // Printed A4 letter sheet must retain at least 5mm vertical / 10mm horizontal padding and safe 1-page min-height
  assert.match(printHelper, /\.official-a4-letter-sheet\s*\{[\s\S]*?padding:\s*5mm\s+10mm\s*!important/);
  assert.match(indexCss, /\.official-a4-letter-sheet\s*\{[\s\S]*?padding:\s*5mm\s+10mm\s*!important/);
  assert.match(printHelper, /min-height:\s*230mm\s*!important/);
  assert.match(indexCss, /min-height:\s*230mm\s*!important/);

  // Screen previews match real A4 margins (not cramped 4mm 6mm)
  for (const rel of [
    'client/src/utils/officialLetterTemplate.js',
    'client/src/components/TemplatesSection.jsx',
    'client/src/components/MailSection.jsx'
  ]) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.match(src, /16mm\s+18mm/, `Expected comfortable 16mm 18mm preview padding in ${rel}`);
  }
});
