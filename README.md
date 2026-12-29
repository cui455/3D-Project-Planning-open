# 3D Project Planning

An interactive, offline-first **3D Island World** project planning tool built with `three.js`. Each project is a distinct island on calm water, phases rise as terraced plateaus (with companion islets and cancelled zones), and work packages appear as low-poly buildings that reflect their status and deadlines.

The interface is bilingual: **English** is the default, and **German** is available from the top-left menu. The app ships as one self-contained HTML file that runs from `file://` with no network access at runtime.

## Interface

The top bar stays on a single row at every supported viewport:

- **⋯ menu** on the left for editing, 3D display, export, the embedded guide, and language
- **Breadcrumb** in the centre, showing World or the current project, phase, and work package
- **Four view tabs** on the right: **Island World**, **Due List**, **Kanban**, and **Timeline**

Selecting an island, plateau, or building opens the **right-hand inspector**. Its header shows the object number (`P1`, `2`, `2.3`) used on the 3D flags, and while it is open the 3D view centres on the free area to its left. If you have rotated or tilted the view, clicking an object keeps your viewing angle and only resets the distance; the world overview restores the standard view. Any visible part of a building or plateau is clickable, as are the floating labels; the frontmost object is always the one selected. Checklist, history, link and decision entries expand to their full text on click; lists that overflow keep a visible scrollbar. Work packages use four tabs — **Overview**, **Tasks**, **Planning**, and **History**. Projects and phases show **Overview** and **Planning**. The panel can collapse to a slim tab and expand again.

### Views

- **Island World**: the 3D archipelago. Islands are projects, plateaus are phases, and buildings are work packages. Number flags show project, phase, and work-package numbers (for example `P1`, `2`, `2.3`).
- **Due List**: work packages sorted by urgency (overdue, due soon, planned, no due date, done, cancelled).
- **Kanban**: work packages grouped by status, with status changes on the board.
- **Timeline**: a mini Gantt chart. Drag a bar to move dates, or drag its edges to change start and end.

Selection is synchronised across views: an object chosen in 3D is highlighted and scrolled into view when you switch tabs, and clicking an item in Due List, Kanban, or Timeline focuses it.

### Language

Open the **⋯** menu at the top left and choose **EN · English** (default) or **DE · Deutsch**. The choice is stored in the browser and switches the interface live, including tabs, menus, dates, and the inspector, without a reload.

### Welcome window

On the very first start a welcome window offers the language choice, explains the app in a few lines and lets you **start with the sample world** or **start with an empty world** (which opens **Manage** for your first project). It also links to the guide. Reopen it any time with **⋯ › Guide & Help › Show welcome window**; if you already have your own world, replacing it takes a second click and is backed up first.

### Guide & Help

The same **⋯** menu opens **Guide & Help** / **Anleitung & Hilfe**. The embedded guide has five sections in both languages:

1. Quick start & 3D navigation
2. Views & synchronisation
3. Editing objects
4. Search, cockpit & export
5. Keyboard & accessibility

Close the guide with Escape, the close button, or a click on the backdrop.

### Editing, search, and export

From the **⋯** menu you can also:

- **Manage (+ New)** — create projects, phases, work packages, and trade routes, or start from a template
- **Search & Filter** — find items by text, project, category, status, priority, deadline, milestones, or blocked state
- **Today & 7 Days** — open the cockpit of overdue items, the next seven days, upcoming milestones, and blocked work packages
- **World Overview**, **Trade Routes**, **Pulse off**, **Hide cancelled**, and **Legend**
- **Calendar (.ics)** — export selected or all open dates
- **Export JSON** / **Import JSON** — save or restore a backup file

Menu items explain themselves on hover; **⋯ › Menu help on hover** (below Guide & Help, on by default) turns this off. **Manage** closes on Esc or a click elsewhere; **Search & Filter** closes on Esc or ×. **Due List**, **Kanban** and **Timeline** close with ×, back to the Island World. Project colours come from 16 swatches or, via **+**, the system colour palette, which stays open while you try colours (they apply live; one undo step per opening).

**Pulse off** (German: *Bewegung aus*) freezes 3D animations (water, beacons, flags, boats) while camera navigation stays available.

### Undo, backups, and safe import

