# Brand (Cirrus Cc) and the app.cirruscc.com switch

_Moved verbatim from CLAUDE.md on 2026-12-04. "Above"/"below" in these notes may point to a section now in another file — grep `docs/notes/` and `CLAUDE.md` for the heading._

## Brand: Cirrus Cc (renamed from Horizon COMPASS, Oct 2026)
Full rename, from the Claude Design handoff kept verbatim in `brand/source/`
(its `README.md` has the rules: name "Cirrus Cc", never "CC"; caps contexts
"CIRRUS Cc"; tagline "Consultant to client, in real time"; tokens; minimum
sizes). **"PI Registry"**, an older name still in some visible strings, went too.
- **`tools/build-brand.py`** writes `brand/*.svg`: the handoff's symbol, favicon
  and app icon with their 8 KB C2PA metadata stripped, and the lockups and
  wordmarks **rebuilt from the reference HTML's spacing rules with the text
  outlined** (Michroma / Saira 300 shaped by HarfBuzz; `pip install fonttools
  uharfbuzz`). Not the handoff's lockup SVGs: those set live text at
  approximate positions, and with the real fonts the horizontal lockup's
  subtitle overran its viewBox ("STAKEHOLDER MANAGEME"). Outlined text is also
  the only kind an `<img src="data:…svg">`, a print view or Word can draw —
  none of them can load a web font. Verified by overlaying the reference HTML,
  rendered with the real fonts, in difference mode.
- **`tools/render-brand-png.js`** writes `brand/png/`: the letterhead mark
  (2100 px, transparent) and the 180 px apple-touch tile (square and
  full-bleed — iOS rounds it and paints transparency black).
