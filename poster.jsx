import React from 'react';
import {timetableScope} from './selection.mjs';
import {posterDateSpan, posterDensity, posterTitleTier} from './poster-utils.mjs';

const ROW_ACCENTS = ['#06B6D4', '#10B981', '#F97316', '#8B5CF6', '#F04E4E'];
const AMBER = '#F59E0B';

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

const titleCase = value => String(value || '').toLowerCase()
  .replace(/\b[a-z]/g, ch => ch.toUpperCase())
  .replace(/\b(ai|dc|vlsi|cmos|arm|tcp|ip|cad|iot|dbms|os|cn|ml|hpc|esc|plc|etc|cv|eee|ece|cse|ise)\b/gi, s => s.toUpperCase());

function ClockIcon() {
  return <svg className="poster-clock" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6"/>
    <path d="M8 4.8V8l2.2 1.4M2.4 2.4 4.2 1M13.6 2.4 11.8 1"/>
  </svg>;
}

function WarningIcon() {
  return <svg className="poster-warn-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 1.8 14.6 13.5H1.4L8 1.8Z" fill="#F59E0B"/>
    <path d="M8 6.1v3.6M8 11.6v.1" stroke="#141519" strokeWidth="1.4" strokeLinecap="round"/>
  </svg>;
}

function CollageBackground() {
  return <svg className="poster-bg" viewBox="0 0 794 1123" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="794" height="1123" fill="#12151E"/>
    {/* Top band abstract organic collage */}
    <path d="M-20 -10 H240 C210 42 150 68 85 55 C20 42 -10 80 -20 110 Z" fill="#F04E4E" opacity=".92"/>
    <path d="M190 -10 H430 C410 38 355 58 295 44 C235 30 205 55 170 72 Z" fill="#06B6D4" opacity=".85"/>
    <path d="M380 -10 H620 C595 46 530 70 465 48 C410 30 385 60 350 70 Z" fill="#8B5CF6" opacity=".88"/>
    <path d="M565 -10 H814 V105 C750 85 715 45 660 60 C605 75 565 40 545 10 Z" fill="#F59E0B" opacity=".92"/>
    <path d="M60 0 C110 22 145 55 110 90 C75 115 20 82 -10 75 V0 Z" fill="#1E293B" opacity=".55"/>
    <path d="M290 0 C330 26 365 20 405 52 C430 72 470 50 490 0 Z" fill="#F97316" opacity=".82"/>
    <path d="M520 0 C560 40 620 20 675 58 C710 82 760 68 804 40 V0 Z" fill="#10B981" opacity=".78"/>
    <circle cx="152" cy="24" r="14" fill="#F59E0B"/>
    <circle cx="486" cy="22" r="10" fill="#E2E8F0" opacity=".65"/>
    <path d="M225 14 C250 42 290 22 315 56" fill="none" stroke="#12151E" strokeWidth="6" strokeLinecap="round" opacity=".5"/>
    <path d="M685 16 C705 46 742 28 770 60" fill="none" stroke="#F04E4E" strokeWidth="8" strokeLinecap="round" opacity=".8"/>
    {/* Left edge collage */}
    <path d="M-10 150 C35 170 52 240 20 295 C4 322 28 360 -10 390 Z" fill="#8B5CF6" opacity=".88"/>
    <path d="M-10 315 C42 335 48 415 18 470 C0 502 26 545 -10 570 Z" fill="#F97316" opacity=".85"/>
    <path d="M-10 495 C38 515 44 610 14 665 C-4 696 32 745 -10 780 Z" fill="#06B6D4" opacity=".82"/>
    <path d="M-10 685 C46 710 52 800 18 855 C2 882 32 925 -10 960 Z" fill="#F04E4E" opacity=".9"/>
    <path d="M-10 865 C55 890 62 965 18 1030 C0 1060 32 1095 -10 1130 Z" fill="#10B981" opacity=".88"/>
    <path d="M-10 970 C36 995 54 1055 24 1133 H-10 Z" fill="#E2E8F0" opacity=".78"/>
    {/* Right edge collage */}
    <path d="M804 125 C750 155 745 235 776 295 C792 325 765 375 804 405 Z" fill="#10B981" opacity=".86"/>
    <path d="M804 335 C748 365 742 455 778 510 C795 538 764 590 804 620 Z" fill="#F04E4E" opacity=".88"/>
    <path d="M804 545 C752 575 748 665 778 720 C796 752 764 800 804 835 Z" fill="#F59E0B" opacity=".88"/>
    <path d="M804 755 C748 790 742 875 776 935 C796 968 758 1015 804 1045 Z" fill="#8B5CF6" opacity=".86"/>
    <path d="M804 930 C742 965 725 1030 755 1133 H804 Z" fill="#06B6D4" opacity=".9"/>
    {/* Bottom band abstract organic collage */}
    <path d="M-10 1060 C55 1035 120 1085 190 1062 C260 1040 315 1090 385 1068 C455 1045 510 1095 585 1068 C660 1040 735 1085 804 1052 V1133 H-10 Z" fill="#F04E4E" opacity=".86"/>
    <path d="M40 1133 C95 1075 185 1068 255 1105 C320 1135 390 1075 465 1098 C535 1120 605 1068 685 1095 C735 1112 775 1092 804 1072 V1133 Z" fill="#F59E0B" opacity=".9"/>
    <path d="M180 1133 C235 1088 305 1085 370 1112 C435 1138 510 1082 595 1112 C645 1130 695 1110 735 1133 Z" fill="#10B981" opacity=".86"/>
    <path d="M0 1092 C45 1068 95 1098 145 1085 C195 1072 220 1120 175 1133 H0 Z" fill="#06B6D4" opacity=".84"/>
    <path d="M520 1133 C570 1088 655 1088 710 1133 Z" fill="#8B5CF6" opacity=".84"/>
    <circle cx="305" cy="1102" r="11" fill="#8B5CF6"/>
    <circle cx="635" cy="1104" r="9" fill="#E2E8F0" opacity=".7"/>
  </svg>;
}

