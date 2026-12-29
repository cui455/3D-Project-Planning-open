// RFC-5545 .ics-Kalenderexport (alle offenen Termine oder gezielt markiertes AP/Thema; offline Blob-Download)
import { isValidDate, formatDateDe } from './dates.js';
import { PRIORITY_LABELS } from './data.js';

const STATUS_TEXT = {
  '': 'Offen',
  offen: 'Offen',
  in_arbeit: 'In Arbeit',
  erledigt: 'Erledigt',
  entfallen: 'Entfallen',
};

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldLine(line) {
  const maxLen = 72;
  if (line.length <= maxLen) return line;
  const chunks = [];
  let pos = 0;
  while (pos < line.length) {
    const take = pos === 0 ? maxLen : maxLen - 1;
    chunks.push((pos === 0 ? '' : ' ') + line.slice(pos, pos + take));
    pos += take;
  }
  return chunks.join('\r\n');
}

function nextDayIso(iso) {
  const parts = iso.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return String(y) + m + day;
}

function formatUtcStamp(date) {
  const d = date instanceof Date ? date : new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}

function isOpenWithDue(ap) {
  return ap.status !== 'erledigt' && ap.status !== 'entfallen' && isValidDate(ap.due);
}

function countEntityDues(model) {
  let n = 0;
  for (const p of model.projects) {
    if (isValidDate(p.due)) n++;
    for (const ph of p.phases) if (isValidDate(ph.due)) n++;
  }
  return n;
}

export function getIcsScopeInfo(model, state) {
  const allCount = model.allAps.filter(isOpenWithDue).length + countEntityDues(model);
  if (state && state.selectedApId) {
    const ap = model.apById.get(state.selectedApId);
    if (ap) {
      if (isValidDate(ap.due)) {
        return {
          allCount,
          selectedScope: 'ap',
          selectedTargetId: ap.id,
          selectedLabel: 'Nur markierter Termin: ' + ap.name + ' (' + formatDateDe(ap.due) + ')',
          selectedCount: 1,
          canExportSelected: true,
          disabledHint: '',
        };
      }
      return {
        allCount,
        selectedScope: 'ap',
        selectedTargetId: ap.id,
        selectedLabel: 'Nur markierter Termin: ' + ap.name,
        selectedCount: 0,
        canExportSelected: false,
        disabledHint: 'Kein Termin am markierten Arbeitspaket gesetzt',
      };
    }
  }
  if (state && state.selectedPhaseId) {
    const ph = model.phaseById.get(state.selectedPhaseId);
    if (ph) {
      const count = ph.aps.filter(isOpenWithDue).length + (isValidDate(ph.due) ? 1 : 0);
      return {
        allCount,
        selectedScope: 'phase',
        selectedTargetId: ph.id,
        selectedLabel: 'Nur markiertes Thema: ' + ph.shortName + ' (' + count + ' offene Termine)',
        selectedCount: count,
        canExportSelected: count > 0,
        disabledHint: count > 0 ? '' : 'Keine offenen Termine in dieser Phase',
      };
    }
  }
  if (state && state.selectedProjectId) {
    const proj = model.projectById.get(state.selectedProjectId);
    if (proj) {
      let count = isValidDate(proj.due) ? 1 : 0;
      for (const ph of proj.phases) count += ph.aps.filter(isOpenWithDue).length + (isValidDate(ph.due) ? 1 : 0);
      return {
        allCount,
        selectedScope: 'project',
        selectedTargetId: proj.id,
        selectedLabel: 'Nur markiertes Thema: ' + proj.shortName + ' (' + count + ' offene Termine)',
        selectedCount: count,
        canExportSelected: count > 0,
        disabledHint: count > 0 ? '' : 'Keine offenen Termine in diesem Projekt',
      };
    }
  }
  return {
    allCount,
    selectedScope: null,
    selectedTargetId: null,
    selectedLabel: 'Nur markierter Termin / Thema',
    selectedCount: 0,
    canExportSelected: false,
    disabledHint: 'Kein Termin oder Thema markiert',
  };
}

