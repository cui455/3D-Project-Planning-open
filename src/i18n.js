// Language layer for the public edition: English (default) and German.
// The UI source strings are German; when English is active, rendered DOM text and
// attributes are translated through a dictionary plus pattern rules. A MutationObserver
// translates newly rendered content, so switching is instant and needs no reload.

export const LANG_KEY = '3d-project-planning.lang';
const SUPPORTED = ['en', 'de'];

function readStoredLang() {
  try {
    const v = window.localStorage.getItem(LANG_KEY);
    if (SUPPORTED.includes(v)) return v;
  } catch (_) { /* storage unavailable */ }
  return 'en';
}

let currentLang = readStoredLang();
export function getLang() { return currentLang; }

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_EN_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatDateForLang(iso, germanFormatted) {
  if (currentLang !== 'en') return germanFormatted;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return germanFormatted;
  return Number(m[3]) + ' ' + MONTHS_EN[Number(m[2]) - 1] + ' ' + m[1];
}

// German -> English dictionary (exact match of a trimmed text node / attribute)
const EN = {
  'Interaktive 3D-Projektplanung': 'Interactive 3D project planning',
  // Rückgängig / Wiederholen, Sicherungen, Import-Rückfrage
  'Letzte Änderung rückgängig machen (⌘Z / Strg+Z)': 'Undo the last change (⌘Z / Ctrl+Z)',
  'Rückgängig gemachte Änderung wiederholen (⇧⌘Z / Strg+Y)': 'Redo the undone change (⇧⌘Z / Ctrl+Y)',
  'Rückgängig': 'Undo',
  'Wiederholen': 'Redo',
  'Rückgängig gemacht.': 'Undone.',
  'Nichts zum Rückgängigmachen.': 'Nothing to undo.',
  'Wiederholt.': 'Redone.',
  'Nichts zum Wiederholen.': 'Nothing to redo.',
  'Sicherungen': 'Backups',
  'Automatische Sicherungen ansehen und wiederherstellen': 'View and restore automatic backups',
  'Datei-Export empfohlen': 'file export recommended',
  'Noch nie als Datei exportiert – ⋯ › JSON exportieren (⌘S)': 'Never exported as a file – ⋯ › Export JSON (⌘S)',
  'Ersetzen & laden': 'Replace & load',
  // Menü-Hilfe (Mouseover)
  'Menü-Hilfe beim Überfahren': 'Menu help on hover',
  'Macht die letzte Änderung rückgängig (⌘Z / Strg+Z).': 'Undoes the last change (⌘Z / Ctrl+Z).',
  'Stellt eine rückgängig gemachte Änderung wieder her (⇧⌘Z / Strg+Y).': 'Restores an undone change (⇧⌘Z / Ctrl+Y).',
  'Neue Projekte, Phasen, Arbeitspakete und Handelsrouten anlegen oder löschen (Taste N).': 'Create or delete projects, phases, work packages and trade routes (key N).',
  'Arbeitspakete nach Text, Projekt, Status, Priorität oder Frist suchen und filtern (Taste F).': 'Search and filter work packages by text, project, status, priority or deadline (key F).',
  'Überfällige Termine, die nächsten 7 Tage, Meilensteine und Blockaden auf einen Blick (Taste T).': 'Overdue dates, the next 7 days, milestones and blockers at a glance (key T).',
  'Kamera zurück zur Übersicht aller Inseln (Taste W).': 'Camera back to the overview of all islands (key W).',
  'Zeigt oder verbirgt die Verbindungen (Schnittstellen) zwischen Projekten.': 'Shows or hides the connections (interfaces) between projects.',
  'Stoppt alle Animationen – Wasser, Baken, Fahnen und Boote stehen still.': 'Stops all animations – water, beacons, flags and boats stand still.',
  'Blendet entfallene Phasen und Arbeitspakete in der 3D-Welt aus.': 'Hides cancelled phases and work packages in the 3D world.',
  'Erklärt Farben, Gebäude und Symbole der Inselwelt.': 'Explains the colours, buildings and symbols of the island world.',
  'Termine als Kalenderdatei (.ics) exportieren – für Apple Kalender, Outlook & Co.': 'Export dates as a calendar file (.ics) – for Apple Calendar, Outlook & co.',
  'Speichert den kompletten Stand als JSON-Datei – dein echtes Backup (⌘S).': 'Saves the complete state as a JSON file – your real backup (⌘S).',
  'Lädt einen gespeicherten JSON-Stand. Vorher kommt eine Rückfrage.': 'Loads a saved JSON state. You are asked to confirm first.',
  'Automatische Sicherungen im Browser ansehen und wiederherstellen.': 'View and restore automatic backups in the browser.',
  'Öffnet die Anleitung mit allen Funktionen und Tastaturkürzeln (Taste ?).': 'Opens the guide with all features and keyboard shortcuts (key ?).',
  'Schaltet diese Erklärungen beim Überfahren der Menüpunkte ein oder aus.': 'Turns these explanations on menu hover on or off.',
  'Farbe wählen': 'Choose colour',
  'Eigene Farbe aus der Farbpalette wählen': 'Choose a custom colour from the colour palette',
  'Suche & Filter schließen (Esc)': 'Close Search & Filter (Esc)',
  'Suche & Filter schließen': 'Close Search & Filter',
  'Der Import ersetzt den kompletten aktuellen Stand.': 'The import replaces the entire current state.',
  'Datei': 'File',
  'Gespeichert am': 'Saved on',
  'Inhalt der Datei': 'File contents',
  'Aktueller Stand': 'Current state',
  'Der aktuelle Stand wird vorher automatisch gesichert (⋯ › Sicherungen) und lässt sich mit Rückgängig (⌘Z) zurückholen.': 'The current state is backed up automatically first (⋯ › Backups) and can be brought back with Undo (⌘Z).',
  // Willkommensfenster
  'Willkommen bei 3D Project Planning': 'Welcome to 3D Project Planning',
  'Projektplanung mit 3D-Darstellung für eine bessere Übersicht.': 'Project planning with a 3D view for a better overview.',
  'Jede Insel ist ein Projekt, jedes Plateau eine Phase und jedes Gebäude ein Arbeitspaket.': 'Each island is a project, each plateau a phase and each building a work package.',
  'Die mitgelieferte Inselwelt ist ein Muster. Du kannst sie beliebig verändern oder mit einer komplett leeren Welt starten.': 'The built-in island world is a sample. You can change it however you like or start with a completely empty world.',
  'Mit meiner Welt weitermachen': 'Continue with my world',
  'Schließt dieses Fenster, deine Daten bleiben unverändert.': 'Closes this window; your data stays unchanged.',
  'Mit der Musterwelt starten': 'Start with the sample world',
  'Vier Beispielprojekte zum Ausprobieren und Verändern.': 'Four sample projects to explore and change.',
  'Mit einer leeren Welt starten': 'Start with an empty world',
  'Ohne Beispiele – du legst gleich dein erstes Projekt an.': 'No samples – you create your first project right away.',
  'Aktuelle Welt wirklich ersetzen? (Klick)': 'Really replace the current world? (click)',
  'Vor dem Ersetzen wird die aktuelle Welt automatisch gesichert (⋯ › Sicherungen).': 'The current world is backed up automatically before it is replaced (⋯ › Backups).',
  'Dieses Fenster findest du jederzeit wieder unter ⋯ › Anleitung & Hilfe.': 'You can reopen this window any time under ⋯ › Guide & Help.',
  'Beim Start': 'At start',
  'Automatisch': 'Automatic',
  'Vor Import': 'Before import',
  'Vor Zurücksetzen': 'Before reset',
  'Vor Wiederherstellung': 'Before restore',
  'Wiederherstellen': 'Restore',
  'Wirklich? (Klick)': 'Really? (click)',
  'Die App sichert deinen Stand automatisch im Browser: beim Start, höchstens alle 30 Minuten sowie vor Import, Zurücksetzen und Wiederherstellen.': 'The app backs up your state automatically in the browser: at start, at most every 30 minutes, and before import, reset and restore.',
  'Noch keine Sicherungen vorhanden.': 'No backups yet.',
  'Sicherungen liegen nur in diesem Browser. Für ein echtes Backup regelmäßig ⋯ › JSON exportieren (⌘S).': 'Backups live only in this browser. For a real backup, use ⋯ › Export JSON (⌘S) regularly.',
  'Sicherung nicht gefunden.': 'Backup not found.',
  'Startdatum darf nicht nach dem Fälligkeitsdatum liegen – Änderung nicht übernommen.': 'The start date must not be after the due date – change not applied.',
  'z. B. 2.5': 'e.g. 2.5',
  'z. B. 1500': 'e.g. 1500',
  'Menü': 'Menu',
  'Filter aktiv – Suche & Filter öffnen': 'Filter active – open Search & Filter',
  'Hauptmenü': 'Main menu',
  'Bearbeiten & Ansichten': 'Edit & Views',
  'Verwalten (+ Neu)': 'Manage (+ New)',
  'Suche & Filter': 'Search & Filter',
  'Heute & 7 Tage': 'Today & 7 Days',
  '3D-Darstellung': '3D Display',
  'Welt-Übersicht': 'World Overview',
  'Handelsrouten': 'Trade Routes',
  'Bewegung aus': 'Pulse off',
  'Entfallene ausblenden': 'Hide cancelled',
  'Entfallene Phasen und APs ausblenden': 'Hide cancelled phases and work packages',
  'Legende': 'Legend',
  'Export & Daten': 'Export & Data',
  'Kalender (.ics)': 'Calendar (.ics)',
  'Kalenderexport (.ics) mit Auswahl-Abfrage öffnen': 'Open calendar export (.ics) with scope selection',
  'JSON exportieren': 'Export JSON',
  'JSON importieren': 'Import JSON',
  'Stand als JSON-Datei speichern (z. B. iCloud Drive)': 'Save state as a JSON file (backup)',
  'Gespeicherten JSON-Stand laden (z. B. aus iCloud Drive)': 'Load a saved JSON state (backup)',
  'Anleitung & Hilfe': 'Guide & Help',
  'Bereit': 'Ready',
  'Navigation': 'Navigation',
  'Ansicht wählen': 'Choose view',
  'Inselwelt': 'Island World',
  'Terminliste': 'Due List',
  'Zeitleiste': 'Timeline',
  'Zeitleiste (Mini-Gantt)': 'Timeline (mini Gantt)',
  'Suche und Filter': 'Search and filter',
  'Heute und 7 Tage Cockpit': 'Today and 7 days cockpit',
  'Terminliste, Kanban und Zeitleiste': 'Due list, Kanban and timeline',
  'Projekte, Phasen und Arbeitspakete verwalten': 'Manage projects, phases and work packages',
  'Weltkarte': 'World',
  'Welt': 'World',

  // statuses / priorities / terms
  'Offen': 'Open',
  'In Arbeit': 'In Progress',
  'Erledigt': 'Done',
  'Entfallen': 'Cancelled',
  'Ohne Status': 'No status',
  'Offen (Bauplatz)': 'Open (building plot)',
  'In Arbeit (Baustelle)': 'In Progress (construction site)',
  'Erledigt (Gebäude)': 'Done (finished building)',
  'Keine Priorität': 'No priority',
  'Niedrig': 'Low',
  'Mittel': 'Medium',
  'Hoch': 'High',
  'Keine': 'None',
  'Überfällig': 'Overdue',
  'Bald fällig (0–7 Tage)': 'Due soon (0–7 days)',
  'Geplant': 'Planned',
  'Ohne Termin': 'No due date',
  'Hauptphase (Terrasse)': 'Main phase (terrace)',
  'Begleit-Phase (Neben-Insel)': 'Companion phase (side islet)',
  'Entfallen (Brache)': 'Cancelled (fallow)',

  // categories & templates
  'Produkt': 'Product',
  'Betrieb': 'Operations',
  'Sonstiges': 'Other',
  'Leer (1 Phase)': 'Empty (1 phase)',
  'Erster Schritt': 'First step',
  'Software- / Tool-Projekt': 'Software / Tool Project',
  'Phase 1 – Konzept': 'Phase 1 – Concept',
  'Anforderungen & Scope klären': 'Clarify requirements & scope',
  'Architektur & Datenmodell festlegen': 'Define architecture & data model',
  'Konzept-Freigabe': 'Concept approval',
  'Phase 2 – Umsetzung': 'Phase 2 – Implementation',
  'Kernlogik implementieren': 'Implement core logic',
  'Benutzeroberfläche umsetzen': 'Build user interface',
  'Daten-Import/-Export einbauen': 'Add data import/export',
  'Phase 3 – Test & Abnahme': 'Phase 3 – Testing & Acceptance',
  'Automatisierte Tests & Sicherheitsprüfung': 'Automated tests & security check',
  'Abnahme & Fehlerbehebung': 'Acceptance & bug fixing',
  'Phase 4 – Betrieb & Doku': 'Phase 4 – Operations & Docs',
  'Dokumentation / README finalisieren': 'Finalize documentation / README',
  'Auslieferung & Backup-Routine': 'Delivery & backup routine',
  'Produkt-Launch': 'Product Launch',
  'Phase 1 – Konzept & Design': 'Phase 1 – Concept & Design',
  'Zielgruppe & Anforderungen klären': 'Clarify target group & requirements',
  'Design & Prototyp freigeben': 'Approve design & prototype',
  'Phase 2 – Entwicklung & Produktion': 'Phase 2 – Development & Production',
  'Prototypen bauen & testen': 'Build & test prototypes',
  'Lieferanten & Produktion planen': 'Plan suppliers & production',
  'Phase 3 – Marketing & Vertrieb': 'Phase 3 – Marketing & Sales',
  'Launch-Kampagne vorbereiten': 'Prepare launch campaign',
  'Vertriebskanäle einrichten': 'Set up sales channels',
  'Phase 4 – Launch': 'Phase 4 – Launch',
  'Marktstart': 'Market launch',
  'Feedback auswerten & nachsteuern': 'Evaluate feedback & adjust',
  'Veranstaltung / Konferenz': 'Event / Conference',
  'Phase 1 – Planung': 'Phase 1 – Planning',
  'Termin, Budget & Ziel festlegen': 'Define date, budget & goal',
  'Location auswählen & buchen': 'Select & book venue',
  'Phase 2 – Programm & Partner': 'Phase 2 – Programme & Partners',
  'Programm & Speaker festlegen': 'Define programme & speakers',
  'Sponsoren & Dienstleister gewinnen': 'Win sponsors & service providers',
  'Phase 3 – Einladung & Organisation': 'Phase 3 – Invitations & Organisation',
  'Einladungen versenden & Anmeldungen verwalten': 'Send invitations & manage registrations',
  'Technik & Catering organisieren': 'Organise tech & catering',
  'Phase 4 – Durchführung & Nachbereitung': 'Phase 4 – Delivery & Follow-up',
  'Veranstaltungstag': 'Event day',
  'Feedback auswerten & Danksagungen': 'Evaluate feedback & send thank-you notes',
  'Vorlage:': 'Template:',

  // colours
  'Kornblumenblau': 'Cornflower blue', 'Korallenorange': 'Coral orange', 'Violett': 'Violet', 'Eis-Cyan': 'Ice cyan',
  'Magenta': 'Magenta', 'Lavendel': 'Lavender', 'Himmelblau': 'Sky blue', 'Bernstein': 'Amber', 'Farbe': 'Colour',
  'Königsblau': 'Royal blue', 'Petrol': 'Petrol', 'Indigo': 'Indigo', 'Purpur': 'Purple', 'Fuchsia': 'Fuchsia',
  'Himbeere': 'Raspberry', 'Kupfer': 'Copper', 'Walnuss': 'Walnut',

  // save status / files
  'Speicher gesperrt (Datei nutzen)': 'Storage blocked (use file)',
  'Gespeichert': 'Saved',
  'Datei konnte nicht gelesen werden.': 'The file could not be read.',
  'Die Datei enthält kein gültiges JSON-Objekt.': 'The file does not contain a valid JSON object.',
  'Feld „projects“ fehlt oder ist keine Liste.': 'Field "projects" is missing or not a list.',
  'Ungültige JSON-Datei (Syntaxfehler beim Lesen).': 'Invalid JSON file (syntax error while reading).',

  // filter
  'Suchen (AP, Notiz, Checkliste, Projekt, Phase)…': 'Search (WP, note, checklist, project, phase)…',
  'Freitextsuche': 'Free text search',
  'Projekt filtern': 'Filter by project',
  'Alle Projekte': 'All projects',
  'Kategorie filtern': 'Filter by category',
  'Alle Kategorien': 'All categories',
  'Status filtern': 'Filter by status',
  'Alle Status': 'All statuses',
  'Nur aktive (Offen + In Arbeit)': 'Active only (Open + In Progress)',
  'Priorität filtern': 'Filter by priority',
  'Alle Prioritäten': 'All priorities',
  'Frist filtern': 'Filter by deadline',
  'Alle Fristen': 'All deadlines',
  'Mit Termin': 'With due date',
  'Filter zurücksetzen': 'Reset filters',
  '◆ Nur Meilensteine': '◆ Milestones only',
  '⛔ Nur blockiert': '⛔ Blocked only',
  'von': 'of',

  // cockpit
  'Heute & 7 Tage – Cockpit': 'Today & 7 Days – Cockpit',
  'Cockpit schließen': 'Close cockpit',
  'Keine überfälligen Termine.': 'No overdue items.',
  'Heute & nächste 7 Tage': 'Today & next 7 days',
  'Keine Termine in den nächsten 7 Tagen.': 'Nothing due in the next 7 days.',
  'Anstehende Meilensteine': 'Upcoming milestones',
  'Keine offenen Meilensteine.': 'No open milestones.',
  'Blockiert / Abhängigkeiten': 'Blocked / Dependencies',
  'Keine blockierten Arbeitspakete.': 'No blocked work packages.',
  'Termin': 'Due date',
  'Termine': 'Due dates',

  // ics
  'Abbrechen': 'Cancel',
  'Kalenderexport (.ics)': 'Calendar export (.ics)',
  'Schließen': 'Close',
  'Ansicht schließen': 'Close view',
  'Welche Termine sollen als .ics-Kalenderdatei exportiert werden?': 'Which dates should be exported as an .ics calendar file?',
  'Nur markierter Termin / Thema': 'Only selected date / item',
  'Kein Termin oder Thema markiert': 'No date or item selected',
  'Kein Termin am markierten Arbeitspaket gesetzt': 'No due date set on the selected work package',
  'Keine offenen Termine in dieser Phase': 'No open dates in this phase',
  'Keine offenen Termine in diesem Projekt': 'No open dates in this project',
  'Exportiert alle nicht erledigten / nicht entfallenen APs mit Fälligkeitsdatum': 'Exports all work packages with a due date that are not done or cancelled',

  // manage
  '+ Projekt': '+ Project', '+ Phase': '+ Phase', '+ AP': '+ WP', 'Routen': 'Routes', 'Löschen': 'Delete',
  'z. B. Website-Relaunch': 'e.g. Website Relaunch',
  'Eigene Vorlage löschen': 'Delete custom template',
  'Vorlage gelöscht.': 'Template deleted.',
  'Keine Kategorie': 'No category',
  'oder eigene Kategorie…': 'or custom category…',
  'Kurze Beschreibung (optional)': 'Short description (optional)',
  'Neue Insel erstellen': 'Create new island',
  'Bitte einen Projektnamen eingeben.': 'Please enter a project name.',
  'Projektname': 'Project name',
  'Inselfarbe (ohne Rot/Gelb/Grün)': 'Island colour (no red/yellow/green)',
  'Projekt-Vorlage': 'Project template',
  'Kategorie / Bereich (optional)': 'Category / area (optional)',
  'Beschreibung': 'Description',
  'Erstelle zuerst ein Projekt.': 'Create a project first.',
  'z. B. Phase 1 – Konzeption': 'e.g. Phase 1 – Concept',
  'Beschreibung (optional)': 'Description (optional)',
  'Phase / Terrasse erstellen': 'Create phase / terrace',
  'Bitte einen Phasennamen eingeben.': 'Please enter a phase name.',
  'Ziel-Projekt': 'Target project',
  'Phasenname': 'Phase name',
  'Phasentyp': 'Phase type',
  'Erstelle zuerst ein Projekt und eine Phase.': 'Create a project and a phase first.',
  '— Keine Phase vorhanden —': '— No phase available —',
  'z. B. Prototyp abnehmen': 'e.g. Approve prototype',
  'Startdatum': 'Start date',
  'Fälligkeitsdatum': 'Due date',
  'Arbeitspaket erstellen': 'Create work package',
  'Bitte zuerst eine Phase für dieses Projekt anlegen.': 'Please create a phase for this project first.',
  'Bitte einen Namen für das Arbeitspaket eingeben.': 'Please enter a name for the work package.',
  'Projekt': 'Project',
  'Phase': 'Phase',
  'Name des Arbeitspakets': 'Work package name',
  'Status': 'Status',
  'Termin (optional)': 'Due date (optional)',
  'Startdatum (optional)': 'Start date (optional)',
  '◆ Als Meilenstein': '◆ Mark as milestone',
  'Priorität (optional)': 'Priority (optional)',
  'Mindestens 2 Projekte nötig.': 'At least 2 projects required.',
  'z. B. Datenübergabe / Abhängigkeit': 'e.g. Data handover / dependency',
  'Handelsroute anlegen': 'Create trade route',
  'Quelle und Ziel müssen verschiedene Projekte sein.': 'Source and target must be different projects.',
  'Schnittstelle': 'Interface',
  'Handelsroute': 'Trade route',
  'Handelsroute hinzugefügt.': 'Trade route added.',
  'Route entfernen': 'Remove route',
  'Handelsroute entfernt.': 'Trade route removed.',
  'Von Insel': 'From island',
  'Nach Insel': 'To island',
  'Bezeichnung': 'Label',
  'Arbeitspaket löschen': 'Delete work package',
  'Phase löschen (inkl. APs)': 'Delete phase (incl. WPs)',
  'Projekt / Insel löschen': 'Delete project / island',
  'Arbeitspaket': 'Work package',
  'Ausgewähltes löschen': 'Delete selected',
  'Kein Element zum Löschen ausgewählt.': 'No item selected for deletion.',
  'Wirklich löschen? (Nochmal klicken)': 'Really delete? (click again)',
  'Wirklich löschen?': 'Really delete?',
  'Projekt gelöscht.': 'Project deleted.',
  'Phase gelöscht.': 'Phase deleted.',
  'Arbeitspaket gelöscht.': 'Work package deleted.',
  'Auf Ausgangsstand zurücksetzen': 'Reset to sample data',
  'Wirklich alles zurücksetzen? (Klick)': 'Really reset everything? (click)',
  'Ausgangsstand (Beispieldaten) wiederhergestellt.': 'Sample data restored.',
  'Was soll gelöscht werden?': 'What should be deleted?',
  'Element nicht gefunden.': 'Item not found.',
  'Unsichere oder leere URL (nur http(s), file oder lokaler Pfad erlaubt).': 'Unsafe or empty URL (only http(s), file or local path allowed).',
  'Maximal 50 Links möglich.': 'Maximum of 50 links.',
  'Verbindung': 'Connection',

  // legend
  'Inseln (Projekte)': 'Islands (projects)',
  'Gebäude & Fristen': 'Buildings & deadlines',
  'Fundament = Offen': 'Foundation = Open',
  'Baustelle/Kran = In Arbeit': 'Construction site/crane = In Progress',
  'Gebäude + Fahne = Erledigt': 'Building + flag = Done',
  'Blasse Platte = Entfallen': 'Pale slab = Cancelled',
  'Gelber Marker = Fällig in 0–7 Tagen': 'Yellow marker = Due in 0–7 days',
  'Rote Bake = Überfällig (2,4 s Puls)': 'Red beacon = Overdue (2.4 s pulse)',
  'Silberne Krone = Priorität: Hoch': 'Silver crown = Priority: High',
  'Gold-Obelisk = Meilenstein (◆)': 'Golden obelisk = Milestone (◆)',
  'Oranger Warnring = Blockiert / Abhängigkeit': 'Orange warning ring = Blocked / dependency',
  'Bedienung & iCloud': 'Controls & saving',
  'Klick auf Insel, Phase oder Gebäude öffnet das Seitenpanel rechts. Über „JSON exportieren“ sicherst du deinen Stand als Datei.': 'Clicking an island, phase or building opens the side panel on the right. Use "Export JSON" to save your state as a file.',

  // side panel
  'Seitenpanel aufklappen': 'Expand side panel',
  'Seitenpanel einklappen': 'Collapse side panel',
  'Seitenpanel schließen': 'Close side panel',
  '◂ Aufklappen': '◂ Expand',
  'AP löschen': 'Delete WP',
  '+ Neues AP anlegen': '+ New work package',
  'Phase löschen': 'Delete phase',
  '+ Neue Phase anlegen': '+ New phase',
  'Als Vorlage speichern': 'Save as template',
  'Projekt löschen': 'Delete project',
  'Weitere Aktionen': 'More actions',
  'Übersicht': 'Overview',
  'Aufgaben': 'Tasks',
  'Planung': 'Planning',
  'Verlauf': 'History',
  'Aufwand, Budget, Links & Entscheidungen': 'Effort, budget, links & decisions',
  'Links & Entscheidungslog': 'Links & decision log',
  'Aufwand in Stunden': 'Effort in hours',
  'Budget in Euro': 'Budget in euros',
  'Aufwand (h):': 'Effort (h):',
  'Budget (€):': 'Budget (€):',
  'Bezeichnung (optional)…': 'Label (optional)…',
  'URL oder lokaler Pfad…': 'URL or local path…',
  'Link hinzufügen': 'Add link',
  'Ungültiger Link.': 'Invalid link.',
  'Link gespeichert.': 'Link saved.',
  'Kopieren': 'Copy',
  'Link löschen': 'Delete link',
  'Entscheidungsdatum': 'Decision date',
  'Entscheidung / Begründung festhalten…': 'Record decision / rationale…',
  'Entscheidung hinzufügen': 'Add decision',
  'Entscheidung gespeichert.': 'Decision saved.',
  'Entscheidung löschen': 'Delete decision',
  'Keine Links hinterlegt.': 'No links added.',
  'Keine Entscheidungen dokumentiert.': 'No decisions recorded.',
  'Zustand': 'State',
  'Priorität': 'Priority',
  'Start > Termin!': 'Start > due date!',
  'Startdatum entfernen': 'Remove start date',
  'Startdatum entfernt.': 'Start date removed.',
  'Hinweis: Startdatum liegt nach dem Fälligkeitsdatum.': 'Note: start date is after the due date.',
  'Meilenstein': 'Milestone',
  '◆ Meilenstein': '◆ Milestone',
  'Als Meilenstein markiert (◆).': 'Marked as milestone (◆).',
  'Meilenstein entfernt.': 'Milestone removed.',
  'Termin entfernen': 'Remove due date',
  'Termin entfernt.': 'Due date removed.',
  'Beschreibung des Arbeitspakets…': 'Work package description…',
  'Bemerkung / Notiz eintragen (wird mit Zeitstempel in der Historie gespeichert)…': 'Enter a remark / note (saved with timestamp in the history)…',
  'Bemerkungsfeld': 'Remark field',
  'Speichern': 'Save',
  'Bemerkung gespeichert.': 'Remark saved.',
  'Objekt-Menü schließen': 'Close side panel',
  'Notiz': 'Note',
  'Neue Unteraufgabe…': 'New subtask…',
  'Neue Unteraufgabe': 'New subtask',
  'Unteraufgabe hinzufügen': 'Add subtask',
  'Unteraufgabe löschen': 'Delete subtask',
  'Blockiert / Wartet auf': 'Blocked / waiting for',
  'Grund (z. B. Wartet auf Notartermin)…': 'Reason (e.g. waiting for approval)…',
  'Blocker-Grund': 'Blocker reason',
  'Als blockiert markiert.': 'Marked as blocked.',
  'Blockierung aufgehoben.': 'Block removed.',
  'Projekt für Vorgänger-AP': 'Project for predecessor WP',
  'Vorgänger-AP hinzufügen': 'Add predecessor WP',
  'Vorgänger-AP wählen…': 'Choose predecessor WP…',
  'Abhängigkeit gespeichert.': 'Dependency saved.',
  'Abhängigkeit hinzufügen': 'Add dependency',
  'Abhängigkeit entfernen': 'Remove dependency',
  'Abhängigkeit': 'dependency',
  'Abhängigkeiten': 'Dependencies',
  'Start': 'Start',
  'Fällig': 'Due',
  'Noch keine Unteraufgaben.': 'No subtasks yet.',
  'Blockiert': 'Blocked',
  '⛔ Blockiert': '⛔ Blocked',
  'Hängt ab von:': 'Depends on:',
  'Neue Bemerkung': 'New remark',
  'Noch keine Bemerkungen gespeichert.': 'No remarks saved yet.',
  'Phasenbeschreibung…': 'Phase description…',
  'Startdatum liegt nach dem Enddatum!': 'Start date is after the end date!',
  'Phasen-Starttermin': 'Phase start date',
  'Phasen-Start gesetzt:': 'Phase start set:',
  'Phasen-Start entfernt.': 'Phase start removed.',
  'Starttermin entfernen': 'Remove start date',
  'Phasen-Endtermin': 'Phase end date',
  'Phasen-Termin gesetzt:': 'Phase due date set:',
  'Phasen-Termin entfernt.': 'Phase due date removed.',
  'Endtermin entfernen': 'Remove end date',
  'Phase aktualisiert.': 'Phase updated.',
  '+ AP hinzufügen': '+ Add WP',
  'Phasentyp geändert.': 'Phase type changed.',
  'Typ': 'Type',
  'Starttermin der Phase': 'Phase start date',
  'Endtermin der Phase': 'Phase end date',
  'Projektfarbe': 'Project colour',
  'Kategorie (z. B. Software, Marketing)…': 'Category (e.g. Software, Marketing)…',
  'Projekt-Kategorie': 'Project category',
  'Projektbeschreibung…': 'Project description…',
  'Projektbeschreibung': 'Project description',
  'Projekt-Starttermin': 'Project start date',
  'Projekt-Start gesetzt:': 'Project start set:',
  'Projekt-Start entfernt.': 'Project start removed.',
  'Projekt-Endtermin': 'Project end date',
  'Projekt-Termin gesetzt:': 'Project due date set:',
  'Projekt-Termin entfernt.': 'Project due date removed.',
  'Projekt aktualisiert.': 'Project updated.',
  'Insel löschen': 'Delete island',
  'Zur Weltkarte': 'Back to world',
  'Projektfarbe geändert.': 'Project colour changed.',
  'Kurzname': 'Short name',
  'Kategorie': 'Category',
  'AP': 'WP',

  // views
  'Keine Arbeitspakete für die aktuelle Filterauswahl.': 'No work packages for the current filter selection.',
  'In der 3D-Inselwelt anfliegen': 'Fly to it in the 3D island world',
  'Kanban-Board': 'Kanban Board',
  'Keine Einträge': 'No entries',
  'Monat': 'Month',
  'Quartal': 'Quarter',
  'Gesamt': 'All',
  'Alle einklappen': 'Collapse all',
  'Alle aufklappen': 'Expand all',
  'Zeitleisten-Zoom': 'Timeline zoom',
  'Startdatum verschieben': 'Move start date',
  'Enddatum verschieben': 'Move end date',
  'Projekt / Phase / Arbeitspaket': 'Project / Phase / Work package',
  'Heute': 'Today',

  // datepicker
  'Januar': 'January', 'Februar': 'February', 'März': 'March', 'April': 'April', 'Mai': 'May', 'Juni': 'June',
  'Juli': 'July', 'Oktober': 'October', 'Dezember': 'December',
  'Mo': 'Mon', 'Di': 'Tue', 'Mi': 'Wed', 'Do': 'Thu', 'Fr': 'Fri', 'Sa': 'Sat', 'So': 'Sun',
  'Datum wählen': 'Choose date',
  'Vorheriger Monat': 'Previous month',
  'Nächster Monat': 'Next month',
  'Leeren': 'Clear',
  'Datum': 'Date',
  'TT.MM.JJJJ': 'DD.MM.YYYY',
  'WebGL ist in diesem Browser nicht verfügbar. Bitte öffne die Datei in Safari auf dem Mac.': 'WebGL is not available in this browser. Please open the file in Safari on your Mac.',
};