function QrDoodles() {
  return <>
    {/* Coral curved arrow pointing from CTA toward QR box */}
    <svg className="poster-doodle-arrow" viewBox="0 0 38 24" aria-hidden="true">
      <path d="M3 15 C12 2 24 2 33 15" fill="none" stroke="#F04E4E" strokeWidth="2.1" strokeLinecap="round"/>
      <path d="M27.5 13.8 33.4 15.6 32.8 9.2" fill="none" stroke="#F04E4E" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    {/* Top-right amber 4-point star + radial bursts */}
    <svg className="poster-doodle-star" viewBox="0 0 42 42" aria-hidden="true">
      <path d="M18 6 20.6 15.4 30 18 20.6 20.6 18 30 15.4 20.6 6 18 15.4 15.4 Z" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M33 7 37 3M36 16h5M28 33l3 4" stroke="#F59E0B" strokeWidth="1.9" strokeLinecap="round"/>
      <circle cx="8" cy="8" r="1.8" fill="#F04E4E"/>
      <circle cx="34" cy="26" r="1.6" fill="#06B6D4"/>
    </svg>
    {/* Right-edge teal swirl */}
    <svg className="poster-doodle-swirl" viewBox="0 0 22 44" aria-hidden="true">
      <path d="M12 4 C20 12 4 20 12 28 C18 34 8 38 10 42" fill="none" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round"/>
    </svg>
    {/* Bottom-left coral squiggle */}
    <svg className="poster-doodle-squiggle" viewBox="0 0 56 14" aria-hidden="true">
      <path d="M3 8 C8 2 14 12 20 7 C26 2 32 12 38 7 C44 2 48 10 53 6" fill="none" stroke="#F04E4E" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="10" cy="11" r="1.6" fill="#10B981"/>
    </svg>
    {/* Bottom-right violet sparkle */}
    <svg className="poster-doodle-sparkle" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 Z" fill="#8B5CF6" opacity=".88"/>
    </svg>
  </>;
}

function PosterRow({exam, accent, isPostponed, isLast, group}) {
  const openElective = group?.kind === 'open-elective';
  const name = exam.needsChoice || (openElective && !exam.code) ? (group?.label || exam.name) : titleCase(exam.name);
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
    const monthLabel = exam.originalDate ? formatMonthYear(exam.originalDate) : null;
    return <div className="poster-row poster-row--postponed">
      <div className="poster-date poster-date--postponed">
        <span className="poster-postponed-label">POSTPONED</span>
        <span className="poster-postponed-sub">Revised Date TBA</span>
        {exam.slot && <span className="poster-slot-pill">Slot {exam.slot}</span>}
        {monthLabel && <span className="poster-month">{monthLabel}</span>}
      </div>
      <div className="poster-bar" style={{backgroundColor:AMBER}}/>
      <div className="poster-subject">
        <div className="poster-subject-title">{name}</div>
        <div className="poster-subject-meta">{metaParts.join(' \u00b7 ')}</div>
        <div className="poster-warning-pill">
          <WarningIcon/>
          <span>{originalLabel ? `Originally ${originalLabel} \u00b7 Postponed (TBA)` : 'Postponed \u00b7 Revised date TBA'}</span>
        </div>
        <div className="poster-subject-time"><ClockIcon/><span>{timeText}</span></div>
      </div>
    </div>;
  }

  const weekday = exam.date ? fmtWeekday.format(noonMs(exam.date)) : 'TBA';
  const dayNum = exam.date ? fmtDay.format(noonMs(exam.date)) : '\u2014';
  const monthYear = exam.date ? formatMonthYear(exam.date) : 'Choose paper';

  return <div className={`poster-row${isLast ? ' poster-row--last' : ''}`}>
    <div className="poster-date">
      <div className="poster-date-top">
        <span className="poster-weekday" style={{backgroundColor:accent}}>{weekday}</span>
        <span className="poster-day">{dayNum}</span>
      </div>
      <span className="poster-month">{monthYear}</span>
    </div>
    <div className="poster-bar" style={{backgroundColor:accent}}/>
    <div className="poster-subject">
      <div className="poster-subject-title">{name}</div>
      <div className="poster-subject-meta">{metaParts.join(' \u00b7 ')}</div>
      <div className="poster-subject-time"><ClockIcon/><span>{timeText}</span></div>
    </div>
  </div>;
}

