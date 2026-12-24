import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Theme} from '@astryxdesign/core/theme';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {ToastViewport, useToast} from '@astryxdesign/core/Toast';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Selector} from '@astryxdesign/core/Selector';
import {timetableTheme} from './timetable';
import {useThemeChoice} from './app-theme.js';
import PickerBreadcrumbs from './picker-breadcrumbs.jsx';
import {pickerUrl, timetableBreadcrumbs, timetableScope} from './selection.mjs';
import {reportUrl} from './report.mjs';
import {resolveExams, examStart, examEnd, examDateTime, dateKey, calendarDays, officialDate, nextExam, examDaysAway, scheduleCompletion, formatExamDate, usesRegisteredPapers, isSlotBased, slotBasedNotice, timetableIdentity, verifiedOn} from './timetable-data.mjs';
import './timetable.css';
import './style.css';

const formatter = options => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata', ...options});
const shortDate = formatter({day:'2-digit', month:'short'});
const fullDate = formatter({day:'2-digit', month:'short', year:'numeric'});
const weekday = formatter({weekday:'long'});
const clockTime = formatter({hour:'numeric', minute:'2-digit', hour12:true});
const footerTime = formatter({weekday:'short', day:'2-digit', month:'short', year:'numeric',
  hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:true});
const noon = key => Date.parse(key + 'T12:00:00+05:30');
const day = key => weekday.format(noon(key));
const date = (key, showYear) => (showYear ? fullDate : shortDate).format(noon(key));
const time = value => clockTime.format(value).toUpperCase();
const title = value => value.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase())
  .replace(/\b(ai|dc|vlsi|cmos|arm|tcp|ip|cad)\b/gi,s=>s.toUpperCase());
const sessionLabel = session => session==='FN' ? 'FN · Forenoon' : session==='AN' ? 'AN · Afternoon' : session || 'Session unannounced';
const removeButtonId = id => 'remove-paper-' + id;
const preferenceKey = data => `examwhen-electives:${data.universityId||'ktu'}:${data.scheme}:s${data.semester}:${data.branch.id}${data.cycle.id?':'+data.cycle.id:''}`;

function readPreferences(key) {
  try {
    const {hiddenPapers,supplyPapers,...preferences} = JSON.parse(localStorage.getItem(key)) || {};
    return preferences;
  } catch {return {};}
}

function useClock(resolution) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      timer = setTimeout(update, resolution - current % resolution);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [resolution]);
  return now;
}

export function parts(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(seconds/86400), Math.floor(seconds%86400/3600), Math.floor(seconds%3600/60), seconds%60];
}

function remaining(exam, now, today) {
  if (!exam.startTime) {
    if (exam.date < today) return 'Completed';
    const days = examDaysAway(exam, now);
    return days ? days + 'd · time pending' : 'Today · time pending';
  }
  if (now >= examEnd(exam)) return 'Completed';
  if (now >= examStart(exam)) return 'In progress';
  const [days, hours, minutes] = parts(examStart(exam) - now);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return minutes ? `${minutes}m` : 'Less than 1m';
}

function ExamDate({value, showYear, withDay = false}) {
  return <>
    <time dateTime={value}>{date(value, showYear)}</time>
    {withDay && <Text type="supporting" className="weekday">{day(value)}</Text>}
  </>;
}

function ExamTime({exam, end = false}) {
  const clock = end ? exam.endTime : exam.startTime;
  return <time dateTime={examDateTime(exam.date, clock)}>{time(end ? examEnd(exam) : examStart(exam))}</time>;
}

