#!/usr/bin/env node
/**
 * build-paste-html.js
 *
 * Turns the standalone preview pages (brit-mitzvah, rooted-retreat) into
 * paste-ready snippets for a Squarespace Code Block.
 *
 * What it does, and why each step matters:
 *
 *  1. Strips the demo banner, skip-link, <nav> and <footer>. Squarespace
 *     supplies its own header/footer; pasting ours causes a double nav.
 *
 *  2. Scopes EVERY css rule under a wrapper id. The source stylesheets use
 *     bare selectors (body, *, h2, p, a, nav, footer, :root). Pasted raw into
 *     a Code Block those are global and would restyle the whole Squarespace
 *     page -- its header, its footer, every other page element. This is the
 *     step that makes the paste safe.
 *
 *  3. Renames @keyframes so our animation names cannot collide with
 *     Squarespace's own.
 *
 *  4. Rewrites relative image srcs to absolute already-hosted URLs, since a
 *     Code Block has no notion of our folder.
 *
 *  5. Scopes the page javascript to the wrapper, so querySelectorAll cannot
 *     reach into Squarespace's DOM.
 *
 * Usage: node build-paste-html.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = __dirname;

const TARGETS = [
  {
    name: 'brit-mitzvah',
    src: path.join(ROOT, 'brit-mitzvah', 'index.html'),
    out: path.join(OUT, 'brit-mitzvah.paste.html'),
    wrapperId: 'tish-brit-mitzvah',
    // Hosted BY SQUARESPACE. This page used to hotlink andrewkstein.com, which
    // made a community page depend on Andrew's personal domain -- migrated to
    // the Asset Library 2026-07-31. Same rule as rooted-retreat below: one
    // GUID path per upload, so an explicit per-file map, not a shared base.
    assetBase: null,
    assetMap: {
      'hero-final.jpeg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/9f94c54e-964a-4b8e-a5bf-998506bd7d18/hero-final.jpeg',
      'cohort-watercolor.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/6893407a-c3d0-4bf7-b5d2-ec2321f6b95c/cohort-watercolor.jpg',
      'cohort-fire.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/4d739bac-411c-4d2b-93a5-db8a8a7c8fd3/cohort-fire.jpg',
      'cohort-fire-large.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/c0365f6e-fd23-45a9-bab9-9a1ec3ab54e5/cohort-fire-large.jpg',
      'shabbaton-lake.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/0bd748ec-f91d-479c-bdd7-7bc97ff58b73/shabbaton-lake.jpg',
      'shabbaton-lake-large.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/f9d97069-ab8d-4208-8dbf-adfc9e8a4de2/shabbaton-lake-large.jpg',
      'washing-dishes.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/7c2c7ab7-64ff-468f-ab17-2632af7011cd/washing-dishes.jpg',
      'washing-dishes-large.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/c6f462de-1dab-480e-9511-8f958f503e3c/washing-dishes-large.jpg',
    },
    livePage: 'https://tish.life/brit-mitzvah',
  },
  {
    name: 'rooted-retreat',
    src: path.join(ROOT, 'rooted-retreat', 'index.html'),
    out: path.join(OUT, 'rooted-retreat.paste.html'),
    wrapperId: 'tish-rooted-retreat',
    // Images are hosted BY SQUARESPACE, not by andrewkstein.com (Andrew,
    // 2026-07-30: "everything needs to be encapsulated on the Squarespace
    // site"). Uploaded to the Asset Library, which mints a unique GUID path
    // per file, so this is an explicit per-file map rather than a shared base.
    // To replace an image: re-upload in Assets, copy its new URL here, rebuild.
    assetBase: null,
    assetMap: {
      'rooted-meadow.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/4336a0bd-4882-4fd9-9004-9b60b3ee3dcc/rooted-meadow.jpg',
      'rooted-campfire.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/2e6c59b4-313a-406d-86da-ab01bcd1e87f/rooted-campfire.jpg',
      'rooted-map.jpg': 'https://images.squarespace-cdn.com/content/68cefdceeb419a3d9b9471f6/53d14823-884a-4b4f-b467-48f3a940ad43/rooted-map.jpg',
    },
    livePage: 'https://tish.life/rooted-retreat-2026',
  },
];

// ---------------------------------------------------------------- css scoping

// Split a css string into top-level chunks: at-rules (with their blocks) and
// ordinary "selector { decls }" rules. Brace-matching, not a full parser --
// enough for these hand-written stylesheets.
function splitRules(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    // skip whitespace and comments
    if (/\s/.test(css[i])) { i++; continue; }
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }
    const braceAt = css.indexOf('{', i);
    if (braceAt === -1) break;
    const prelude = css.slice(i, braceAt).trim();
    // match the block
    let depth = 0, j = braceAt;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') { depth--; if (depth === 0) break; }
    }
    const body = css.slice(braceAt + 1, j);
    out.push({ prelude, body });
    i = j + 1;
  }
  return out;
}

function scopeSelector(sel, id) {
  const s = sel.trim();
  if (!s) return s;
  // Root-level selectors become the wrapper itself.
  if (s === ':root' || s === 'html' || s === 'body' || s === 'html body') {
    return '#' + id;
  }
  // The universal reset must cover the wrapper AND its descendants.
  if (s === '*') return '#' + id + ', #' + id + ' *';
  if (s.startsWith('*')) return '#' + id + s.slice(1) + ', #' + id + ' ' + s;
  // Descendant-of-body selectors: drop the redundant body.
  if (/^body\s+/.test(s)) return '#' + id + ' ' + s.replace(/^body\s+/, '');
  return '#' + id + ' ' + s;
}

function scopeSelectorList(list, id) {
  return list
    .split(',')
    .map(s => scopeSelector(s, id))
    .filter(Boolean)
    .join(', ');
}

function scopeCss(css, id, keyframeMap) {
  return splitRules(css).map(({ prelude, body }) => {
    if (prelude.startsWith('@keyframes') || prelude.startsWith('@-webkit-keyframes')) {
      const name = prelude.split(/\s+/)[1];
      const renamed = keyframeMap[name] || name;
      return prelude.replace(name, renamed) + ' {' + body + '}';
    }
    if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
      return prelude + ' {\n' + scopeCss(body, id, keyframeMap) + '\n}';
    }
    if (prelude.startsWith('@')) {
      // @font-face, @import, etc -- leave alone
      return prelude + ' {' + body + '}';
    }
    return scopeSelectorList(prelude, id) + ' {' + body + '}';
  }).join('\n');
}

// ---------------------------------------------------------------- transforms

function stripBlock(html, tag) {
  // remove the first <tag ...> ... </tag> pair
  const open = new RegExp('<' + tag + '(\\s[^>]*)?>', 'i');
  const m = html.match(open);
  if (!m) return html;
  const start = m.index;
  const closeTag = '</' + tag + '>';
  const end = html.toLowerCase().indexOf(closeTag, start);
  if (end === -1) return html;
  return html.slice(0, start) + html.slice(end + closeTag.length);
}

function build(target) {
  const raw = fs.readFileSync(target.src, 'utf8');
  const id = target.wrapperId;

  // --- collect the stylesheet(s)
  const styles = [...raw.matchAll(/<style>([\s\S]*?)<\/style>/gi)].map(m => m[1]);
  if (!styles.length) throw new Error('no <style> found in ' + target.src);

  // Rename keyframes so they cannot collide with Squarespace animations.
  const keyframeMap = {};
  for (const css of styles) {
    for (const m of css.matchAll(/@(?:-webkit-)?keyframes\s+([\w-]+)/g)) {
      keyframeMap[m[1]] = id.replace(/-/g, '') + '-' + m[1];
    }
  }

  // Scoping stops OUR css leaking out. This reset stops the HOST theme's css
  // leaking IN -- Squarespace styles h2/p/a/ul globally, and any property our
  // stylesheet never declares (borders, letter-spacing, list bullets) would
  // otherwise show through. Specificity here is (1,0,0), so every one of our
  // own class-based rules below still wins.
  const defensiveReset = [
    '/* --- neutralise host-theme styles bleeding into the block --- */',
    '#' + id + ', #' + id + ' * {',
    '  border: 0;',
    '  outline: 0;',
    '  box-shadow: none;',
    '  text-transform: none;',
    '  letter-spacing: normal;',
    '  text-shadow: none;',
    '  float: none;',
    '  background-image: none;',
    '}',
    '#' + id + ' ul, #' + id + ' ol { list-style: none; }',
    '#' + id + ' img { max-width: 100%; height: auto; }',
    '#' + id + ' button { background: none; font: inherit; color: inherit; }',
    '',
  ].join('\n');

  // Squarespace 7.1 Fluid Engine drops a newly-added Code Block into a small
  // grid area (observed: 4 of 24 columns) and then auto-grows the row count to
  // fit the content squeezed at that width -- the page renders as a narrow
  // column beside a large empty field. These rules make our block span the full
  // grid and collapse to a single auto row, so it renders full width wherever
  // the editor happened to place it. Specificity is (1,1,0) plus !important, so
  // they beat the generated per-block `.fe-block-<id> { grid-area: ... }` rule
  // in both the base and the min-width:768px stylesheet.
  const gridBreakout = [
    '/* --- span the full Squarespace Fluid Engine grid --- */',
    '.fe-block:has(#' + id + ') {',
    '  grid-column: 1 / -1 !important;',
    '  grid-row: 1 / -1 !important;',
    '}',
    '.fluid-engine:has(#' + id + ') {',
    '  grid-template-rows: auto !important;',
    '}',
    '',
  ].join('\n');

  let scoped = gridBreakout + defensiveReset + styles.map(css => scopeCss(css, id, keyframeMap)).join('\n');

  // Update animation references to the renamed keyframes.
  for (const [from, to] of Object.entries(keyframeMap)) {
    scoped = scoped.replace(
      new RegExp('(animation(?:-name)?\\s*:[^;}]*?\\b)' + from + '\\b', 'g'),
      '$1' + to
    );
  }

  // --- collect the body
  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (!bodyMatch) throw new Error('no <body> found in ' + target.src);
  let body = bodyMatch[1];

  // pull the scripts out before we start cutting
  const scripts = [...body.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  body = body.replace(/<script>[\s\S]*?<\/script>/gi, '');

  // 1. remove the chrome Squarespace already provides
  body = body.replace(/<a[^>]*class="skip-link"[\s\S]*?<\/a>/i, '');
  body = body.replace(/<div class="demo-banner">[\s\S]*?<\/div>/i, '');
  body = stripBlock(body, 'nav');
  body = stripBlock(body, 'footer');
  // any <noscript> style blocks get folded into the main stylesheet instead
  const noscriptStyles = [...body.matchAll(/<noscript><style>([\s\S]*?)<\/style><\/noscript>/gi)];
  body = body.replace(/<noscript><style>[\s\S]*?<\/style><\/noscript>/gi, '');

  // 2. absolutize assets
  if (target.assetBase) {
    body = body.replace(/\bsrc="(?!https?:|data:|#|\s*")([^"]+)"/g, (m0, p) => 'src="' + target.assetBase + p + '"');
    body = body.replace(/\bdata-large="(?!https?:)([^"]+)"/g, (m0, p) => 'data-large="' + target.assetBase + p + '"');
  }
  // Per-file map wins where present. Any relative asset left unmapped is a bug,
  // not a fallback -- it would 404 inside the Squarespace block, so fail loud.
  //
  // Both attributes must be rewritten. data-large carries the lightbox's
  // full-size source, and it is invisible until someone clicks a photo, so a
  // src-only rewrite ships a page that looks perfect and breaks on interaction.
  if (target.assetMap) {
    for (const attr of ['src', 'data-large']) {
      const re = new RegExp('\\b' + attr + '="(?!https?:|data:|#|\\s*")([^"]+)"', 'g');
      body = body.replace(re, (m0, p) => {
        const mapped = target.assetMap[p];
        if (!mapped) throw new Error('No Squarespace URL mapped for ' + attr + ' asset: ' + p);
        return attr + '="' + mapped + '"';
      });
    }
  }

  // 3. scope the javascript to the wrapper
  const scopedScript = scripts.map(js =>
    js
      .replace(/\bdocument\.querySelectorAll\(/g, 'ROOT.querySelectorAll(')
      .replace(/\bdocument\.querySelector\(/g, 'ROOT.querySelector(')
      .replace(/\bdocument\.getElementById\(/g, 'byId(')
  ).join('\n');

  const out = [
    '<!--',
    '  ' + target.name + ' -- paste-ready for a Squarespace Code Block',
    '  Target page: ' + target.livePage,
    '  Generated by preview/_squarespace/build-paste-html.js -- do not hand-edit;',
    '  edit ' + path.relative(ROOT, target.src).replace(/\\/g, '/') + ' and re-run the script.',
    '',
    '  All css is scoped to #' + id + ' so nothing leaks into the rest of the site.',
    '-->',
    '<div id="' + id + '">',
    body.trim(),
    '</div>',
    '',
    '<style>',
    scoped,
    noscriptStyles.map(m => scopeCss(m[1], id, keyframeMap)).join('\n'),
    '</style>',
    '',
    '<script>',
    '(function () {',
    '  var ROOT = document.getElementById(' + JSON.stringify(id) + ');',
    '  if (!ROOT) return;',
    '  function byId(x) { return ROOT.querySelector("#" + x); }',
    scopedScript.split('\n').map(l => (l.trim() ? '  ' + l : l)).join('\n'),
    '})();',
    '</script>',
    '',
  ].join('\n');

  fs.writeFileSync(target.out, out, 'utf8');

  return {
    name: target.name,
    out: target.out,
    bytes: Buffer.byteLength(out, 'utf8'),
    keyframesRenamed: Object.keys(keyframeMap).length,
    // Count what actually landed in the output, whichever path produced it.
    // This used to report only assetBase hits, so an assetMap page printed
    // "asset urls: 0" while happily rewriting eight of them -- a build report
    // that reads like a failure on a good build teaches you to ignore it.
    imagesAbsolutized: target.assetBase
      ? (out.match(new RegExp(target.assetBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length
      : (out.match(/https:\/\/images\.squarespace-cdn\.com\//g) || []).length,
    // A relative asset left in the output would 404 inside the Code Block.
    unresolvedAssets:
      (out.match(/\bsrc="(?!https?:|data:|#|\s*")[^"]+"/g) || []).length +
      (out.match(/\bdata-large="(?!https?:)[^"]+"/g) || []).length,
  };
}

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
for (const t of TARGETS) {
  const r = build(t);
  console.log(
    r.name.padEnd(16),
    String(r.bytes).padStart(7) + ' bytes',
    ' keyframes renamed: ' + r.keyframesRenamed,
    ' asset urls: ' + r.imagesAbsolutized,
    r.unresolvedAssets ? '  !! UNRESOLVED: ' + r.unresolvedAssets : ''
  );
  if (r.unresolvedAssets) process.exitCode = 1;
}