export default function PrintPoster({data, exams, identity, qrData}) {
  const {university, mode} = timetableScope(data);
  const modePill = {
    regular:'REGULAR',
    supplementary:'SUPPLEMENTARY',
    arrear:'BACKLOGS',
    'registered-papers':'REGISTERED',
  }[mode] || 'EXAMS';
  const programme = (data.programme || (university === 'vtu' ? 'B.E. / B.Tech' : 'B.Tech')).toUpperCase();
  const schemePill = `${data.scheme} SCHEME`;
  const heading = `${data.branch.name} (${data.branch.label})`;
  const postponed = exams.filter(exam => !exam.date && exam.status === 'postponed');
  const dated = exams.filter(exam => exam.date || exam.status !== 'postponed');
  const undatedElectives = (data.choiceGroups || [])
    .filter(group => group.kind === 'open-elective' && !exams.some(exam => exam.choiceGroup === group.id))
    .map(group => ({id:group.id, name:group.label, choiceGroup:group.id}));
  const rows = [...postponed, ...dated, ...undatedElectives];
  const span = posterDateSpan(rows, data.cycle.label);
  const density = posterDensity(rows.length);
  const titleTier = posterTitleTier(heading);

  let colorIdx = 0;
  return <section className="print-poster" data-density={density} aria-hidden="true">
    <CollageBackground/>
    <div className="poster-card">
      <header className="poster-header">
        <div className="poster-topbar">
          <div className="poster-brand">
            <span className="poster-wordmark">Exam<em>When?</em></span>
            <span className="poster-tagline">Know Exactly How Long till Your Next Exam</span>
          </div>
          <div className="poster-pills">
            <span className="poster-pill">{identity.universityLabel}</span>
            <span className="poster-pill">{schemePill}</span>
            <span className="poster-pill">{modePill}</span>
          </div>
        </div>
        <div className="poster-hero">
          <div className="poster-title" data-title-tier={titleTier}>{heading}</div>
          <div className="poster-subtitle">
            <span>{programme} SEMESTER {data.semester}</span> EXAM TIMETABLE{span ? ` \u00b7 ${span}` : ''}
          </div>
        </div>
      </header>

      <div className="poster-rows">
        {rows.map((exam, index) => {
          const isPostponed = exam.status === 'postponed';
          const accent = isPostponed ? AMBER : ROW_ACCENTS[colorIdx++ % ROW_ACCENTS.length];
          const group = data.choiceGroups.find(option => option.id === exam.choiceGroup);
          return <PosterRow
            key={exam.choiceGroup || exam.id || exam.code || index}
            exam={exam}
            accent={accent}
            isPostponed={isPostponed}
            isLast={index === rows.length - 1}
            group={group}
          />;
        })}
      </div>

      <footer className="poster-footer">
        <div className="poster-footer-brand">
          <span>examwhen</span>.info
        </div>
        <div className="poster-qr-cluster">
          <div className="poster-qr-cta">
            <strong>Scan for live countdown<br/>&amp; schedule updates</strong>
            <span>examwhen.info</span>
          </div>
          <div className="poster-qr-wrap">
            <QrDoodles/>
            <div className="poster-qr-box">
              {qrData && <svg className="poster-qr-svg" viewBox={`0 0 ${qrData.size} ${qrData.size}`} shapeRendering="crispEdges" role="img" aria-label="QR code to live timetable">
                <path d={qrData.d} fill="#141519"/>
              </svg>}
            </div>
          </div>
        </div>
      </footer>
    </div>
  </section>;
}