// Pattern rules for strings with dynamic parts. Applied to the trimmed text.
const RULES = [
  [/^(\d+) überf\.$/, '$1 overdue'],
  [/^(\d+) bald$/, '$1 soon'],
  [/^Gespeichert (\d{2}:\d{2})$/, 'Saved $1'],
  [/^AP-Nummer (.+)$/, 'WP number $1'],
  [/^Phasen-Nummer (.+)$/, 'Phase number $1'],
  [/^Projekt-Nummer (.+)$/, 'Project number $1'],
  [/^AP (\d.*)$/, 'WP $1'],
  [/^Phase (\d+)$/, 'Phase $1'],
  [/^Projekt (P\d+)$/, 'Project $1'],
  [/^Letzter Datei-Export vor (\d+) Tagen – ⋯ › JSON exportieren \(⌘S\)$/, 'Last file export $1 days ago – ⋯ › Export JSON (⌘S)'],
  [/^(\d+) Projekte$/, '$1 projects'],
  [/^1 Projekt$/, '1 project'],
  [/^1 AP$/, '1 WP'],
  [/^Sicherung vom (.*) wiederhergestellt\.$/, 'Backup from $1 restored.'],
  [/^Wiederherstellen fehlgeschlagen: (.*)$/, 'Restore failed: $1'],
  [/^Stand gespeichert: (.*)$/, 'State saved: $1'],
  [/^Stand erfolgreich geladen \((.*)\)$/, 'State loaded successfully ($1)'],
  [/^Laden fehlgeschlagen: (.*)$/, 'Loading failed: $1'],
  [/^(\d+) von (\d+) APs$/, '$1 of $2 WPs'],
  [/^Status geändert: (.*)$/, 'Status changed: $1'],
  [/^Termin darf nicht vor Vorgänger-Termin \((.*)\) liegen\.$/, 'Due date must not be before the predecessor due date ($1).'],
  [/^Auf Vorgänger-Grenze begrenzt \((.*), Vorgänger: (.*)\)\.$/, 'Limited to predecessor limit ($1, predecessor: $2).'],
  [/^Termin verschoben: (.*)$/, 'Date moved: $1'],
  [/^(\d+) Termine? als \.ics exportiert \((.*)\)$/, '$1 date(s) exported as .ics ($2)'],
  [/^Alle offenen Termine \((\d+)\)$/, 'All open dates ($1)'],
  [/^Nur markierter Termin: (.*)$/, 'Only selected date: $1'],
  [/^Nur markiertes Thema: (.*)$/, 'Only selected item: $1'],
  [/^Insel „(.*)“ erstellt\.$/, 'Island "$1" created.'],
  [/^Phase „(.*)“ erstellt\.$/, 'Phase "$1" created.'],
  [/^Arbeitspaket „(.*)“ erstellt\.$/, 'Work package "$1" created.'],
  [/^Bestehende Routen \((\d+)\)$/, 'Existing routes ($1)'],
  [/^Vorlage gespeichert: (.*)$/, 'Template saved: $1'],
  [/^Projekt-Insel · (\d+) APs erledigt$/, 'Project island · $1 WPs done'],
  [/^Phase \((.*)\) · (\d+)\/(\d+) erl\.$/, 'Phase ($1) · $2/$3 done'],
  [/^(\d+) h \((\d+) h erl\.\)$/, '$1 h ($2 h done)'],
  [/^Summe: (.*)$/, 'Total: $1'],
  [/^Pfad kopiert: (.*)$/, 'Path copied: $1'],
  [/^Links \((\d+)\)$/, 'Links ($1)'],
  [/^Entscheidungslog \((\d+)\)$/, 'Decision log ($1)'],
  [/^Priorität: (.*)$/, 'Priority: $1'],
  [/^Startdatum gesetzt: (.*)$/, 'Start date set: $1'],
  [/^Termin gesetzt: (.*)$/, 'Due date set: $1'],
  [/^Termin auf (.*) angepasst \(Vorgänger: (.*)\)$/, 'Due date adjusted to $1 (predecessor: $2)'],
  [/^Min: (.*)$/, 'Min: $1'],
  [/^Frühestens ab Vorgänger-Termin: (.*)$/, 'Earliest from predecessor due date: $1'],
  [/^Checkliste \((\d+)\/(\d+)\)$/, 'Checklist ($1/$2)'],
  [/^Bemerkungen & Status-Historie \((\d+)\)$/, 'Remarks & status history ($1)'],
  [/^Phasen-Start gesetzt: (.*)$/, 'Phase start set: $1'],
  [/^Phasen-Termin gesetzt: (.*)$/, 'Phase due date set: $1'],
  [/^Projekt-Start gesetzt: (.*)$/, 'Project start set: $1'],
  [/^Projekt-Termin gesetzt: (.*)$/, 'Project due date set: $1'],
  [/^(.*) · Phase \((.*)\) · (\d+)\/(\d+) erledigt\)$/, '$1 · Phase ($2) · $3/$4 done)'],
  [/^(.*) · (\d+) APs erledigt · (\d+) Phasen$/, '$1 · $2 WPs done · $3 phases'],
  [/^(\d+) APs erledigt$/, '$1 WPs done'],
  [/^Projekt-Insel · (\d+)\/(\d+) APs erledigt$/, 'Project island · $1/$2 WPs done'],
  [/^(.* · )?Phase \((\d+)\/(\d+) erl\.\)$/, (m, pre, a, b) => (pre || '') + 'Phase (' + a + '/' + b + ' done)'],
  [/^(\d+) APs$/, '$1 WPs'],
  [/^Prio: (.*)$/, 'Prio: $1'],
  [/^Termin (\d.*)$/, 'Due $1'],
  [/^Blockiert: (.*)$/, 'Blocked: $1'],
  [/^(\d+) offene Abhängigkeit(en)?$/, '$1 open dependencies'],
  [/^(.+?) → (.+)$/, (m, a, b) => (STATUS_WORDS[a] || a) + ' → ' + (STATUS_WORDS[b] || b)],
  [/^(.+ · )?(Offen|In Arbeit|Erledigt|Entfallen) \((.*)\)$/, (m, pre, st, rest) => (pre || '') + STATUS_WORDS[st] + ' (' + rest + ')'],
  [/^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (\d{4})$/, (m, mo, y) => (({ 'Januar': 'January', 'Februar': 'February', 'März': 'March', 'Mai': 'May', 'Juni': 'June', 'Juli': 'July', 'Oktober': 'October', 'Dezember': 'December' })[mo] || mo) + ' ' + y],
  [/^(.*\(In Arbeit\))$/, (m, a) => a.replace('(In Arbeit)', '(In Progress)')],
  [/^(\d+) offen$/, '$1 open'],
  [/^⛓ (\d+) offen$/, '⛓ $1 open'],
  [/^Checkliste: (\d+) von (\d+) erledigt$/, 'Checklist: $1 of $2 done'],
  [/^(\d+) Arbeitspakete \(nach Dringlichkeit sortiert\)$/, '$1 work packages (sorted by urgency)'],
  [/^Status für (.*)$/, 'Status for $1'],
  [/^Wartet auf: (.*)$/, 'Waiting for: $1'],
  [/^(\d+) Arbeitspakete · Status per Drag & Drop oder Auswahl ändern$/, '$1 work packages · change status via drag & drop or selection'],
  [/^(\d+) Arbeitspakete · Heute: (.*)$/, '$1 work packages · Today: $2'],
  [/^(.*) · ⛔ Min: (.*)$/, '$1 · ⛔ Min: $2'],
  [/^Termin: (.*)$/, 'Due: $1'],
  [/^Endtermin: (.*)$/, 'End: $1'],
  [/^Starttermin: (.*)$/, 'Start: $1'],
  [/^AP-Zeitspanne: (.*)$/, 'WP time span: $1'],
  [/^Aufklappen: (.*)$/, 'Expand: $1'],
  [/^Einklappen: (.*)$/, 'Collapse: $1'],
  [/^Meilenstein: (.*)$/, 'Milestone: $1'],
  [/^Farbe (.*)$/, 'Colour $1'],
];