- **Undo / Redo** — `⌘Z` / `Ctrl+Z` and `⇧⌘Z` / `Ctrl+Y` (or the ⋯ menu) step through up to 60 changes. Inside text fields the browser's own undo stays in charge.
- **Backups** — the app keeps up to 12 automatic snapshots in the browser: at start, at most every 30 minutes while you work, and before every import, reset, or restore. **⋯ › Backups** lists them; two clicks restore one.
- **Safe import** — **Import JSON** first shows what the file contains and what it replaces, and asks for confirmation.
- **Export reminder** — the save status recommends a file export (`⌘S`) when none was made in the last 7 days. Browser storage is not a backup.

### Keyboard shortcuts

Active when no text field has focus:

| Key | Action |
|---|---|
| `1` – `4` | Island World, Due List, Kanban, Timeline |
| `F` or `/` | Search & Filter |
| `T` | Today & 7 Days |
| `N` | Manage (+ New) |
| `W` | World overview |
| `?` | Guide & Help |
| `⌘Z` / `⇧⌘Z` | Undo / Redo |
| `⌘S` | Export JSON (works everywhere) |
| `Esc` | Close menus and dialogs |

### Date rules

- Only real calendar days are accepted (no 31 February).
- A start date after the due date is rejected for projects, phases, and work packages, with a visible message.
- A work package cannot be scheduled before the due date of a predecessor it depends on; the app explains why instead of silently ignoring the change.

## Sample projects

The built-in workspace uses four neutral sample projects:

- Solar Watch Launch
- Mobile App v2.0
- Customer Portal Redesign
- Office Relocation

Work-package statuses are Open, In Progress, Done, and Cancelled. Red, yellow, and green stay reserved for deadline and completion cues.

## Quick Start (No Build Required)

1. Download or clone this repository.
2. Open `3d-project-planning.html` directly in a modern browser (Safari, Chrome, Firefox, Edge) via `file://`.
3. Explore the sample projects, or use **⋯ › Manage (+ New)** to create your own and export them as a `.json` file.

The page is a single offline file. Its Content Security Policy uses SHA-256 hashes for the inline script and style, and the app makes no external network requests at runtime.

## Build & Test From Source

Dependencies are pinned to exact versions in `package.json` and recorded in `package-lock.json`. Install from the lockfile so every checkout uses the same verified tree:

```bash
npm ci
npm audit
npm run build
npm test
```

- `npm ci` installs the exact versions from `package-lock.json` and fails if `package.json` and the lockfile disagree.
- `npm audit` reports known vulnerabilities in the installed dependency tree. Resolve any critical or high findings before shipping a build.
- `npm run build` bundles `src/` and `three` into the standalone, CSP-hardened `3d-project-planning.html`. Re-run it after dependency or source changes and confirm the generated file matches the committed artifact.
- `npm test` runs these suites:
  - `test-model.mjs` — fast logic tests for the data model (date validation, start/due rules, predecessor limits, effort/budget on creation, lossless export/import).
  - `test-webkit.mjs` — WebKit (`file://`) checks for file size, CSP integrity, the EN/DE language switch, the embedded guide, the single-row header, the inspector, view synchronisation, offline behaviour, and zero external requests.
  - `test-fixes.mjs` — WebKit checks that plateaus and buildings never sink into the terrain, object numbers in the inspector, click areas and clickable labels, menu hover help, centring beside the inspector, the colour picker (including that the palette stays open), expandable entries, closing Manage / Search & Filter and the 2D views, the shared panel alignment, and that detailed houses stay cheap to draw (merged parts, detail levels, no leaks on rebuild), and that trees stand on the ground and plateaus stay below the bridge decks, that nothing sticks out of the bridge decks, that no water shows inside the boats, that the Manage tabs fit their labels, that trade routes keep clear of other islands, that construction sites, plots, ruins, milestones, lighthouses, piers and boats stay cheap to draw, and that the cloud image has no stray lines.
  - `test-camera.mjs` — WebKit check that clicking an object keeps a user-chosen viewing angle and only resets the distance (standard view when untouched or after the world overview), and that wheel zoom glides smoothly with every step drawn, and that the world overview shows every island completely (4 and 12 islands, several window sizes, after resizing).
  - `test-welcome.mjs` — WebKit check of the welcome window: first start only, language choice, sample and empty world, access through the guide, and protection of existing data.
  - `test-features.mjs` — WebKit checks for undo/redo, import confirmation, backups, keyboard shortcuts, protection of user texts from translation, render-on-demand, and a scan that the English UI contains no untranslated German.

## Source layout

