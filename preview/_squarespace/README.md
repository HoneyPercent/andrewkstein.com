# Squarespace paste kit — Tish pages

Paste-ready versions of the two Tish preview pages, built for a Squarespace **Code Block**.

| File | Paste into | Source |
|---|---|---|
| `rooted-retreat.paste.html` | https://tish.life/rooted-retreat-2026 | `../rooted-retreat/index.html` |
| `brit-mitzvah.paste.html` | https://tish.life/brit-mitzvah | `../brit-mitzvah/index.html` |

Both `.paste.html` files are **generated** — don't hand-edit them. Edit the source
`index.html`, then re-run:

```
node build-paste-html.js
```

## The paste session

1. Open the page in the Squarespace editor → add a **Code Block**.
2. Open the `.paste.html` file, select all, copy, paste into the Code Block. That's it —
   each file is one self-contained snippet (markup + `<style>` + `<script>`).
3. Preview. Both pages stay in **Not Linked** until the site-structure decision.

> [!warning] Rooted now has images, and they are NOT hosted yet
> As of 2026-07-30 the Rooted page carries two watercolor bands
> (`rooted-meadow.png`, `rooted-campfire.png`). The paste file points at
> `https://andrewkstein.com/preview/rooted-retreat/…`, and that path currently
> **404s** — `preview/rooted-retreat/` has never been committed or deployed,
> unlike `preview/brit-mitzvah/` which is live. **Deploy the folder before
> pasting Rooted into Squarespace**, or the block will render with two broken
> images.

## What the build script does, and why

| Step | Why it matters |
|---|---|
| Strips `<nav>`, `<footer>`, the demo banner and the skip-link | Squarespace supplies its own header and footer; pasting ours gives the page two of each |
| Scopes every CSS rule under `#tish-brit-mitzvah` / `#tish-rooted-retreat` | The source stylesheets use bare `body`, `*`, `h2`, `p`, `a`, `nav`, `footer` selectors. Pasted raw, those are **global** and would restyle the whole Tish site — its header, footer, and every other page. This is the step that makes the paste safe. |
| Adds a defensive reset *inside* the wrapper | Stops the leak in the other direction — Squarespace's own theme styling `h2`/`p`/`ul`/`button` bleeding into our block (borders, uppercase, letter-spacing, bullets) |
| Renames `@keyframes drift` → `tishbritmitzvah-drift` etc. | So our animation names can't collide with Squarespace's |
| Rewrites image `src` to absolute `https://andrewkstein.com/preview/brit-mitzvah/…` URLs | A Code Block has no notion of our folder, so relative paths would 404. All 8 URLs verified live (HTTP 200). |
| Wraps the JS and rewrites `document.querySelector*` → wrapper-scoped | So the FAQ accordion and lightbox can't reach into Squarespace's DOM |
| Spans the block across the full **Fluid Engine** grid (`.fe-block:has(#wrapper)`) | **Found the hard way on 2026-07-30.** A newly-added Code Block does NOT default to full width — Squarespace 7.1 drops it into a small grid area (observed: `grid-area: 1 / 2 / 270 / 6`, i.e. **4 of 24 columns → 187px of a 1280px viewport**) and then auto-grows the row count to fit the content squeezed at that width. The page renders as a narrow column beside a huge empty field, ~22,000px tall. These rules force `grid-column: 1 / -1` and collapse the grid to one auto row. |

## Verified

Tested by pasting each snippet into a mock host page carrying a deliberately
aggressive theme (green serif headings, uppercase, borders, square bullets,
dashed buttons) — `host-test-*.html`, also generated, safe to delete.

- Host header, footer, headings, paragraphs, links, list bullets and margins: **unchanged**
- Block's own borders, gradients, uppercase eyebrows and link underlines: **survive the reset**
- FAQ accordion, expand-all, lightbox (open / next / close / counter): **all work scoped**
- No stray `nav` / `footer` / demo banner in either block
- Images load from the live URLs

## Content fixes applied 2026-07-29 — both pages are publishable as-is

Two blockers were found on the Brit Mitzvah source page. Both are resolved:

1. **Dead primary CTA — parked, not deleted.** "Fill Out an Interest Form" pointed at
   `href="#"`, i.e. a dead link on the page's main conversion action. The button is now
   commented out inside the `.cta-actions` block **with a 4-step restore recipe inline**,
   and "Email Us to Start a Conversation" is promoted to primary so the CTA reads as one
   clean action. Building the form is tracked as the `interest-form` step on the
   **Tish Website Pages** project — restore the button once the form exists.
2. **Self-deleting FAQ — date pushed out.** `data-hide-after` went `2026-08-01` →
   `2027-08-01`, so the "Fall 2027 feels far away — why should I register interest now?"
   item survives until just before the cohort it is about.

The Rooted page had no equivalent issues — its CTA points at the live EasyShul
registration (verified 200).