const STATUS_WORDS = { 'Offen': 'Open', 'In Arbeit': 'In Progress', 'Erledigt': 'Done', 'Entfallen': 'Cancelled', 'Ohne Status': 'No status' };

// ---------- Eigene Inhalte schützen ----------
// Namen, Beschreibungen, Notizen usw. sind Nutzerdaten und werden nie übersetzt –
// auch nicht, wenn sie zufällig einem Oberflächentext gleichen (z. B. ein AP namens „Offen“).
let userStrings = new Set();
let userTruncPrefixes = [];
export function setUserStrings(set) {
  userStrings = set instanceof Set ? set : new Set();
  userTruncPrefixes = Array.from(userStrings).filter((t) => t.length > 8);
  if (currentLang === 'en' && observer) applyAll();
}
function isUserString(s) {
  if (!s) return false;
  if (userStrings.has(s)) return true;
  // gekürzte Anzeige („Kalibrierung des Solarla…“)
  if (s.endsWith('…') && s.length > 4) {
    const head = s.slice(0, -1).trimEnd();
    for (const t of userTruncPrefixes) if (t.startsWith(head)) return true;
  }
  return false;
}

function translateCore(s) {
  if (isUserString(s)) return s;
  if (Object.prototype.hasOwnProperty.call(EN, s)) return EN[s];
  for (const [re, rep] of RULES) {
    if (re.test(s)) {
      let out = typeof rep === 'function' ? s.replace(re, rep) : s.replace(re, rep);
      // translate status words inside captured fragments like "Status geändert: Erledigt"
      out = out.replace(/(Status changed: )(.+)$/, (all, p, st) => p + (STATUS_WORDS[st] || st));
      return out;
    }
  }
  // composite strings joined by " · " (tooltips, meta lines)
  if (s.includes(' · ')) {
    const parts = s.split(' · ');
    const tr = parts.map((p) => translateCore(p.trim()));
    if (tr.some((t, i) => t !== parts[i].trim())) return tr.join(' · ');
  }
  return s;
}

