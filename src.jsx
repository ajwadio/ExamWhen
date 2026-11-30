import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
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
import ThemeChoice from './theme-choice.jsx';
import {PICKER_UNIVERSITIES, pickerUrl, timetableScope} from './selection.mjs';
import {reportUrl} from './report.mjs';
import {resolveExams, examStart, examEnd, examDateTime, dateKey, calendarDays, officialDate, nextExam, examDaysAway, timetableCoverageNote, usesRegisteredPapers, ktuSupply, selectedSupplyExams} from './timetable-data.mjs';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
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
const getHiddenPapers = preferences => Array.isArray(preferences.hiddenPapers) ? preferences.hiddenPapers : [];
const preferenceKey = data => `examwhen-electives:${data.universityId||'ktu'}:${data.scheme}:s${data.semester}:${data.branch.id}${data.cycle.id?':'+data.cycle.id:''}`;

function readPreferences(key) {
  try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};}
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

function Countdown({exams, showYear, emptySchedule, selectSupplyPapers}) {
  const now = useClock(1000);
  const exam = nextExam(exams, now);
  const ongoing = exam?.startTime && now >= examStart(exam);
  const days = exam && !exam.startTime ? examDaysAway(exam, now) : null;
  return <HStack as="section" className="hero" gap={8} vAlign="center" hAlign="between" aria-label="Next exam countdown">
    <VStack gap={3}>
      {exam ? <>
        <Text type="supporting" className="eyebrow">{ongoing ? 'Exam in progress · time until finish' : exam.startTime ? 'Time until next exam' : 'Days until exam date'}</Text>
        <Heading level={2}>{exam.needsChoice ? exam.name : title(exam.name)}</Heading>
        <Text type="supporting">{day(exam.date)}, <ExamDate value={exam.date} showYear={showYear}/> · {exam.startTime
          ? <><ExamTime exam={exam}/> IST</>
          : <>{sessionLabel(exam.session)} · exact time pending</>}{exam.slot ? ' · Slot ' + exam.slot : ''}</Text>
        {exam.isUnresolved && <Text type="supporting">Check your registered subject code.</Text>}
        {exam.needsChoice && <Text type="supporting">Session confirmed; choose your registered paper below.</Text>}
      </> : <>
        <Heading level={2}>{selectSupplyPapers ? 'Choose your registered papers' : emptySchedule ? 'No papers in your schedule' : 'No upcoming exams'}</Heading>
        {selectSupplyPapers && <Text type="supporting">Your countdown starts after you select papers from your hall ticket.</Text>}
        {emptySchedule && <Text type="supporting">Restore papers to see your countdown.</Text>}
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

function FooterClock() {
  const now = useClock(1000);
  return <HStack as="footer" hAlign="end" wrap="wrap" gap={3} className="footer">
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

function ExamRow({exam, today, now, showYear, group, selected, choose, remove}) {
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
          {exam.code||exam.pattern||'Select registered paper'}{openElective ? ' · '+group.label : exam.slot?' · Slot '+exam.slot:''}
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
    {remove && <td role="cell" className="action-cell"><IconButton id={removeButtonId(exam.id)} className="paper-remove"
      icon={<Icon icon="close"/>} label={['Remove',exam.code,name].filter(Boolean).join(' ')}
      tooltip="Remove paper" variant="ghost" onClick={event=>remove(exam,event)}/></td>}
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

function Schedule({exams,data,preferences,choose,remove,registered,expanded,today,now,showYear}) {
  const scheduledChoices = new Set(exams.map(exam=>exam.choiceGroup));
  const undatedElectives = data.choiceGroups
    .filter(group=>group.kind==='open-elective' && !scheduledChoices.has(group.id))
    .map(group=>({name:group.label,choiceGroup:group.id}));
  const rows = useMemo(() => {
    const byDate = new Map();
    for (const exam of exams) {
      if (!byDate.has(exam.date)) byDate.set(exam.date,[]);
      byDate.get(exam.date).push(exam);
    }
    return calendarDays(exams,today).flatMap(value=>byDate.get(value) || [value]);
  }, [exams,today]);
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
            selected={group && preferences[group.id]} choose={choose} remove={registered ? remove : undefined}/>;
        })}
        {data.additionalNotices?.map(notice=><NoticeRow key={notice.id} notice={notice} showYear={showYear} registered={registered}/>)}
      </tbody>
    </table>}
  </section>;
}