function Countdown({exams, showYear, allHidden, universityId, universityLabel}) {
  const now = useClock(1000);
  const exam = nextExam(exams, now);
  const ongoing = exam?.startTime && now >= examStart(exam);
  const days = exam && !exam.startTime ? examDaysAway(exam, now) : null;
  const done = !exam && !allHidden ? scheduleCompletion(exams, now) : {completed:false,lastDate:null};
  return <HStack as="section" className="hero" data-completed={done.completed ? '' : undefined} gap={8} vAlign="center" hAlign="between" aria-label={done.completed ? 'Examination status' : 'Next exam countdown'}>
    <VStack gap={3}>
      {exam ? <>
        <Text type="supporting" className="eyebrow">{ongoing ? 'Exam in progress · time until finish' : exam.startTime ? 'Time until next exam' : 'Days until exam date'}</Text>
        <Heading level={2}>{exam.needsChoice ? exam.name : title(exam.name)}</Heading>
        <Text type="supporting">{day(exam.date)}, <ExamDate value={exam.date} showYear={showYear}/> · {exam.startTime
          ? <><ExamTime exam={exam}/> IST</>
          : <>{sessionLabel(exam.session)} · exact time pending</>}{exam.calendarSlot ? ' · '+exam.calendarSlot : exam.slot ? ' · Slot '+exam.slot : ''}</Text>
        {exam.isUnresolved && <Text type="supporting">Check your registered subject code.</Text>}
        {exam.needsChoice && <Text type="supporting">Session confirmed; choose your registered paper below.</Text>}
      </> : done.completed ? <>
        <Text type="supporting" className="eyebrow">Completed</Text>
        <Heading level={2}>Completed — last exam held on <time dateTime={done.lastDate}>{formatExamDate(done.lastDate)}</time></Heading>
        <Text type="supporting" className="publication"><a href={pickerUrl({university:universityId})}>Browse {universityLabel} timetables</a></Text>
      </> : <>
        <Heading level={2}>{allHidden ? 'All papers are hidden.' : 'No upcoming exams'}</Heading>
      </>}
    </VStack>
    {exam && (exam.startTime ? <HStack gap={4} className="timer" role="timer" aria-label={ongoing ? 'Time until exam finishes' : 'Time until next exam'}>
      {parts((ongoing ? examEnd(exam) : examStart(exam)) - now).map((value,index) =>
        <VStack key={index} gap={2} className="unit" hAlign="center">
          <Text type="display-3" hasTabularNumbers>{String(value).padStart(2,'0')}</Text>
          <Text type="supporting">{['Days','Hours','Minutes','Seconds'][index]}</Text>
        </VStack>)}
    </HStack> : <Text type="display-3">{days ? days + (days === 1 ? ' day' : ' days') : 'Today'}</Text>)}
  </HStack>;
}

function TimetableClock() {
  const now = useClock(1000);
  return <HStack hAlign="end" wrap="wrap" gap={3} className="timetable-clock">
    <Text type="supporting" hasTabularNumbers><time dateTime={new Date(now).toISOString()}>{footerTime.format(now).toUpperCase()} IST</time></Text>
  </HStack>;
}

function ChoiceSelector({group,value,onChange}) {
  if (group.kind==='open-elective') return <Selector label={group.label} isLabelHidden size="sm"
    placeholder="Choose your open elective" searchPlaceholder="Search by course name or code"
    hasSearch hasClear presentation="adaptive" value={value || null}
    options={group.options.map(exam=>({value:exam.code,label:exam.code+' · '+title(exam.name)}))}
    onChange={onChange} containerClassName="elective"/>;

  return <Selector label={group.label} isLabelHidden size="sm"
    placeholder={group.kind==='programme-elective' ? 'Choose your elective' : 'Choose your registered paper'}
    value={value||''} options={group.options.map(exam=>({value:exam.code,label:title(exam.name)}))}
    onChange={onChange} containerClassName="elective"/>;
}

function SourceLinks({data}) {
  const source = data.source;
  const timingSource = source.sessionTiming?.manual || source.sessionTiming?.source;
  if (isSlotBased(data)) return <>
    <Text type="supporting" className="publication"><strong>Slot-based timetable</strong> · {slotBasedNotice}</Text>
    <Text type="supporting" className="publication">
      <a href={source.archivedPdf}>Official exam calendar</a>{' · '}
      <a href={data.curriculumSource.url+'#page='+data.curriculumSource.page}>Curriculum</a>
      {timingSource && <> · <a href={timingSource.url+'#page='+timingSource.page}>Session timing rules</a></>}
    </Text>
  </>;
  const pdf = source.url || source.archivedPdf;
  return <Text type="supporting" className="publication">
    {source.noticeUrl && <a href={source.noticeUrl} target="_blank" rel="noopener noreferrer">Official notice</a>}
    {source.noticeUrl && pdf && ' · '}
    {pdf && <a href={pdf} target="_blank" rel="noopener noreferrer">{source.url ? 'Source PDF' : 'Source PDF (archived copy)'}</a>}
    {data.curriculumSource && data.choiceGroups.some(group=>group.kind==='open-elective') &&
      <> · <a href={data.curriculumSource} target="_blank" rel="noopener noreferrer">Elective curriculum</a></>}
    {data.universityId === 'anna-university' && source.history?.map((item,index)=><React.Fragment key={item.url}>
      {' · '}<a href={item.url} target="_blank" rel="noopener noreferrer">
        {item.kind==='addition' ? 'Official addition' : 'Official amendment'}{index ? ' ' + (index+1) : ''}
      </a>
    </React.Fragment>)}
  </Text>;
}

