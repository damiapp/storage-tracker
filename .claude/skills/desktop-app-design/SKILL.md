---
name: desktop-app-design
description: Design rules for the Stasa Magacin desktop app (Electron, Windows + SteamOS/Steam Deck) and similar data-entry PC tools. Use before changing the look, layout, components, copy or interaction of app/index.html, adding a screen or dialog, or doing a redesign/restyle. Covers visual system, density, keyboard and controller input, states, copy in Serbian, and a review checklist.
---

# Desktop app design: Stasa Magacin

The app is a working tool used all day by a small shop team: find a product fast, change a
number, move stock between locations, trust that it saved. It should feel like a well-made
native utility, not a web page or a landing page. Every rule below serves speed, clarity and trust.

## 0. Before you touch anything

1. Read `app/index.html` (CSS variables at the top of `<style>`) and keep its existing system
   unless the person asked for a restyle. An edit keeps the look; a restyle replaces it whole.
2. Decide what the change is for in one sentence ("staff can see which shop is low at a glance").
   If it doesn't make a common task faster or clearer, don't add it.
3. Check both targets: Windows laptop ~1280-1920 px wide, mouse + keyboard; Steam Deck 1280x800,
   touch + controller, on-screen keyboard. Also 900 px and 420 px (window resized small).

## 1. Principles

- **The list is the product.** No hero, no banners, no dashboard tiles above it. Title bar, search,
  filters, then rows. The first screen shows real rows with real numbers.
- **One primary action per view** (here: "+ Dodaj proizvod"). Everything else is secondary or
  ghost. Destructive actions are never primary and need a second click or undo.
- **Direct manipulation over forms.** Change a number in place (+/-, click-to-type), not in a
  dialog. Dialogs are for rare things: new product, edit, transfer, restore.
- **Undo instead of "Are you sure?"** Every change goes to history and shows a toast with
  "Poništi". Confirm only when undo can't help (deleting everything, overwriting from a backup).
- **Status is always visible and honest.** Saved/not saved, where the data lives, how many items
  are shown of how many. Never fail silently: a save error is a loud toast that stays.
- **Density with air.** Work tools are dense. Rows ~56-64 px, 15-16 px body, tabular numbers.
  Use spacing and alignment to group, not boxes inside boxes.

## 2. Visual system

- **Colour.** One brand accent (magenta `--accent`, from the Stasa nail-polish world), neutrals
  tinted toward it, and semantic colours used only for meaning: `--warn` = low (1-3), `--bad` =
  zero/error, `--good` = increase/saved. Never decorate with semantic colours. A whole column of
  red zeros is noise: if a location is unused for a product, show it muted, not alarmed.
- **Themes.** Light and dark both follow `prefers-color-scheme`. Define every colour once as a
  variable; never hard-code a hex in a rule. Check contrast: text >= 4.5:1, large numbers and icons >= 3:1.
- **Type.** Body Manrope, numbers with `font-variant-numeric: tabular-nums`, mono only for codes/
  SKUs/paths. Four sizes max on a screen (e.g. 13 / 15 / 18 / 25). Nothing below 12 px; on the
  Deck prefer >= 14 px. Labels in sentence case; small uppercase headers only for table heads.
  Fonts are bundled in `app/fonts/` (offline). Never link Google Fonts or any CDN.
- **Shape.** Radius 10-14 px for controls and panels, 999 px for chips. One shadow style, used only
  for floating layers (dialog, toast). Borders 1 px `--line`.
- **Icons.** Inline SVG, 1.6-2 px stroke, `currentColor`. No emoji as icons. Every icon-only
  button has `aria-label` and a `title` tooltip.

## 3. Layout

- Max content width ~1240 px, centred, 16 px minimum side gutter.
- Sticky toolbar (search + filters) so search is always one keystroke away.
- Table rows: name column flexible (`minmax(0,1fr)`), number columns fixed and equal, headers
  centred over steppers. Long names wrap (`overflow-wrap:anywhere`), never truncate a product name.