- Where each copy lives (all asserted byte-equal to `brand/` by
  `test/tests/65-cirrus-brand.test.js`): favicon in all four apps; desktop
  sidebar + sign-in = stacked reversed lockup inline (sidebar 186 px wide, the
  width that keeps the subtitle at the brief's 8 px minimum); quick-report
  header `window._srHeader` = horizontal light lockup at 70 px tall; mobile
  header, portal top bar = reversed wordmark only and importer header = light
  wordmark (the brief: wordmark only on bars under ~200 px); sign-in screens
  carry the tagline in Saira italic (loaded from Google Fonts, the only live
  brand text); the portal top bar has the Sky "You're cc'd on this project"
  indicator (hidden under 768 px). **.docx**: `image3.png` in Sunrise Alt and
  UDOT via `node tools/swap-letterhead-logo.js <brand> brand/png/cirrus-cc-lockup-horizontal-light.png --drawing 2`
  (the tool now takes `--drawing N`; it used to touch only the first picture).
  The Sunrise template's letterhead is one banner with no product mark.
- **Deliberately NOT renamed:** localStorage keys `compass_claude_api_key_v2` /
  `compass_report_branding` (renaming signs everyone out of their saved AI key
  and letterhead choice), the close-out intake's internal `kind: 'compass'`,
  Supabase names and the repo name. App links moved to `app.cirruscc.com` on
  2026-10-06 (below); old `putzke.github.io/pi-registry/…` links forward. Demo-seed portal logins use
  `@cirruscc.com` addresses since Oct 2026 (the seed still purges the old
  `@horizoncompass.com` ones; the live rows were renamed in place).

### Switching to app.cirruscc.com — SWITCHED 2026-10-06
Done: Wix DNS `CNAME app → putzke.github.io` and the GitHub domain-verification
TXT `_github-pages-challenge-putzke` (both added through the Wix connector's
account-level DNS API, which works), `cirruscc.com` verified on GitHub, the repo's custom domain set with HTTPS
enforced (GitHub committed `CNAME`; test 65 asserts it), `APP_BASE_URL` flipped
in both files. Supabase URL configuration (step 3) saved by Jeff the same day;
the Maps key referrer (step 4) added too (the Map view stayed blank until it
was; `window.gm_authFailure` now says so on screen).
**The marketing site** is `putzke/cirruscc-website` (renamed from
`horizoncompass`), served at `www.cirruscc.com`: Wix DNS `CNAME www →
putzke.github.io` and the root `A` records → GitHub's 185.199.108–111.153, so
bare `cirruscc.com` forwards to www. Wix's own records for both were replaced
2026-10-06 (no Wix site was attached). The original checklist, kept for reference:

#### The original plan (Oct 2026)
`cirruscc.com` is owned; DNS is not pointed yet. The app address is ONE constant,
`APP_BASE_URL`, in `index.html` (portal share links) and `client-portal.html`
(`PORTAL_URL`, the sign-in email's redirect), asserted equal by test 65.
Flipping it early breaks two live things: every portal link copied after the
flip points at an address that doesn't resolve, and client email sign-in lands
on it too. Order:
1. **DNS** (at the registrar): `CNAME app → putzke.github.io`. The marketing
   site `www.cirruscc.com` is a SEPARATE site — GitHub Pages serves one custom
   domain per repo, so it needs its own repo (or wherever it's built).
2. **GitHub → putzke/pi-registry → Settings → Pages → Custom domain:**
   `app.cirruscc.com`; wait for the certificate, tick **Enforce HTTPS**. This
   commits a `CNAME` file, and from then on `putzke.github.io/pi-registry/…`
   redirects to `app.cirruscc.com/…`, so links already sent keep working.
   Don't add the `CNAME` file before step 1 resolves — it redirects the
   working address to a dead one.
3. **Supabase → Authentication → URL Configuration:** Site URL
   `https://app.cirruscc.com`; Redirect URLs add
   `https://app.cirruscc.com/client-portal.html` (keep the old one a while).
4. **Google Cloud → the Maps/Places API key:** if it's restricted by HTTP
   referrer, add `https://app.cirruscc.com/*`, or the Map view and address
   autocomplete stop working on the new address.
5. **Flip `APP_BASE_URL`** in both files to `https://app.cirruscc.com`, run the
   suite, push.
6. **Tell staff:** browser storage is per-address, so on the new address each
   person signs in again and re-enters their Claude API key and letterhead
   choice (Settings). Data in Supabase is unaffected.


## Visual accessibility: text size, Large text, contrast (RELEASED 2026-12-04, Jeff)
Jeff, 2026-12-04: staff found the faint red-on-black hard to read; the app
should meet WCAG 2.1 AA and the text should be bigger where layout allows.
The logo / brand corner (top left) was deliberately NOT changed.

- **Sizes.** Every UI `font-size:Npx` became `calc(Mpx*var(--fs,1))` with one
  step up for small text: under 12 → 12, 12 → 13, 13 → 14, 14 and up
  unchanged (body is 14). Done by script over `index.html` (1250 sizes),
  `mobile.html` (210) and `importer.html` (115). NOT touched in
  `index.html`: report / print / document builders (the `_rpt*`, `_co*`,
  `generate*`, `print*`, `export*` family, `renderLivePreview`,
  `showInlineReport`, `_buildArchiveHTML`, the `.co-*`/`.rpt-frame`/`.rp-`
  CSS) and any line drawing on `background:#fff`. Those are client
  documents, laid out to the page. `client-portal.html` is untouched.
- **Large text.** `--fs` is 1 normally, 1.15 with Large (`CC_TEXT_LARGE`).
  One `TEXT SIZE (begin)…(end)` script block in each of the three apps
  (`ccApplyTextSize`), run in `<head>` so there is no flash. Same key
  `cc_text_size` = `'large'` in all three — one browser, one choice. Desktop:
  Settings → Your account → Text size (Normal / Large, `setTextSize`).
  Mobile: a "Large text" button under the dashboard, above "Use full desktop
  site". Importer: a "Large text" button in the header. Scaling only text (not
  CSS `zoom`) keeps Google Maps clicks and fixed column widths right.
- **Contrast — dark desktop.** New tokens `--red-tx:#FF8A80`,
  `--green-tx:#4CD69A`; `--sky-lt` is now `#7DB8F0` (was #4A9BE8). Every text
  use of `var(--red)` / `var(--green)` / `#28A870` moved to them (including
  the issue STATUS_COLORS / PRIORITY_COLORS maps and conditional
  `color:${…}` expressions). Amber nav badges have navy text (white on amber
  was 2.2:1). `.btn-success` (Resolve / Fulfil) is `#1B7A50`. Avatar palette
  `ACOLORS` lightened. `#f87171`, `#e66767`, `#d94040` text brightened.
  `.btn-primary:hover` is `#2470C4` (white on the new sky-lt would fail).
  The disabled Tribal nav item carries `aria-disabled="true"`.
- **Contrast — light apps.** Mobile: `--sky #1E6CC0`, `--green #137049`,
  `--text3 #5A6576`, new `--amber-tx #9A5B00` for amber text, darker avatar
  palette. Importer: `--sky #1E6CC0`, `--fog #5B6678`.
- **Guard:** `test/tests/147-contrast.test.js` (axe-core in
  `test/package.json`) — every desktop view at normal and Large, every mobile
  screen, the three importer tabs. 473 failures before, 0 after. Set
  `CONTRAST_DUMP=<file>` to write the full list when it fails.
  `test/tests/19-map-parcels.test.js`'s info-window regex accepts the calc().