function ExamRow({exam, today, now, showYear, group, selected, choose, registered, remove}) {
  const current = exam.date === today;
  const openElective = group?.kind === 'open-elective';
  const name = openElective && !exam.code ? group.label : title(exam.name);
  return <tr role="row" className={`exam-row ${current ? 'today' : ''}`} aria-current={current ? 'date' : undefined}>
    <td role="cell" className="date-cell"><VStack gap={1} className="date-and-day">
      {exam.date ? <ExamDate value={exam.date} showYear={showYear} withDay/> : <Text type="supporting">Choose a paper</Text>}
    </VStack></td>
    <th role="rowheader" scope="row" className="subject-cell">
      <VStack gap={2}>
        <HStack vAlign="center" gap={2}><Text className="exam-marker" aria-hidden="true">◆</Text><Text type="label">{name}</Text></HStack>
        {(!openElective || exam.code) && <Text type="code" color="secondary">
          {exam.code||exam.pattern||'Select registered paper'}{openElective ? ' · '+group.label : exam.calendarSlot ? ' · Separate sitting' : exam.slot?' · Slot '+exam.slot:''}
        </Text>}
        {group && <ChoiceSelector group={group} value={selected} onChange={value=>choose(group,value)}/>}
        {exam.isUnresolved && <Text type="supporting" className="choice-note">Check your registered subject code.</Text>}
        {exam.needsChoice && !openElective && <Text type="supporting" className="choice-note">{group.kind==='programme-elective'
          ? 'Select your elective; all listed options share this session.' : 'Confirm the common paper assigned by your college.'}</Text>}
      </VStack>
    </th>
    <td role="cell" className="time-cell">
      <Text type="supporting" className="mobile-field" aria-hidden="true">Time · IST</Text>
      {!exam.date ? '—' : exam.startTime ? <><ExamTime exam={exam}/>{exam.endTime && <Text type="supporting"> to <ExamTime exam={exam} end/></Text>}</> :
        <>{sessionLabel(exam.session)}<Text type="supporting" className="pending-time">Exact time pending</Text></>}
    </td>
    <td role="cell" className="remaining"><Text type="supporting" className="mobile-field" aria-hidden="true">Time left</Text>
      <Text type="label" hasTabularNumbers>{exam.date ? remaining(exam,now,today) : '—'}</Text>
    </td>
    {registered && <td role="cell" className="action-cell">{remove && <IconButton id={removeButtonId(exam.id)} className="paper-remove"
      icon={<Icon icon="close" color="secondary"/>} label={['Hide',exam.code,name].filter(Boolean).join(' ')}
      tooltip="Hide paper" variant="ghost" onClick={event=>remove(exam,event)}/>}</td>}
  </tr>;
}

function PreparationRow({value, today, showYear, registered, expanded}) {
  return <tr role="row" className={`leave-row ${value===today ? 'today' : ''}`} aria-hidden={!expanded}
    aria-current={value===today ? 'date' : undefined}>
    <td role="cell" className="date-cell"><VStack className="leave-reveal"><VStack className="leave-clip">
      <VStack gap={1} className="date-and-day"><ExamDate value={value} showYear={showYear} withDay/></VStack>
    </VStack></VStack></td>
    <th role="rowheader" scope="row" className="subject-cell"><VStack className="leave-reveal"><VStack className="leave-clip">
      <HStack className="leave-description" vAlign="center" gap={2}>
      <Text className="leave-marker" aria-hidden="true">│</Text><Text type="supporting">Preparation day</Text>
      {value===today && <Text type="label" className="today-label">Today</Text>}
      </HStack>
    </VStack></VStack></th>
    <td role="cell" className="time-cell"></td><td role="cell" className="remaining"></td>
    {registered && <td role="cell" className="action-cell"></td>}
  </tr>;
}

