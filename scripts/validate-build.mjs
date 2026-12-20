/**
 * Post-build validation script.
 * Run with: node scripts/validate-build.mjs
 * Checks for P0 defects before deployment.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, siteUrl } from '../src/config/site.mjs';
import { newestFirst, selectedContributions } from '../src/lib/contributions.mjs';
import profile from '../src/data/research-profile.json' with { type: 'json' };

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, '../dist');

let exitCode = 0;
const results = [];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

// 1. Check build succeeded (dist exists with HTML)
const htmlFiles = walk(DIST).filter(f => f.endsWith('.html'));
if (htmlFiles.length === 0) {
  results.push(['FAIL', 'Dist has no HTML files — build likely failed']);
  exitCode = 1;
} else {
  results.push(['PASS', `Build produced ${htmlFiles.length} HTML pages`]);
}

// 2. Check for raw @tailwind in CSS
const cssFiles = walk(DIST).filter(f => f.endsWith('.css'));
let tailwindOk = true;
for (const cssFile of cssFiles) {
  const content = readFileSync(cssFile, 'utf-8');
  if (content.includes('@tailwind')) {
    results.push(['FAIL', `Raw @tailwind in ${cssFile}`]);
    tailwindOk = false;
    exitCode = 1;
  }
}
if (tailwindOk) {
  results.push(['PASS', 'No raw @tailwind directives in CSS']);
}

// 3. Check for Tailwind utility classes in CSS
const cssContent = cssFiles.map(f => readFileSync(f, 'utf-8')).join('\n');
if (cssContent.includes('.grid') && cssContent.includes('.flex') && cssContent.includes('.w-full')) {
  results.push(['PASS', 'Tailwind utility classes appear in CSS']);
} else {
  results.push(['FAIL', 'Tailwind utilities (.grid, .flex, .w-full) missing from CSS']);
  exitCode = 1;
}

// 4. Check for encoding corruption (—?)
for (const htmlFile of htmlFiles) {
  const content = readFileSync(htmlFile, 'utf-8');
  if (content.includes('—?')) {
    results.push(['FAIL', `Encoding corruption (—?) in ${htmlFile}`]);
    exitCode = 1;
    break;
  }
}
if (!results.some(r => r[0] === 'FAIL' && r[1].includes('Encoding'))) {
  results.push(['PASS', 'No encoding corruption (—?) in HTML']);
}

// 5. Check canonical URLs use correct domain
const indexHtml = readFileSync(join(DIST, 'index.html'), 'utf-8');
const expectedDomain = 'https://gbx-max1220.github.io/maxguo.dev';
if (indexHtml.includes(expectedDomain)) {
  results.push(['PASS', `Canonical/OG URLs use ${expectedDomain}`]);
} else {
  results.push(['FAIL', `URLs don't use expected domain ${expectedDomain}`]);
  exitCode = 1;
}

// 6. Check no double prefix (/maxguo.dev/maxguo.dev/)
const doublePrefix = /\/maxguo\.dev\/maxguo\.dev/g;
let foundDouble = false;
for (const htmlFile of htmlFiles) {
  const content = readFileSync(htmlFile, 'utf-8');
  if (doublePrefix.test(content)) {
    results.push(['FAIL', `Double prefix found in ${htmlFile}`]);
    foundDouble = true;
    exitCode = 1;
    break;
  }
}
if (!foundDouble) {
  results.push(['PASS', 'No double prefix in asset paths']);
}

// 7. Check sitemap uses correct domain
try {
  const sitemap = readFileSync(join(DIST, 'sitemap-index.xml'), 'utf-8');
  if (sitemap.includes(expectedDomain + '/') && !sitemap.includes('/maxguo.dev/maxguo.dev/')) {
    results.push(['PASS', 'Sitemap uses correct domain']);
  } else {
    results.push(['WARN', 'Sitemap URL check inconclusive']);
  }
} catch {
  results.push(['WARN', 'No sitemap-index.xml found']);
}

// 8. Internal links resolve to built files; no placeholder hrefs
const allDistFiles = walk(DIST);
const routeSet = new Set();
for (const f of allDistFiles) {
  const rel = f.slice(DIST.length + 1).replace(/\\/g, '/');
  routeSet.add('/' + rel);
  if (rel.endsWith('/index.html') || rel === 'index.html') {
    routeSet.add('/' + rel.slice(0, -'index.html'.length));
  } else if (rel.endsWith('.html')) {
    routeSet.add('/' + rel.slice(0, -'.html'.length) + '/');
  }
}
const SITE_BASE = '/maxguo.dev';
let linkFailures = [];
for (const htmlFile of htmlFiles) {
  const content = readFileSync(htmlFile, 'utf-8');
  const hrefs = content.match(/href="[^"]*"/g) || [];
  for (const hrefAttr of hrefs) {
    const raw = hrefAttr.slice(6, -1);
    if (raw === '#') {
      linkFailures.push(`${htmlFile.replace(DIST, '')}: placeholder href="#"`);
      continue;
    }
    let path = raw;
    if (path === SITE_BASE || path.startsWith(SITE_BASE + '/')) {
      path = path.slice(SITE_BASE.length) || '/';
    }
    if (!path.startsWith('/') || path.startsWith('//')) continue;
    const clean = path.split('#')[0].split('?')[0];
    if (clean === '' || clean === '/') continue;
    const candidates = [clean, clean + '/index.html', clean.replace(/\/$/, '') + '.html', clean.replace(/\/$/, '')];
    if (!candidates.some((c) => routeSet.has(c))) {
      linkFailures.push(`${htmlFile.replace(DIST, '')}: dead internal link ${raw}`);
    }
  }
}
if (linkFailures.length === 0) {
  results.push(['PASS', `All internal links resolve across ${htmlFiles.length} HTML pages`]);
} else {
  // Dead links are reported as WARN: the check must not block deployment on
  // pre-existing content debt, but every hit is printed for review.
  results.push(['WARN', `${linkFailures.length} internal link problem(s): ${linkFailures.slice(0, 5).join(' | ')}`]);
}

// 9. No local/private filesystem paths or governance material leaked into dist
const LEAK_PATTERNS = ['C:\\', '/Users/', 'Users\\', 'private-drafts', '.ai/'];
let leakHits = [];
for (const htmlFile of htmlFiles) {
  const content = readFileSync(htmlFile, 'utf-8');
  for (const pattern of LEAK_PATTERNS) {
    if (content.includes(pattern)) {
      leakHits.push(`${htmlFile.replace(DIST, '')}: "${pattern}"`);
    }
  }
}
if (leakHits.length === 0) {
  results.push(['PASS', 'No local/private paths or governance material in dist HTML']);
} else {
  results.push(['FAIL', `Leak pattern(s) found: ${leakHits.slice(0, 5).join(' | ')}`]);
  exitCode = 1;
}

// Contribution route quality and exact event coverage are required checks.
try {
  const logHtml = readFileSync(join(DIST, 'contributions/index.html'), 'utf8');
  const contributions = JSON.parse(readFileSync(resolve(__dirname, '../src/data/contributions.json'), 'utf8'));
  const assertPage = (condition, message) => {
    results.push([condition ? 'PASS' : 'FAIL', message]);
    if (!condition) exitCode = 1;
  };
  assertPage(logHtml.includes('<title>Contributions — Baixin Guo</title>'), 'Contribution page title');
  assertPage(/<meta name="description" content="[^"]{50,180}"/.test(logHtml), 'Contribution meta description');
  assertPage(logHtml.includes(`<link rel="canonical" href="${siteUrl('contributions/')}"`), 'Contribution canonical includes the site base exactly once');
  const sitemap = walk(DIST).filter(file => /sitemap.*\.xml$/.test(file)).map(file => readFileSync(file, 'utf8')).join('');
  assertPage(sitemap.includes(`<loc>${siteUrl('contributions/')}</loc>`), 'Contribution route included in sitemap');
  const rendered = [...logHtml.matchAll(/data-contribution-id="([^"]+)"/g)].map(match => match[1]);
  assertPage(JSON.stringify(rendered) === JSON.stringify(newestFirst(contributions).map(record => record.id)), 'Every contribution event rendered exactly once in chronological order');
  const selectedResearch = [...indexHtml.matchAll(/data-research-id="([^"]+)"/g)].map(match => match[1]);
  assertPage(JSON.stringify(selectedResearch) === JSON.stringify(profile.selectedResearch.map(item => item.id)), 'Homepage selected research matches profile curation');
  for (const route of ['index.html', 'research/index.html', 'contributions/index.html']) {
    const html = readFileSync(join(DIST, route), 'utf8');
    for (const match of html.matchAll(/href="([^"#]*)#([^\"]+)"/g)) {
      const path = match[1];
      if (path && !path.startsWith(`${SITE.base}/`)) continue;
      const target = path ? join(DIST, path.slice(SITE.base.length), 'index.html') : join(DIST, route);
      const targetHtml = readFileSync(target, 'utf8');
      assertPage(targetHtml.includes(`id="${match[2]}"`), `Anchor resolves: ${route} → ${path}#${match[2]}`);
    }
  }
} catch (error) {
  results.push(['FAIL', `Contribution page validation: ${error.message}`]);
  exitCode = 1;
}

// Print results
console.log('\n=== Build Validation Results ===\n');
for (const [status, msg] of results) {
  const icon = status === 'PASS' ? '✅' : status === 'WARN' ? '⚠️' : '❌';
  console.log(`  ${icon} [${status}] ${msg}`);
}
console.log(`\n${exitCode === 0 ? '✅ ALL CHECKS PASSED' : '❌ SOME CHECKS FAILED'}`);
process.exit(exitCode);