export function buildIcsCalendar(model, options = {}) {
  const scope = options.scope || 'all';
  const targetId = options.targetId || null;
  const stamp = formatUtcStamp(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//3D Project Planning//Offline App//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:3D Project Planning',
  ];

  let count = 0;
  const pushEvent = ({ uid, due, summary, descParts }) => {
    count++;
    const dtStart = due.replace(/-/g, '');
    const dtEnd = nextDayIso(due);
    lines.push('BEGIN:VEVENT');
    lines.push(foldLine('UID:' + uid));
    lines.push('DTSTAMP:' + stamp);
    lines.push('DTSTART;VALUE=DATE:' + dtStart);
    lines.push('DTEND;VALUE=DATE:' + dtEnd);
    lines.push(foldLine('SUMMARY:' + escapeIcsText(summary)));
    lines.push(foldLine('DESCRIPTION:' + escapeIcsText(descParts.join('\n'))));
    lines.push('END:VEVENT');
  };

  for (const project of model.projects) {
    if (scope === 'project' && project.id !== targetId) continue;
    if ((scope === 'all' || scope === 'project') && isValidDate(project.due)) {
      const pDesc = ['Projekt: ' + project.name, 'Ebene: Gesamtprojekt'];
      if (isValidDate(project.startDate)) pDesc.push('Startdatum: ' + formatDateDe(project.startDate));
      if (project.category) pDesc.push('Kategorie: ' + project.category);
      if (project.description) pDesc.push('Beschreibung: ' + project.description);
      pushEvent({
        uid: 'proj-' + project.id.replace(/[^a-zA-Z0-9._-]/g, '_') + '@3d-projektplanung.local',
        due: project.due,
        summary: '[' + project.shortName + '] Projekttermin: ' + project.name,
        descParts: pDesc,
      });
    }
    for (const phase of project.phases) {
      if (scope === 'phase' && phase.id !== targetId) continue;
      if ((scope === 'all' || scope === 'project' || scope === 'phase') && isValidDate(phase.due)) {
        const phDesc = ['Projekt: ' + project.name, 'Phase: ' + phase.name, 'Ebene: Phase'];
        if (isValidDate(phase.startDate)) phDesc.push('Startdatum: ' + formatDateDe(phase.startDate));
        if (phase.description) phDesc.push('Beschreibung: ' + phase.description);
        pushEvent({
          uid: 'phase-' + phase.id.replace(/[^a-zA-Z0-9._-]/g, '_') + '@3d-projektplanung.local',
          due: phase.due,
          summary: '[' + project.shortName + '] Phase: ' + phase.name,
          descParts: phDesc,
        });
      }
      for (const ap of phase.aps) {
        if (scope === 'ap') {
          if (ap.id !== targetId) continue;
          if (!isValidDate(ap.due)) continue;
        } else {
          if (!isOpenWithDue(ap)) continue;
        }
        count++;

        const dtStart = ap.due.replace(/-/g, '');
        const dtEnd = nextDayIso(ap.due);
        const uid = ap.id.replace(/[^a-zA-Z0-9._-]/g, '_') + '@3d-projektplanung.local';
        const prefix = ap.isMilestone ? '◆ ' : '';
        const summary = '[' + project.shortName + '] ' + prefix + ap.name;

        const descParts = [
          'Projekt: ' + project.name,
          'Phase: ' + phase.name,
          'Status: ' + (STATUS_TEXT[ap.status] || ap.status || 'Offen'),
        ];
        if (ap.isMilestone) descParts.push('Typ: Meilenstein');
        if (isValidDate(ap.startDate)) descParts.push('Startdatum: ' + formatDateDe(ap.startDate));
        if (ap.priority) descParts.push('Priorität: ' + (PRIORITY_LABELS[ap.priority] || ap.priority));
        if (ap.blocked) descParts.push('Blockiert: ' + (ap.blockedReason || 'Ja'));
        if (ap.description) descParts.push('Beschreibung: ' + ap.description);
        const openChecks = (ap.checklist || []).filter((c) => !c.done);
        if (openChecks.length > 0) {
          descParts.push('Offene Unteraufgaben:\n- ' + openChecks.map((c) => c.text).join('\n- '));
        }

        lines.push('BEGIN:VEVENT');
        lines.push(foldLine('UID:' + uid));
        lines.push('DTSTAMP:' + stamp);
        lines.push('DTSTART;VALUE=DATE:' + dtStart);
        lines.push('DTEND;VALUE=DATE:' + dtEnd);
        lines.push(foldLine('SUMMARY:' + escapeIcsText(summary)));
        lines.push(foldLine('DESCRIPTION:' + escapeIcsText(descParts.join('\n'))));
        lines.push('END:VEVENT');
      }
    }
  }

  lines.push('END:VCALENDAR');
  return { icsText: lines.join('\r\n') + '\r\n', count };
}

export function downloadIcsFile(icsText, filename) {
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
  return { ok: true, filename };
}