function NoticeRow({notice, showYear, registered}) {
  return <tr role="row" className="window-row">
    <td role="cell" className="date-cell"><ExamDate value={notice.startDate} showYear={showYear}/>–<ExamDate value={notice.endDate} showYear={showYear}/>
      <Text type="supporting">{day(notice.startDate)}–{day(notice.endDate)}</Text></td>
    <th role="rowheader" scope="row" className="subject-cell"><Text type="label">{notice.title}</Text>
      <Text type="supporting">Possible date window · exact date and time unannounced</Text></th>
    <td role="cell" className="time-cell"><Text type="supporting">{notice.durationMinutes/60}-hour exam</Text></td>
    <td role="cell" className="remaining"><Text type="supporting">Date pending</Text></td>
    {registered && <td role="cell" className="action-cell"></td>}
  </tr>;
}

function Schedule({exams,allExams,data,preferences,choose,remove,registered,expanded,today,now,showYear}) {
  const scheduledChoices = new Set(allExams.map(exam=>exam.choiceGroup));
  const undatedElectives = data.choiceGroups
    .filter(group=>group.kind==='open-elective' && !scheduledChoices.has(group.id))
    .map(group=>({name:group.label,choiceGroup:group.id}));
  const rows = useMemo(() => {
    const byDate = new Map();
    for (const exam of exams) {
      if (!byDate.has(exam.date)) byDate.set(exam.date,[]);
      byDate.get(exam.date).push(exam);
    }
    return calendarDays(exams,now).flatMap(value=>byDate.get(value) || [value]);
  }, [exams,now]);
  return <section id="daily-schedule" className={registered ? 'schedule schedule--removable' : 'schedule'} aria-label="Daily exam and preparation timeline" tabIndex={rows.length ? 0 : undefined}>
    {(rows.length>0 || undatedElectives.length>0 || data.additionalNotices?.length>0) && <table role="table" className="schedule-table">
      <caption className="sr-only">Exam schedule</caption>
      <thead role="rowgroup"><tr role="row" className="column-head">
        <th scope="col" role="columnheader">Date / day</th>
        <th scope="col" role="columnheader">Subject</th>
        <th scope="col" role="columnheader">Time · IST</th>
        <th scope="col" role="columnheader" className="remaining">Time left</th>
        {registered && <th scope="col" role="columnheader" className="action-cell"><span className="sr-only">Actions</span></th>}
      </tr></thead>
      <tbody role="rowgroup" data-preparation-expanded={expanded}>
        {[...rows,...undatedElectives].map(item=>{
          if (typeof item==='string') return <PreparationRow key={item} value={item} today={today}
            showYear={showYear} registered={registered} expanded={expanded}/>;
          const group = data.choiceGroups.find(option=>option.id===item.choiceGroup);
          return <ExamRow key={item.choiceGroup || item.id} exam={item} today={today} now={now} showYear={showYear} group={group}
            selected={group && preferences[group.id]} choose={choose} registered={registered} remove={registered && item.id ? remove : undefined}/>;
        })}
        {data.additionalNotices?.map(notice=><NoticeRow key={notice.id} notice={notice} showYear={showYear} registered={registered}/>)}
      </tbody>
    </table>}
  </section>;
}

