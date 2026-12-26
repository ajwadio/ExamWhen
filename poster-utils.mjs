import {timetableScope} from './selection.mjs';

export const POSTER_COLORS = {
  bg: '#12151E',
  card: '#141519',
  coral: '#F04E4E',
  amber: '#F59E0B',
  amberLight: '#FBBF24',
  cyan: '#06B6D4',
  emerald: '#10B981',
  orange: '#F97316',
  violet: '#8B5CF6',
  slate: '#1E293B',
  white: '#FFFFFF',
  text: '#F8FAFC',
  muted: '#9CA3AF',
  pillText: '#D1D5DB',
  timeText: '#CBD5E1',
  lightAccent: '#E2E8F0',
};

export const ROW_ACCENTS = [
  POSTER_COLORS.cyan,
  POSTER_COLORS.emerald,
  POSTER_COLORS.orange,
  POSTER_COLORS.violet,
  POSTER_COLORS.coral,
];

const shortMonth = new Intl.DateTimeFormat('en-US', {month:'short', year:'numeric', timeZone:'UTC'});
const fmt = options => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata', ...options});
const fmtWeekday = fmt({weekday:'short'});
const fmtDay = fmt({day:'2-digit'});
const fmtMonthYear = fmt({month:'long', year:'numeric'});
const fmtShortDate = fmt({day:'2-digit', month:'short', year:'numeric'});
const fmtClock = fmt({hour:'numeric', minute:'2-digit', hour12:true});

const noonMs = value => Date.parse(value + 'T12:00:00+05:30');
const cleanTime = (date, clock) => fmtClock.format(Date.parse(`${date}T${clock}:00+05:30`)).replace(/[\s\u00a0\u202f]+/g, ' ').toUpperCase();
const formatMonthYear = value => {
  const parts = fmtMonthYear.formatToParts(noonMs(value));
  const month = parts.find(p => p.type === 'month')?.value || '';
  const year = parts.find(p => p.type === 'year')?.value || '';
  return `${month}, ${year}`;
};

export const posterTitleCase = value => String(value || '').toLowerCase()
  .replace(/\b[a-z]/g, ch => ch.toUpperCase())
  .replace(/\b(ai|dc|vlsi|cmos|arm|tcp|ip|cad|iot|dbms|os|cn|ml|hpc|esc|plc|etc|cv|eee|ece|cse|ise)\b/gi, s => s.toUpperCase());

export function posterDateSpan(exams, fallbackLabel = '') {
  const dates = exams.map(exam => exam.date).filter(Boolean).sort();
  if (!dates.length) return String(fallbackLabel || '').toUpperCase();
  const first = shortMonth.format(Date.parse(dates[0] + 'T00:00:00Z')).toUpperCase();
  const last = shortMonth.format(Date.parse(dates.at(-1) + 'T00:00:00Z')).toUpperCase();
  return first === last ? first : `${first} \u2013 ${last}`;
}

export function posterDensity(count) {
  if (count <= 5) return 'relaxed';
  if (count <= 7) return 'medium';
  if (count <= 10) return 'compact';
  return 'dense';
}

export function posterTitleTier(text) {
  const len = String(text || '').length;
  if (len > 56) return 'xlong';
  if (len > 36) return 'long';
  return 'normal';
}

export function buildPosterModel(data, exams, identity) {
  const {university, mode} = timetableScope(data);
  const modePill = {
    regular:'REGULAR',
    supplementary:'SUPPLEMENTARY',
    arrear:'BACKLOGS',
    'registered-papers':'REGISTERED',
  }[mode] || 'EXAMS';
  const programme = (data.programme || (university === 'vtu' ? 'B.E. / B.Tech' : 'B.Tech')).toUpperCase();
  const heading = `${data.branch.name} (${data.branch.label})`;
  const postponed = exams.filter(exam => !exam.date && exam.status === 'postponed');
  const dated = exams.filter(exam => exam.date || exam.status !== 'postponed');
  const undatedElectives = (data.choiceGroups || [])
    .filter(group => group.kind === 'open-elective' && !exams.some(exam => exam.choiceGroup === group.id))
    .map(group => ({id:group.id, name:group.label, choiceGroup:group.id}));
  const ordered = [...postponed, ...dated, ...undatedElectives];

  let colorIdx = 0;
  const rows = ordered.map((exam, index) => {
    const isPostponed = exam.status === 'postponed';
    const accent = isPostponed ? POSTER_COLORS.amber : ROW_ACCENTS[colorIdx++ % ROW_ACCENTS.length];
    const group = (data.choiceGroups || []).find(option => option.id === exam.choiceGroup);
    const openElective = group?.kind === 'open-elective';
    const name = exam.needsChoice || (openElective && !exam.code) ? (group?.label || exam.name) : posterTitleCase(exam.name);
    const metaParts = [
      exam.code || exam.pattern || 'Select registered paper',
      openElective ? group.label : exam.calendarSlot ? 'Separate sitting' : exam.slot ? `Slot ${exam.slot}` : null,
    ].filter(Boolean);
    const timeText = exam.date && exam.startTime && exam.endTime
      ? `${cleanTime(exam.date, exam.startTime)} to ${cleanTime(exam.date, exam.endTime)} IST`
      : isPostponed && exam.originalStartTime && exam.originalEndTime
        ? `${cleanTime(exam.originalDate || '2026-01-01', exam.originalStartTime)} to ${cleanTime(exam.originalDate || '2026-01-01', exam.originalEndTime)} IST`
        : 'Time TBA';

    if (isPostponed) {
      const originalLabel = exam.originalDate ? fmtShortDate.format(noonMs(exam.originalDate)) : null;
      return {
        key: exam.choiceGroup || exam.id || exam.code || index,
        isPostponed: true,
        accent,
        slotLabel: exam.slot ? `Slot ${exam.slot}` : null,
        monthYear: exam.originalDate ? formatMonthYear(exam.originalDate) : null,
        name,
        meta: metaParts.join(' \u00b7 '),
        warningText: originalLabel ? `Originally ${originalLabel} \u00b7 Postponed (TBA)` : 'Postponed \u00b7 Revised date TBA',
        timeText,
      };
    }

    return {
      key: exam.choiceGroup || exam.id || exam.code || index,
      isPostponed: false,
      accent,
      weekday: exam.date ? fmtWeekday.format(noonMs(exam.date)) : 'TBA',
      dayNum: exam.date ? fmtDay.format(noonMs(exam.date)) : '\u2014',
      monthYear: exam.date ? formatMonthYear(exam.date) : 'Choose paper',
      name,
      meta: metaParts.join(' \u00b7 '),
      timeText,
    };
  });

  return {
    pills: [identity.universityLabel, `${data.scheme} SCHEME`, modePill],
    heading,
    titleTier: posterTitleTier(heading),
    subtitleLead: `${programme} SEMESTER ${data.semester}`,
    dateSpan: posterDateSpan(ordered, data.cycle.label),
    density: posterDensity(rows.length),
    rows,
  };
}

export function buildQrPath(qr) {
  const size = qr.getModuleCount();
  const parts = [];
  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < size && qr.isDark(row, col)) col++;
      parts.push(`M${start} ${row}h${col - start}v1h-${col - start}z`);
    }
  }
  return {size, d: parts.join('')};
}

export async function generateQrSvgData(url) {
  const {default: qrcode} = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return buildQrPath(qr);
}