const DATE_DE = /\b(\d{2})\.(\d{2})\.(\d{4})\b/g;
function translateDates(s) {
  return s.replace(DATE_DE, (all, d, m, y) => {
    const mi = Number(m) - 1;
    if (mi < 0 || mi > 11) return all;
    return Number(d) + ' ' + MONTHS_EN[mi] + ' ' + y;
  });
}

export function translateText(raw) {
  if (currentLang !== 'en' || typeof raw !== 'string') return raw;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  const core = m[2];
  if (!core) return raw;
  if (isUserString(core)) return raw;
  let out = translateCore(core);
  out = translateDates(out);
  return out === core ? raw : m[1] + out + m[3];
}

// ---------- DOM translation ----------
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CANVAS']);
const ATTRS = ['title', 'aria-label', 'placeholder'];
const textState = new WeakMap(); // node -> { src, last }
const attrState = new WeakMap(); // el -> { attr: { src, last } }
let observer = null;
let applying = false;

function isUserData(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el) return false;
  if (el.closest('[data-no-translate], #guide-modal, .hmm-lang, .hmm-lang-title')) return true;
  // editable user content
  if (el.closest('[contenteditable="true"]')) return true;
  if (node.nodeType === 3 && el.closest('textarea')) return true;
  return false;
}