function TimetableContent({data,registered,hasBranchPicker,archived}) {
  const key = preferenceKey(data);
  const [preferences,setPreferences] = useState(()=>readPreferences(key));
  const [hidden,setHidden] = useState([]);
  const [expanded,setExpanded] = useState(false);
  const [shareFallback,setShareFallback] = useState('');
  const now = useClock(60000);
  const showToast = useToast();
  const removalToasts = useRef(new Map());
  const nextFocus = useRef(null);
  const today = dateKey(now);
  const allExams = useMemo(()=>resolveExams(data,preferences),[data,preferences]);
  const exams = useMemo(()=>hidden.length ? allExams.filter(exam=>!hidden.includes(exam.id)) : allExams,[allExams,hidden]);
  const removed = hidden.length ? allExams.filter(exam=>hidden.includes(exam.id)) : [];
  const allHidden = removed.length>0 && !exams.length;
  const showYear = new Set(data.cycle.label.match(/\b20\d{2}\b/g)).size>1 ||
    allExams[0]?.date.slice(0,4) !== allExams.at(-1)?.date.slice(0,4);
  const universityId = data.universityId || 'ktu';
  const identity = timetableIdentity(data);
  const publication = officialDate(data);
  const verified = verifiedOn(data);
  const sameSession = registered && exams.length > new Set(exams.map(exam=>exam.date+' '+(exam.startTime||exam.session))).size;
  const unselected = data.choiceGroups.filter(group=>group.kind!=='open-elective' &&
    !group.options.some(option=>option.code===preferences[group.id]));

  useEffect(()=>{
    try {localStorage.setItem(key,JSON.stringify(preferences));} catch {}
  },[key,preferences]);

  useLayoutEffect(()=>{
    if (nextFocus.current) document.getElementById(nextFocus.current)?.focus({preventScroll:true});
    nextFocus.current=null;
  },[hidden]);

  function choose(group,value) {
    setPreferences(current=>({...current,[group.id]:value}));
  }

  function restorePaper(exam,event) {
    if (event.detail===0) nextFocus.current=removeButtonId(exam.id);
    setHidden(current=>current.filter(id=>id!==exam.id));
    removalToasts.current.get(exam.id)?.();
  }

  function removePaper(exam,event) {
    if (hidden.includes(exam.id)) return;
    if (event.detail===0) {
      const index=exams.indexOf(exam);
      const adjacent=exams[index+1]||exams[index-1];
      nextFocus.current=adjacent ? removeButtonId(adjacent.id) : 'restore-papers';
    }
    setHidden(current=>[...current,exam.id]);
    const name=exam.code || title(exam.name);
    const dismiss=showToast({
      body:'Paper hidden · '+name,
      autoHideDuration:8000,
      onHide:()=>{if(removalToasts.current.get(exam.id)===dismiss) removalToasts.current.delete(exam.id);},
      endContent:<Button label={'Undo hiding '+name} variant="ghost" size="sm" onClick={event=>restorePaper(exam,event)}>Undo</Button>,
    });
    removalToasts.current.set(exam.id,dismiss);
  }

  function restorePapers(event) {
    if (event.detail===0&&allExams.length) nextFocus.current=removeButtonId(allExams[0].id);
    removalToasts.current.forEach(dismiss=>dismiss());
    setHidden([]);
  }

  async function shareTimetable() {
    const url = document.querySelector('link[rel="canonical"]')?.href || new URL(location.pathname,location.origin).href;
    try {
      if (navigator.share) {
        await navigator.share({title:identity.title,url});
        return;
      }
    } catch (error) {
      if (error.name==='AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareFallback('');
      showToast({body:'Timetable link copied.'});
    } catch {
      setShareFallback(url);
    }
  }

  const shareSlot = document.getElementById('timetable-share-slot');
  return <>
    {shareSlot && createPortal(<IconButton size="lg" variant="ghost" className="timetable-share"
      label="Share timetable" tooltip="Share timetable" onClick={shareTimetable}
      icon={<Icon icon="upload" color="secondary"/>}/>,shareSlot)}
    <VStack as="main" className="page" gap={8}>
      <Text as="p" className="print-title">{identity.universityLabel} BTECH {data.branch.label} Sem. Exam TimeTable</Text>
      <VStack as="section" className="screen-intro" gap={3}>
        <PickerBreadcrumbs items={timetableBreadcrumbs(data,hasBranchPicker)}/>
        <Heading level={1} className="page-title">{data.branch.name}{' '}
          <Text as="span" type="supporting" color="secondary" className="page-title-context">{identity.headingContext}</Text>
        </Heading>
        <Text color="secondary">{identity.context}{archived ? ' · Archived cycle' : ''}
          {data.institutionScope==='affiliated-colleges' ? ' · Affiliated non-autonomous colleges' : ''}</Text>
        {!isSlotBased(data) && <Text type="supporting" className="publication">Based on the university’s detailed timetable.</Text>}
        {(publication || verified) && <Text type="supporting" className="publication">
          {publication && <>{publication.label} <ExamDate value={publication.value} showYear/></>}
          {publication && verified && ' · '}
          {verified && <>Last verified <ExamDate value={verified} showYear/></>}
        </Text>}
        {(data.source.url || data.source.archivedPdf || data.source.noticeUrl) && <SourceLinks data={data}/>}
        {data.coverageNote && <Text type="supporting" className="publication">{data.coverageNote}</Text>}
        {data.registeredPapersPath && <Text type="supporting" className="publication"><a href={data.registeredPapersPath+'/'}>
          View all hall-ticket papers
        </a></Text>}
        <Text type="supporting" className="publication"><a href={'/timetables/#'+universityId+'-s'+data.semester}>
          Other S{data.semester} timetables
        </a>{' · '}<a href={reportUrl(location.pathname)}>Report an issue</a></Text>
        {shareFallback && <label className="share-fallback">Timetable link
          <input autoFocus readOnly value={shareFallback} onFocus={event=>event.target.select()}/>
        </label>}
      </VStack>
      <Countdown exams={exams} showYear={showYear} allHidden={allHidden} universityId={universityId} universityLabel={identity.universityLabel}/>
      <VStack as="section" gap={4} aria-labelledby="schedule-heading">
        <Heading level={2} id="schedule-heading">Your Schedule</Heading>
        {registered && <Text type="supporting" className="choice-note">Hide papers that aren't on your hall ticket.</Text>}
        {sameSession && <Text type="supporting" className="choice-note">Some papers share a session.</Text>}
        <HStack className="schedule-toolbar" vAlign="center" hAlign="between" gap={3} wrap="wrap">
          {exams.length>0 && <Button className="gap-toggle" label={expanded?'Hide preparation days':'Show preparation days'}
            variant="ghost" size="sm" aria-expanded={expanded} aria-controls="daily-schedule" onClick={()=>setExpanded(value=>!value)}>
            <svg className="gap-chevron" data-expanded={expanded} viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
            {expanded?'Hide preparation days':'Show preparation days'}
          </Button>}
          <HStack gap={3} wrap="wrap" vAlign="center">
            {removed.length>0 && <Button id="restore-papers" label={allHidden ? 'Show all papers' : 'Show all'} variant="ghost" size="sm" onClick={restorePapers}/>}
            <Button label="Print" variant="ghost" size="sm" onClick={()=>window.print()}/>
          </HStack>
        </HStack>
        {removed.length>0 && <details className="removed-papers">
          <summary>{removed.length} {removed.length===1 ? 'paper' : 'papers'} hidden</summary>
          <ul>{removed.map(exam=><li key={exam.id}>
            <Button label={'Restore '+[exam.code,title(exam.name)].filter(Boolean).join(' ')} variant="ghost" size="sm"
              onClick={event=>restorePaper(exam,event)}/>
          </li>)}</ul>
        </details>}
        <Schedule exams={exams} allExams={allExams} data={data} preferences={preferences} choose={choose} remove={removePaper}
          registered={registered} expanded={expanded} today={today} now={now} showYear={showYear}/>
        {data.choiceGroups.filter(group=>group.kind!=='open-elective' && !allExams.some(exam=>exam.choiceGroup===group.id)).map(group=><VStack key={group.id} gap={2} className="schedule-choices">
          <Text>{group.label} · choose a paper to confirm its date</Text>
          <ChoiceSelector group={group} value={preferences[group.id]} onChange={value=>choose(group,value)}/>
        </VStack>)}
        {unselected.length>0 && <Text type="supporting" className="choice-note">{unselected.map(group=>
          group.kind==='programme-elective'?'Choose your registered elective.':'Your college assigns the Slot G common paper.').join(' ')}</Text>}
      </VStack>
      <TimetableClock/>
    </VStack>
  </>;
}

export default function Timetable({data,hasBranchPicker,archived}) {
  const theme=useThemeChoice();
  const registered=usesRegisteredPapers(data);
  return <Theme theme={timetableTheme} mode={theme.mode}>
    <ToastViewport key={preferenceKey(data)+':'+timetableScope(data).mode} position="bottomEnd"
      inset={{bottom:'var(--site-footer-clearance)'}}>
      <TimetableContent data={data} registered={registered} hasBranchPicker={hasBranchPicker} archived={archived}/>
    </ToastViewport>
  </Theme>;
}