- Breakpoints: <= 1000 px rows become cards with labelled cells (4 across); <= 720 px 2x2;
  nothing ever scrolls sideways.
- Dialogs: max 560-640 px wide, scroll inside, primary button bottom-right, destructive
  bottom-left, Esc and click-outside close, focus goes to the first field.

## 4. Input: keyboard, mouse, touch, controller

- Hit targets >= 40 px (44 px under 1000 px width / touch). Steppers are big enough for a thumb.
- Keyboard: `Ctrl+K` and `/` focus search, `Esc` clears search or closes the dialog, `Enter` saves
  a typed number, `Ctrl+Z` undoes. Tab order follows reading order. Visible `:focus-visible` ring
  in the accent on everything focusable, which also makes controller navigation (Steam Input
  mapped to arrows/Tab/Enter) usable.
- Search is forgiving: case/diacritics-insensitive (š=s, đ=dj), typo-tolerant, matches name,
  SKU, brand. Matched text highlighted.
- Never rely on hover alone for information or actions (the Deck has no hover).
- Number inputs: `inputmode="numeric"`, select-all on focus, reject negatives, no spinners.

## 5. States every view needs

Loading (real message, not a spinner alone), empty (says why + one action that fixes it),
no-results (offer "add as new product" and "search all categories"), error (what happened +
what to do), success (toast, 6 s, with undo), and "partially saved/recovered from backup".
Write each one; never leave a blank area.

## 6. Copy (Serbian, latinica)

- Short, concrete, verb-first: "Prebaci", "Sačuvaj kopiju", "Vrati iz kopije". Buttons say what
  happens, not "OK"/"Potvrdi".
- Use the shop's own words: Magacin, Shop, Belo stanje, Shop Novi Sad, šifra sa kase, kom.
- Numbers: thousands with dots (1.426), "kom." for pieces, correct plurals (1 promena,
  2 promene, 5 promena).
- One line of help where people first need it, never a paragraph. No exclamation marks, no
  marketing tone, no emoji.

## 7. Motion

Only to confirm an action (row flash after change, toast slide-in), 150-250 ms, ease-out.
Disable under `prefers-reduced-motion`. No animated backgrounds, no skeleton shimmer on local data.

## 8. Desktop-app specifics (Electron)

- Feels native: no browser menu, no text selection on chrome/buttons, no page reload shortcut,
  window size and maximised state remembered, single instance.
- The app works offline. Network use: the Supabase database for Shop Novi Sad (`app/config.js`; changes queue
  locally and sync later) and, only on an explicit click, the stasa.rs WooCommerce REST API from the main
  process (`electron/site.js`). Anything that changes the website goes through a preview the person confirms. Never add CDNs, fonts or analytics.
- Always show connection state honestly (the pill in the header: saved / sending / offline + count).
- Show where data lives and offer "Sačuvaj kopiju" / "Vrati iz kopije" / "Otvori folder" in a
  quiet place (footer or a settings view), never in the main toolbar.
- Large lists: render in pages (100 rows) or virtualise; typing in search must stay instant with
  1.500+ products.

## 9. Avoid (marks of generic machine-made UI)

Hero sections, gradient blobs, glassmorphism, big soft shadows on every card, purple/teal
default palettes, cards with a coloured accent bar, centred everything, monospace "eyebrow" labels,
01/02/03 numbering, emoji icons, dashboards of KPI tiles nobody asked for, settings toggles for
things with an obvious right default.

## 10. Review checklist (run before you finish)

1. Launch the app (`npm start`, or Playwright `_electron` under `xvfb-run`) and screenshot at
   1280x800 (Deck), 1600x900 and 900x700, in light and dark. Look at each one.
2. Can someone find "titanium 16", add 1 to Shop and undo it in under 5 seconds, keyboard only?
3. No console errors; no horizontal scroll at any width; every control reachable with Tab.
4. Every new string in Serbian latinica, consistent terms, correct plurals.
5. Data still loads from an older save (`migrate()` in index.html) and saving still works.