function translateTextNode(node) {
  const cur = node.nodeValue;
  let st = textState.get(node);
  if (!st || cur !== st.last) st = { src: cur, last: cur };
  const next = isUserData(node) ? st.src : translateText(st.src);
  if (cur !== next) node.nodeValue = next;
  st.last = next;
  textState.set(node, st);
}

function translateAttrs(el) {
  if (isUserData(el)) return;
  let st = attrState.get(el);
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    if (!st) st = {};
    let s = st[a];
    if (!s || cur !== s.last) s = { src: cur, last: cur };
    const next = translateText(s.src);
    if (cur !== next) el.setAttribute(a, next);
    s.last = next;
    st[a] = s;
  }
  if (st) attrState.set(el, st);
}

function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) { translateTextNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) {
    if (SKIP_TAGS.has(root.tagName)) return;
    translateAttrs(root);
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === 1 && SKIP_TAGS.has(n.tagName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  let n;
  while ((n = tw.nextNode())) {
    if (n.nodeType === 3) translateTextNode(n);
    else translateAttrs(n);
  }
}

function applyAll() {
  applying = true;
  try {
    walk(document.body);
    document.title = currentLang === 'en' ? '3D Project Planning' : '3D-Projektplanung';
    document.documentElement.lang = currentLang;
    const host = document.getElementById('canvas-host');
    if (host) host.setAttribute('aria-label', currentLang === 'en' ? 'Interactive 3D project planning' : 'Interaktive 3D-Projektplanung');
  } finally {
    if (observer) observer.takeRecords();
    applying = false;
  }
}

function startObserver() {
  if (observer) return;
  observer = new MutationObserver((records) => {
    if (applying) return;
    applying = true;
    try {
      for (const r of records) {
        if (r.type === 'characterData') translateTextNode(r.target);
        else if (r.type === 'attributes') translateAttrs(r.target);
        else for (const n of r.addedNodes) walk(n);
      }
    } finally {
      observer.takeRecords();
      applying = false;
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// ---------- Guide ----------
const GUIDE = {
  en: {
    title: 'Guide & Help',
    close: 'Close guide',
    welcome: 'Show welcome window',
    sections: [
      ['1. Quick start & 3D navigation', [
        'Drag with the left mouse button to rotate, drag with the right button (or two fingers) to pan, and scroll to zoom.',
        'Click an island, plateau or building to select it; the side panel on the right opens for editing.',
        'Islands are projects, plateaus are phases. Work packages appear by status: building plot = Open, construction site with wooden scaffold = In Progress, finished house = Done, ruin = Cancelled, golden obelisk = milestone.',
        'Number flags show the project, phase or work package number (e.g. P1, 2, 2.3). The large lighthouse on each island carries the project colour. Stone arch bridges connect the phases.',
      ]],
      ['2. Views & synchronisation', [
        'Use the tabs at the top right: Island World, Due List, Kanban and Timeline. × closes a view and returns to the Island World.',
        'Due List sorts work packages by urgency; Kanban shows them by status and lets you change the status.',
        'In the Timeline you can drag bars to move dates or drag their edges to change start and end.',
        'The selection is synchronised: an object selected in 3D is highlighted and scrolled into view when you switch to another view, and clicking an item in the Timeline, Due List or Kanban focuses it.',
      ]],
      ['3. Editing objects', [
        'The side panel on the right has four tabs for work packages: Overview (status, priority, milestone, start, due, description), Tasks (checklist, blocked, dependencies), Planning (effort, budget, links, decisions) and History (remarks and status log). Projects and phases show Overview and Planning.',
        'Dependencies are saved immediately; due dates are kept on or after the predecessor date.',
        'The ⋯ menu in the panel header holds delete and create actions. ▸ collapses the panel to a small tab, × closes it.',
        'Use ⋯ › Manage (+ New) to create projects, phases, work packages and trade routes, or to start from a template.',
        'The panel header shows the object number (P1, 2, 2.3) – the same as on the flags in the 3D world. While the panel is open, the 3D view centres on the free area to its left.',
        'Click a checklist, history, link or decision entry to show its full text; click again to fold it. Lists that do not fit show a permanent scrollbar.',
        'Project colours: pick one of 16 swatches or use + to open the colour palette for any colour.',
        'You can click any part of a building or plateau in 3D, and also the floating labels; the frontmost object is always the one selected.',
      ]],
      ['4. Search, cockpit & export', [
        '⋯ › Search & Filter finds items by text, project, category, status, priority, deadline, milestones or blocked state.',
        '⋯ › Today & 7 Days opens the cockpit with overdue items, the next 7 days, upcoming milestones and blocked work packages.',
        '⋯ › Calendar (.ics) exports selected or all open dates for your calendar app.',
        '⋯ › Export JSON / Import JSON saves and restores a backup file. All data stays in your browser (local storage); nothing is sent anywhere.',
        'Before an import the app asks for confirmation. ⋯ › Backups lists up to 12 automatic snapshots (at start, every 30 minutes at most, before import/reset/restore) that you can restore with two clicks.',
      ]],
      ['5. Keyboard & accessibility', [
        'Shortcuts (not while typing in a field): 1–4 switch views · F or / opens Search & Filter · T opens Today & 7 Days · N opens Manage (+ New) · W returns to the world overview · ? opens this guide.',
        '⌘Z / Ctrl+Z undoes the last change, ⇧⌘Z / Ctrl+Y redoes it (also in the ⋯ menu). ⌘S / Ctrl+S exports the state as a JSON file.',
        'Escape closes open menus, dialogs, the guide and the calendar popover, as well as Manage and Search & Filter (which also have ×). Manage also closes when you click elsewhere.',
        'Menu items explain themselves when you hover over them. ⋯ › Menu help on hover (below Guide & Help) turns this off and on; it is on by default.',
        '⋯ › Pulse off stops all animations (water, beacons, flags, boats) for complete calm.',
        'Switch the language any time with EN | DE in the ⋯ menu at the top left.',
      ]],
    ],
  },
  de: {
    title: 'Anleitung & Hilfe',
    close: 'Anleitung schließen',
    welcome: 'Willkommensfenster anzeigen',
    sections: [
      ['1. Schnellstart & 3D-Navigation', [
        'Mit gedrückter linker Maustaste ziehen zum Drehen, mit rechter Taste (oder zwei Fingern) ziehen zum Verschieben, mit dem Scrollrad zoomen.',
        'Ein Klick auf eine Insel, ein Plateau oder ein Gebäude wählt es aus; rechts öffnet sich das Seitenpanel zum Bearbeiten.',
        'Inseln sind Projekte, Plateaus sind Phasen. Arbeitspakete erscheinen je nach Status: Bauplatz = Offen, Baustelle mit Holzgerüst = In Arbeit, fertiges Haus = Erledigt, Ruine = Entfallen, goldener Obelisk = Meilenstein.',
        'Nummern-Fahnen zeigen die Projekt-, Phasen- oder AP-Nummer (z. B. P1, 2, 2.3). Der große Leuchtturm jeder Insel trägt die Projektfarbe. Steinbogenbrücken verbinden die Phasen.',
      ]],
      ['2. Ansichten & Synchronisation', [
        'Oben rechts wechselst du zwischen Inselwelt, Terminliste, Kanban und Zeitleiste. Mit × schließt du eine Ansicht und kehrst zur Inselwelt zurück.',
        'Die Terminliste sortiert Arbeitspakete nach Dringlichkeit; das Kanban zeigt sie nach Status und erlaubt Statuswechsel.',
        'In der Zeitleiste verschiebst du Balken per Drag & Drop oder änderst Start und Ende durch Ziehen der Ränder.',
        'Die Auswahl wird synchronisiert: Ein in 3D gewähltes Objekt wird beim Ansichtswechsel markiert und ins Sichtfeld gescrollt; ein Klick in Zeitleiste, Terminliste oder Kanban fokussiert es.',
      ]],
      ['3. Objekte bearbeiten', [
        'Das rechte Seitenpanel hat bei Arbeitspaketen vier Reiter: Übersicht (Status, Priorität, Meilenstein, Start, Fällig, Beschreibung), Aufgaben (Checkliste, Blockiert, Abhängigkeiten), Planung (Aufwand, Budget, Links, Entscheidungen) und Verlauf (Bemerkungen und Status-Historie). Projekte und Phasen zeigen Übersicht und Planung.',
        'Abhängigkeiten werden sofort gespeichert; Termine bleiben auf oder nach dem Vorgänger-Termin.',
        'Das ⋯-Menü im Panel-Kopf enthält Löschen und Neu-Anlegen. ▸ klappt das Panel zu einer schmalen Lasche ein, × schließt es.',
        'Über ⋯ › Verwalten (+ Neu) legst du Projekte, Phasen, Arbeitspakete und Handelsrouten an oder startest mit einer Vorlage.',
        'Der Panel-Kopf zeigt die Objektnummer (P1, 2, 2.3) – dieselbe wie auf den Fahnen in der 3D-Welt. Solange das Panel offen ist, zentriert sich die 3D-Ansicht auf den freien Bereich links davon.',
        'Ein Klick auf einen Checklisten-, Verlaufs-, Link- oder Entscheidungseintrag zeigt den vollen Text; ein weiterer Klick klappt ihn wieder ein. Listen, die nicht ganz passen, zeigen dauerhaft einen Scrollbalken.',
        'Projektfarben: eines der 16 Farbfelder wählen oder mit + die Farbpalette für jede beliebige Farbe öffnen.',
        'In 3D lässt sich jeder Teil eines Gebäudes oder Plateaus anklicken, ebenso die schwebenden Beschriftungen; ausgewählt wird immer das vorderste Objekt.',
      ]],
      ['4. Suchen, Cockpit & Export', [
        '⋯ › Suche & Filter findet Einträge nach Text, Projekt, Kategorie, Status, Priorität, Frist, Meilensteinen oder Blockiert-Status.',
        '⋯ › Heute & 7 Tage öffnet das Cockpit mit überfälligen Terminen, den nächsten 7 Tagen, anstehenden Meilensteinen und blockierten Arbeitspaketen.',
        '⋯ › Kalender (.ics) exportiert ausgewählte oder alle offenen Termine für deine Kalender-App.',
        '⋯ › JSON exportieren / JSON importieren sichert und lädt eine Backup-Datei. Alle Daten bleiben im Browser (lokaler Speicher); nichts wird gesendet.',
        'Vor einem Import fragt die App nach. ⋯ › Sicherungen zeigt bis zu 12 automatische Stände (beim Start, höchstens alle 30 Minuten, vor Import/Zurücksetzen/Wiederherstellen), die du mit zwei Klicks zurückholst.',
      ]],
      ['5. Tastatur & Barrierefreiheit', [
        'Kürzel (nicht während der Eingabe in ein Feld): 1–4 wechseln die Ansicht · F oder / öffnet Suche & Filter · T öffnet Heute & 7 Tage · N öffnet Verwalten (+ Neu) · W führt zur Welt-Übersicht · ? öffnet diese Anleitung.',
        '⌘Z / Strg+Z macht die letzte Änderung rückgängig, ⇧⌘Z / Strg+Y wiederholt sie (auch im ⋯-Menü). ⌘S / Strg+S exportiert den Stand als JSON-Datei.',
        'Escape schließt offene Menüs, Dialoge, die Anleitung und den Kalender, außerdem Verwalten und Suche & Filter (die auch ein × haben). Verwalten schließt sich zudem bei einem Klick daneben.',
        'Menüpunkte erklären sich beim Überfahren mit der Maus. ⋯ › Menü-Hilfe beim Überfahren (unter Anleitung & Hilfe) schaltet das aus und wieder ein; standardmäßig ist es an.',
        '⋯ › Bewegung aus stoppt alle Animationen (Wasser, Baken, Fahnen, Boote) für komplette Ruhe.',
        'Die Sprache wechselst du jederzeit über EN | DE im ⋯-Menü oben links.',
      ]],
    ],
  },
};

let guideReturnFocus = null;
function renderGuide() {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;
  const g = GUIDE[currentLang];
  modal.replaceChildren();
  const head = document.createElement('div');
  head.className = 'modal-head';
  const h = document.createElement('h2');
  h.id = 'guide-title';
  h.className = 'modal-title';
  h.textContent = g.title;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'hud-btn guide-close-btn';
  close.setAttribute('aria-label', g.close);
  close.title = g.close;
  close.textContent = '×';
  close.addEventListener('click', closeGuide);
  const welcome = document.createElement('button');
  welcome.id = 'btn-guide-welcome';
  welcome.type = 'button';
  welcome.className = 'hud-btn guide-welcome-btn';
  welcome.textContent = g.welcome;
  welcome.addEventListener('click', () => {
    const ui = window.__INSELWELT__ && window.__INSELWELT__.ui;
    if (ui) ui.openWelcomeModal();
  });
  head.append(h, welcome, close);
  const body = document.createElement('div');
  body.className = 'guide-body';
  for (const [title, paras] of g.sections) {
    const sec = document.createElement('section');
    sec.className = 'guide-section';
    const st = document.createElement('h3');
    st.className = 'guide-section-title';
    st.textContent = title;
    sec.appendChild(st);
    for (const p of paras) {
      const pe = document.createElement('p');
      pe.textContent = p;
      sec.appendChild(pe);
    }
    body.appendChild(sec);
  }
  modal.append(head, body);
}

export function openGuide() {
  const bd = document.getElementById('guide-backdrop');
  if (!bd) return;
  guideReturnFocus = document.activeElement;
  renderGuide();
  bd.hidden = false;
  const modal = document.getElementById('guide-modal');
  if (modal) { modal.scrollTop = 0; modal.focus(); }
}

export function closeGuide() {
  const bd = document.getElementById('guide-backdrop');
  if (!bd || bd.hidden) return;
  bd.hidden = true;
  if (guideReturnFocus && typeof guideReturnFocus.focus === 'function') guideReturnFocus.focus();
}

export function isGuideOpen() {
  const bd = document.getElementById('guide-backdrop');
  return Boolean(bd && !bd.hidden);
}

function updateLangButtons() {
  // Menü und Willkommensfenster
  for (const b of document.querySelectorAll('.hmm-lang-btn[data-lang]')) {
    const on = b.dataset.lang === currentLang;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('is-on', on);
  }
}

const langListeners = [];
export function onLangChange(fn) { langListeners.push(fn); }

export function setLang(lang) {
  if (!SUPPORTED.includes(lang)) return;
  currentLang = lang;
  try { window.localStorage.setItem(LANG_KEY, lang); } catch (_) { /* ignore */ }
  updateLangButtons();
  for (const fn of langListeners) { try { fn(lang); } catch (_) { /* ignore */ } }
  if (isGuideOpen()) renderGuide();
  applyAll();
}

export function initI18n() {
  updateLangButtons();
  const en = document.getElementById('btn-lang-en');
  const de = document.getElementById('btn-lang-de');
  if (en) en.addEventListener('click', () => setLang('en'));
  if (de) de.addEventListener('click', () => setLang('de'));
  const guideBtn = document.getElementById('btn-guide');
  if (guideBtn) guideBtn.addEventListener('click', () => {
      const ui = window.__INSELWELT__ && window.__INSELWELT__.ui;
      if (ui && typeof ui._setHudMenu === 'function') ui._setHudMenu(false);
    openGuide();
  });
  const bd = document.getElementById('guide-backdrop');
  if (bd) bd.addEventListener('pointerdown', (ev) => { if (ev.target === bd) closeGuide(); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && isGuideOpen()) {
      ev.stopPropagation();
      closeGuide();
    }
  }, true);
  applyAll();
  startObserver();
}