```
src/
├── main.js               Entry point: wires model, 3D scene and UI; undo/redo history; autosave & backups
├── data.js               Data model, validation, templates, dependencies, date rules
├── dates.js              Calendar-day validation, due-date states, date formatting
├── store.js              localStorage / IndexedDB persistence, automatic backups, file export
├── layout.js             Island, terrace and building positions (terraces always above the terrain)
├── terrain.js            Pure terrain height profile shared by layout and 3D scene
├── scene.js              3D core: rebuild, input, camera, focus, animation, render-on-demand loop
├── scene-common.js       Shared 3D helpers and geometries
├── scene-environment.js  Renderer, lights, water, sky, clouds
├── scene-islands.js      Terrain, lighthouses, harbours, terraces, bridges, paths, scenery
├── scene-buildings.js    Work-package buildings, trade routes, selection ring
├── scene-house.js        Finished house (status Done): merged, shared geometries with near/far detail levels
├── scene-nature.js       Trees, grass tufts and phase plateaus (dry-stone walls, coping stones)
├── scene-sites.js        Construction site, building plot, ruin and milestone (shared geometries, near/far detail levels)
├── route-layout.js       Rearranges islands so that no trade route crosses an island in between
├── scene-harbor.js       Lighthouse, pier, sailing boat and the wooden footbridge to side islands
├── scene-bridges.js      Stone arch bridges between plateaus and between islands (one continuous body each)
├── scene-parts.js        Helper that merges many small parts into one geometry
├── ui.js                 UI core: header, menu, view switching, layout
├── ui-common.js          Shared UI helpers and option lists
├── ui-dialogs.js         Welcome window, calendar export, import confirmation, backups dialog, keyboard shortcuts
├── ui-filter-cockpit.js  Search & Filter, 2D views, Today & 7 Days
├── ui-manage.js          Manage panel (create and delete)
├── ui-sidepanel.js       Right-hand inspector
├── ui-labels.js          Legend, map labels, hover tooltip
├── views.js              Due List, Kanban and Timeline renderers
├── i18n.js               EN/DE translation layer and embedded guide
├── ics.js, datepicker.js Calendar export and in-app date picker
├── template.html, style.css, sample-data.json
```

**Translations:** the UI source strings are German; `i18n.js` maps them to English. Add an entry there for every new UI text — `test-features.mjs` fails if German text shows up in the English UI. Names, descriptions, notes and other user content are never translated.

**Performance:** the 3D world is rebuilt only when something visible changes (names, status, due-date state, milestones, priorities, blocking, trade routes). It is redrawn only while the camera moves or animations run, and pauses completely behind the 2D views. Finished houses share a few merged geometries (about six draw calls per house) and switch to a simpler version at a distance. Trees and grass are instanced; plateau and bridge shapes are cached between rebuilds.

## JSON Save / Load Format

Use **⋯ › Export JSON** to save the workspace as `3d-project-planning-state-YYYY-MM-DD.json`. Top-level fields:

```json
{
  "app": "3d-project-planning",
  "schemaVersion": 1,
  "savedAt": "2026-12-23T08:30:00.000Z",
  "projects": [
    {
      "id": "proj-solar-watch",
      "name": "Solar Watch Launch",
      "shortName": "Solar Watch Launch",
      "color": "#4f8cff",
      "description": "Hardware design, firmware certification, and global launch of the next-generation solar smartwatch.",
      "pos": { "x": -38.5, "z": -15.5 },
      "phases": [
        {
          "id": "proj-solar-watch-ph1",
          "name": "Phase 1 – Concept & Design",
          "kind": "main",
          "description": "Industrial design, ergonomics, and solar dial optics.",
          "aps": [
            {
              "id": "sw-wp-1",
              "name": "Finalize titanium case geometry",
              "status": "erledigt",
              "due": "2026-11-28",
              "description": "CAD sign-off for 42 mm bezel and crown assembly.",
              "note": "",
              "statusLog": []
            }
          ]
        }
      ]
    }
  ],
  "tradeRoutes": []
}
```

Supported work package statuses: `"offen"` (Open), `"in_arbeit"` (In Progress), `"erledigt"` (Done), `"entfallen"` (Cancelled), `""` (No status).  
Supported phase kinds: `"main"`, `"side"`, `"entfallen"`.

## Privacy & Offline Architecture

All data stays on your device. The app makes no HTTP requests, loads no external fonts or scripts, and never transmits project data. Persistence uses `localStorage` with an IndexedDB fallback, plus optional JSON export and import.

## License

This project is licensed under the [MIT License](LICENSE), © 2026 cui455. The bundled `three.js` library is also MIT-licensed; both licence notices, including the warranty disclaimer, are included at the top of the script in the built HTML file.