function TimetableContent({data,theme,registered}) {
  const key = preferenceKey(data);
  const [preferences,setPreferences] = useState(()=>readPreferences(key));
  const [expanded,setExpanded] = useState(false);
  const now = useClock(60000);
  const showToast = useToast();
  const removalToasts = useRef(new Map());
  const nextFocus = useRef(null);
  const today = dateKey(now);
  const allExams = useMemo(()=>resolveExams(data,preferences),[data,preferences]);
  const hidden = getHiddenPapers(preferences);
  const supply = ktuSupply(data);
  const exams = useMemo(()=>supply ? selectedSupplyExams(allExams,preferences.supplyPapers) :
    registered ? allExams.filter(exam=>!hidden.includes(exam.id)) : allExams,[supply,registered,allExams,hidden,preferences.supplyPapers]);
  const removed = registered ? allExams.filter(exam=>hidden.includes(exam.id)) : [];
  const emptySchedule = registered&&!exams.length;
  const showYear = new Set(data.cycle.label.match(/\b20\d{2}\b/g)).size>1 ||
    allExams[0]?.date.slice(0,4) !== allExams.at(-1)?.date.slice(0,4);
  const universityId = data.universityId || 'ktu';
  const university = PICKER_UNIVERSITIES.find(item=>item.id===universityId).label;
  const publication = officialDate(data);
  const coverageNote = timetableCoverageNote(data);
  const sameSession = registered && exams.length > new Set(exams.map(exam=>exam.date+' '+(exam.startTime||exam.session))).size;
  const unselected = data.choiceGroups.filter(group=>group.kind!=='open-elective' &&
    !group.options.some(option=>option.code===preferences[group.id]));

  useEffect(()=>{
    try {localStorage.setItem(key,JSON.stringify(preferences));} catch {}
  },[key,preferences]);

  useLayoutEffect(()=>{
    if (nextFocus.current) document.getElementById(nextFocus.current)?.focus({preventScroll:true});
    nextFocus.current=null;
  },[preferences]);

  function choose(group,value) {
    setPreferences(current=>({...current,[group.id]:value}));
  }

  function chooseSupplyPaper(code, checked) {
    setPreferences(current=>{
      const codes = Array.isArray(current.supplyPapers) ? current.supplyPapers : [];
      return {...current,supplyPapers:checked ? [...new Set([...codes,code])] : codes.filter(paper=>paper!==code)};
    });
  }

  function restorePaper(exam,event) {
    if (event.detail===0) nextFocus.current=removeButtonId(exam.id);
    setPreferences(current=>({...current,hiddenPapers:getHiddenPapers(current).filter(id=>id!==exam.id)}));
    removalToasts.current.get(exam.id)?.();
  }

  function removePaper(exam,event) {
    if (hidden.includes(exam.id)) return;
    if (event.detail===0) {
      const index=exams.indexOf(exam);
      const adjacent=exams[index+1]||exams[index-1];
      nextFocus.current=adjacent ? removeButtonId(adjacent.id) : 'restore-papers';
    }
    setPreferences(current=>({...current,hiddenPapers:[...getHiddenPapers(current),exam.id]}));
    const name=exam.code || title(exam.name);
    const dismiss=showToast({
      body:'Row removed · '+name,
      autoHideDuration:8000,
      onHide:()=>{if(removalToasts.current.get(exam.id)===dismiss) removalToasts.current.delete(exam.id);},
      endContent:<Button label={'Undo removal of '+name} variant="ghost" size="sm" onClick={event=>restorePaper(exam,event)}>Undo</Button>,
    });
    removalToasts.current.set(exam.id,dismiss);
  }

  function restorePapers(event) {
    if (event.detail===0&&allExams.length) nextFocus.current=removeButtonId(allExams[0].id);
    removalToasts.current.forEach(dismiss=>dismiss());
    setPreferences(current=>({...current,hiddenPapers:[]}));
  }

  return <>
    <header className="topbar"><HStack className="nav" vAlign="center" hAlign="between" gap={4}>
      <Button className="timetable-logo" variant="ghost" label="ExamWhen? home" href="/">ExamWhen<em>?</em></Button>
      <ThemeChoice choice={theme.choice} onChange={theme.selectTheme}/>
    </HStack></header>
    <VStack as="main" className="page" gap={8}>
      <Heading level={1} className="print-title">{university} BTECH {data.branch.label} Sem. Exam TimeTable</Heading>
      <VStack as="section" className="screen-intro" gap={3}>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <Button className="back-to-branches" label="Choose another branch" size="sm" variant="ghost"
            href={pickerUrl(timetableScope(data))}/>
          <Text type="supporting" className="eyebrow">{university} · B.TECH · SEMESTER {String(data.semester).padStart(2,'0')}</Text>
        </HStack>
        <Heading level={1} className="page-title">{data.branch.name}</Heading>
        <Text color="secondary">{data.curriculumLabel ? data.curriculumLabel+' '+data.scheme : data.scheme+' Scheme'} / {data.cycle.label}
          {supply ? ' · Supply Exams' : ''}
          {data.institutionScope==='affiliated-colleges' ? ' · Affiliated non-autonomous colleges' : ''}</Text>
        {publication && <Text type="supporting" className="publication">{publication.label} <ExamDate value={publication.value} showYear/></Text>}
        {(data.source.url || data.source.archivedPdf || data.source.noticeUrl) && <SourceLinks data={data}/>}
        {coverageNote && <Text type="supporting" className="publication">{coverageNote}</Text>}
        {data.registeredPapersPath && <Text type="supporting" className="publication"><a href={data.registeredPapersPath+'/'}>
          View all hall-ticket papers
        </a></Text>}
        <Text type="supporting" className="publication"><a href={reportUrl(location.pathname)}>Report an issue</a></Text>
      </VStack>
      <Countdown exams={exams} showYear={showYear} emptySchedule={emptySchedule} selectSupplyPapers={supply&&!exams.length}/>
      <VStack as="section" gap={4} aria-labelledby="schedule-heading">
        {sameSession && <Text type="supporting" className="choice-note">Some papers share a session. Check your hall ticket.</Text>}
        <Heading level={2} id="schedule-heading">{supply&&!exams.length ? 'Published Supply Schedule' : 'Your Schedule'}</Heading>
        {supply && <details className="removed-papers">
          <summary>Choose registered papers ({exams.length} selected)</summary>
          <ul>{allExams.map(exam=><li key={exam.id}><CheckboxInput
            label={exam.code+' · '+title(exam.name)} value={exams.includes(exam)}
            onChange={checked=>chooseSupplyPaper(exam.code,checked)}/></li>)}</ul>
        </details>}
        <HStack className="schedule-toolbar" vAlign="center" hAlign="between" gap={3} wrap="wrap">
          {exams.length>0 && <Button className="gap-toggle" label={expanded?'Hide preparation days':'Show preparation days'}
            variant="ghost" size="sm" aria-expanded={expanded} aria-controls="daily-schedule" onClick={()=>setExpanded(value=>!value)}>
            <svg className="gap-chevron" data-expanded={expanded} viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
            {expanded?'Hide preparation days':'Show preparation days'}
          </Button>}
          <HStack gap={3} wrap="wrap" vAlign="center">
            {removed.length>0 && <Button id="restore-papers" label="Restore all papers" variant="ghost" size="sm" onClick={restorePapers}/>}
            <Button label="Print" variant="ghost" size="sm" onClick={()=>window.print()}/>
          </HStack>
        </HStack>
        {removed.length>0 && <details className="removed-papers">
          <summary>Removed papers ({removed.length})</summary>
          <ul>{removed.map(exam=><li key={exam.id}>
            <Button label={'Restore '+[exam.code,title(exam.name)].filter(Boolean).join(' ')} variant="ghost" size="sm"
              onClick={event=>restorePaper(exam,event)}/>
          </li>)}</ul>
        </details>}
        <Schedule exams={supply&&!exams.length ? allExams : exams} data={data} preferences={preferences} choose={choose} remove={removePaper}
          registered={registered} expanded={expanded&&(!supply||exams.length>0)} today={today} now={now} showYear={showYear}/>
        {data.choiceGroups.filter(group=>group.kind!=='open-elective' && !exams.some(exam=>exam.choiceGroup===group.id)).map(group=><VStack key={group.id} gap={2} className="schedule-choices">
          <Text>{group.label} · choose a paper to confirm its date</Text>
          <ChoiceSelector group={group} value={preferences[group.id]} onChange={value=>choose(group,value)}/>
        </VStack>)}
        {unselected.length>0 && <Text type="supporting" className="choice-note">{unselected.map(group=>
          group.kind==='programme-elective'?'Choose your registered elective.':'Your college assigns the Slot G common paper.').join(' ')}</Text>}
      </VStack>
      <FooterClock/>
    </VStack>
  </>;
}

export default function Timetable({data}) {
  const theme=useThemeChoice();
  const registered=usesRegisteredPapers(data);
  const content=<TimetableContent data={data} theme={theme} registered={registered}/>;
  return <Theme theme={timetableTheme} mode={theme.mode}>
    {registered ? <ToastViewport position="bottomEnd">{content}</ToastViewport> : content}
  </Theme>;
}
