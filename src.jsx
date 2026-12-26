import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Theme} from '@astryxdesign/core/theme';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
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
import {resolveExams, examStart, examEnd, examDateTime, dateKey, calendarDays, officialDate, nextExam, examDaysAway, scheduleCompletion, formatExamDate, usesRegisteredPapers, isSlotBased, slotBasedNotice, choiceCaveats, activeNoticeCount, timetableIdentity, verifiedOn} from './timetable-data.mjs';
import {isMobileOrWebView, isRestrictedWebView, posterBaseName, triggerBlobDownload} from './print-pdf.mjs';
import {buildPosterModel, generateQrSvgData} from './poster-utils.mjs';
import PrintPoster from './poster.jsx';
import './timetable.css';
import './style.css';

const formatter = options => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata', ...options});
const shortDate = formatter({day:'2-digit', month:'short'});
const fullDate = formatter({day:'2-digit', month:'short', year:'numeric'});
const weekday = formatter({weekday:'long'});
const clockTime = formatter({hour:'numeric', minute:'2-digit', hour12:true});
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

function primarySourceLink(data) {
  const source = data.source;
  const pdf = source.archivedPdf || source.url;
  if (!pdf) return null;
  if (isSlotBased(data)) return {href:source.archivedPdf,label:'Official exam calendar'};
  return {href:pdf,label:source.archivedPdf ? 'Source PDF (archived copy)' : 'Source PDF'};
}

function SecondarySourceLinks({data}) {
  const source = data.source;
  const timingSource = source.sessionTiming?.manual || source.sessionTiming?.source;
  const links = [];
  if (isSlotBased(data)) {
    links.push(<a key="curriculum" href={data.curriculumSource.url+'#page='+data.curriculumSource.page}>Curriculum</a>);
    if (timingSource) links.push(<a key="timing" href={timingSource.url+'#page='+timingSource.page}>Session timing rules</a>);
  } else {
    if (source.noticeUrl) links.push(<a key="notice" href={source.noticeUrl} target="_blank" rel="noopener noreferrer">Official notice</a>);
    if (data.curriculumSource && data.choiceGroups.some(group=>group.kind==='open-elective')) {
      links.push(<a key="elective" href={data.curriculumSource} target="_blank" rel="noopener noreferrer">Elective curriculum</a>);
    }
    if (data.universityId === 'anna-university') {
      source.history?.forEach((item,index)=>links.push(
        <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer">
          {item.kind==='addition' ? 'Official addition' : 'Official amendment'}{index ? ' ' + (index+1) : ''}
        </a>
      ));
    }
  }
  if (!links.length) return null;
  return <Text type="supporting" className="publication">
    {links.map((node,index)=><React.Fragment key={node.key}>{index ? ' · ' : null}{node}</React.Fragment>)}
  </Text>;
}

function ExamRow({exam, today, now, showYear, group, selected, choose, registered, remove}) {
  const current = exam.date === today;
  const postponed = exam.status === 'postponed';
  const openElective = group?.kind === 'open-elective';
  const name = openElective && !exam.code ? group.label : title(exam.name);
  const originalTime = postponed && exam.originalStartTime && exam.originalEndTime
    ? `${time(Date.parse(examDateTime(exam.originalDate || '2026-01-01', exam.originalStartTime)))} to ${time(Date.parse(examDateTime(exam.originalDate || '2026-01-01', exam.originalEndTime)))}`
    : 'TBA';
  const noticeText = postponed ? [exam.noticeNumber, exam.noticeDate && `(${date(exam.noticeDate, true)})`].filter(Boolean).join(' ') : '';
  return <tr role="row" className={`exam-row ${current ? 'today' : ''}`} aria-current={current ? 'date' : undefined}>
    <td role="cell" className="date-cell"><VStack gap={1} className="date-and-day">
      {exam.date ? <ExamDate value={exam.date} showYear={showYear} withDay/> :
        postponed ? <><Text type="label">Postponed</Text><Text type="supporting">Revised date TBA</Text></> :
          <Text type="supporting">Choose a paper</Text>}
    </VStack></td>
    <th role="rowheader" scope="row" className="subject-cell">
      <VStack gap={2}>
        <HStack vAlign="center" gap={2}><Text className="exam-marker" aria-hidden="true">◆</Text><Text type="label">{name}</Text></HStack>
        {(!openElective || exam.code) && <Text type="code" color="secondary">
          {exam.code||exam.pattern||'Select registered paper'}{openElective ? ' · '+group.label : exam.calendarSlot ? ' · Separate sitting' : exam.slot?' · Slot '+exam.slot:''}
        </Text>}
        {group && <ChoiceSelector group={group} value={selected} onChange={value=>choose(group,value)}/>}
        {postponed && <Text type="supporting" className="choice-note">
          {exam.originalDate ? `Originally ${date(exam.originalDate, true)}` : 'Postponed · revised date TBA'}
          {noticeText && <> · {exam.noticeUrl ? <a href={exam.noticeUrl} target="_blank" rel="noopener noreferrer">{noticeText}</a> : noticeText}</>}
        </Text>}
        {exam.isUnresolved && !postponed && <Text type="supporting" className="choice-note">Check your registered subject code.</Text>}
        {exam.needsChoice && !openElective && <Text type="supporting" className="choice-note">{group.kind==='programme-elective'
          ? 'Select your elective; all listed options share this session.' : 'Confirm the common paper assigned by your college.'}</Text>}
      </VStack>
    </th>
    <td role="cell" className="time-cell">
      <Text type="supporting" className="mobile-field" aria-hidden="true">Time · IST</Text>
      {!exam.date ? (postponed ? originalTime : '—') : exam.startTime ? <><ExamTime exam={exam}/>{exam.endTime && <Text type="supporting"> to <ExamTime exam={exam} end/></Text>}</> :
        <>{sessionLabel(exam.session)}<Text type="supporting" className="pending-time">Exact time pending</Text></>}
    </td>
    <td role="cell" className="remaining"><Text type="supporting" className="mobile-field" aria-hidden="true">Time left</Text>
      <Text type="label" hasTabularNumbers>{exam.date ? remaining(exam,now,today) : postponed ? 'Date TBA' : '—'}</Text>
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
    const postponed = [];
    for (const exam of exams) {
      if (!exam.date) {
        if (exam.status === 'postponed') postponed.push(exam);
        continue;
      }
      if (!byDate.has(exam.date)) byDate.set(exam.date,[]);
      byDate.get(exam.date).push(exam);
    }
    return [...postponed, ...calendarDays(exams,now).flatMap(value=>byDate.get(value) || [value])];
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
  const [exportingPdf,setExportingPdf] = useState(false);
  const [qrData,setQrData] = useState(null);
  const [posterAsset,setPosterAsset] = useState(null);
  const posterAssetRef = useRef(null);
  const now = useClock(60000);
  const showToast = useToast();
  const pageRef = useRef(null);
  const removalToasts = useRef(new Map());
  const nextFocus = useRef(null);
  const today = dateKey(now);
  const allExams = useMemo(()=>resolveExams(data,preferences),[data,preferences]);
  const exams = useMemo(()=>hidden.length ? allExams.filter(exam=>!hidden.includes(exam.id)) : allExams,[allExams,hidden]);
  const removed = hidden.length ? allExams.filter(exam=>hidden.includes(exam.id)) : [];
  const allHidden = removed.length>0 && !exams.length;
  const datedExams = allExams.filter(exam=>exam.date);
  const showYear = new Set(data.cycle.label.match(/\b20\d{2}\b/g)).size>1 ||
    datedExams[0]?.date.slice(0,4) !== datedExams.at(-1)?.date.slice(0,4);
  const universityId = data.universityId || 'ktu';
  const identity = timetableIdentity(data);
  const publication = officialDate(data);
  const verified = verifiedOn(data);
  const primarySource = primarySourceLink(data);
  const caveats = choiceCaveats(data);
  const noticeCount = activeNoticeCount(data);
  const mapped = isSlotBased(data);
  const sameSession = registered && exams.length > new Set(exams.map(exam=>exam.date+' '+(exam.startTime||exam.session))).size;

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

  useEffect(()=>()=>{posterAssetRef.current?.dispose();},[]);

  function closePoster() {
    posterAssetRef.current?.dispose();
    posterAssetRef.current = null;
    setPosterAsset(null);
  }

  async function shareOrDownload(file, url, filename) {
    if (navigator.canShare?.({files:[file]})) {
      try {
        await navigator.share({files:[file], title:identity.title});
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    triggerBlobDownload(url, filename);
  }

  async function handlePrint() {
    if (exportingPdf) return;
    const canonical = document.querySelector('link[rel="canonical"]')?.href ||
      'https://examwhen.info' + (location.pathname.endsWith('/') ? location.pathname : location.pathname + '/');
    if (typeof window.print === 'function' && !isMobileOrWebView()) {
      if (!qrData) {
        try {
          setQrData(await generateQrSvgData(canonical));
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        } catch {}
      }
      window.print();
      return;
    }
    setExportingPdf(true);
    try {
      const {exportPosterBundle} = await import('./poster-canvas.mjs');
      const model = buildPosterModel(data, exams, identity);
      const baseName = posterBaseName(`${identity.universityLabel} ${data.branch.label} ${data.cycle.label} exam timetable`);
      const asset = await exportPosterBundle(model, canonical, baseName);
      if (!isRestrictedWebView() && navigator.canShare?.({files:[asset.pdfFile]})) {
        try {
          await navigator.share({files:[asset.pdfFile], title:identity.title});
          asset.dispose();
          return;
        } catch (error) {
          if (error?.name === 'AbortError') {
            asset.dispose();
            return;
          }
        }
      }
      posterAssetRef.current?.dispose();
      posterAssetRef.current = asset;
      setPosterAsset(asset);
    } catch {
      showToast({body:'Could not generate PDF. Please try again.'});
    } finally {
      setExportingPdf(false);
    }
  }

  const shareSlot = document.getElementById('timetable-share-slot');
  return <>
    {shareSlot && createPortal(<IconButton size="lg" variant="ghost" className="timetable-share"
      label="Share timetable" tooltip="Share timetable" onClick={shareTimetable}
      icon={<Icon icon="upload" color="secondary"/>}/>,shareSlot)}
    <VStack as="main" ref={pageRef} className="page" gap={8}>
      <VStack as="section" className="screen-intro" gap={3}>
        <PickerBreadcrumbs items={timetableBreadcrumbs(data,hasBranchPicker)}/>
        <Heading level={1} className="page-title">{data.branch.name}</Heading>
        <Text color="secondary" className="intro-meta">{identity.metaLine}{archived ? ' · Archived' : ''}
          {data.institutionScope==='affiliated-colleges' ? ' · Affiliated non-autonomous colleges' : ''}</Text>
        <Collapsible defaultIsOpen={false} className="source-details" chevronPosition="end"
          trigger={<HStack gap={2} vAlign="center" className="source-details-label">
            <Text type="supporting">Details &amp; notes</Text>
            {noticeCount > 0 && <Badge variant="neutral" label={`${noticeCount} ${noticeCount===1 ? 'notice' : 'notices'}`}/>}
          </HStack>}>
          <VStack gap={2} className="source-details-panel">
            <Text type="supporting" className="publication">
              {mapped ? <><strong>Slot-based timetable</strong> · {slotBasedNotice}</> : 'Detailed timetable'}
              {publication && <> · {publication.label} <ExamDate value={publication.value} showYear/></>}
              {verified && <> · Last verified <ExamDate value={verified} showYear/></>}
            </Text>
            <SecondarySourceLinks data={data}/>
            <Text type="supporting" className="publication">
              {data.coverageNote || `Check official ${identity.universityLabel} notices and your hall ticket before reporting to the exam hall.`}
            </Text>
            {caveats.map(note=><Text key={note} type="supporting" className="publication">{note}</Text>)}
            {data.registeredPapersPath && <Text type="supporting" className="publication">
              <a href={data.registeredPapersPath+'/'}>View all hall-ticket papers</a>
            </Text>}
          </VStack>
        </Collapsible>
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
            variant="ghost" size="sm" aria-expanded={expanded} aria-controls="daily-schedule"
            icon={<svg className="gap-chevron" data-expanded={expanded} viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>}
            onClick={()=>setExpanded(value=>!value)}/>}
          <HStack gap={3} wrap="wrap" vAlign="center">
            {removed.length>0 && <Button id="restore-papers" label={allHidden ? 'Show all papers' : 'Show all'} variant="ghost" size="sm" onClick={restorePapers}/>}
            <Button className="print-button" label={exportingPdf ? 'Generating PDF…' : 'Print'} variant="secondary" size="sm"
              isLoading={exportingPdf}
              icon={<svg className="print-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6V2h8v4M4 12H2V7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v5h-2"/><rect x="4" y="9" width="8" height="5"/></svg>}
              onClick={handlePrint}/>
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
      </VStack>
      {primarySource && <HStack className="source-footer">
        <Button variant="secondary" size="sm" label={primarySource.label}
          href={primarySource.href}
          target={mapped ? undefined : '_blank'}
          rel={mapped ? undefined : 'noopener noreferrer'}
          icon={<Icon icon="externalLink"/>}/>
      </HStack>}
    </VStack>
    <PrintPoster data={data} exams={exams} identity={identity} qrData={qrData}/>
    <Dialog isOpen={Boolean(posterAsset)} onOpenChange={open => {if (!open) closePoster();}} width={420} maxHeight="90dvh" purpose="info">
      <DialogHeader title="Poster ready" subtitle="Save or share your A4 timetable" onOpenChange={open => {if (!open) closePoster();}}/>
      {posterAsset && <VStack gap={4} className="poster-dialog-body">
        <img className="poster-preview" src={posterAsset.previewUrl} alt="Exam timetable poster preview"/>
        <VStack gap={2}>
          <Button variant="primary" width="100%" label="Share / Save PDF"
            onClick={()=>shareOrDownload(posterAsset.pdfFile, posterAsset.pdfUrl, posterAsset.pdfName)}/>
          <Button variant="secondary" width="100%" label="Save Poster Image (PNG)"
            onClick={()=>shareOrDownload(posterAsset.pngFile, posterAsset.pngUrl, posterAsset.pngName)}/>
        </VStack>
      </VStack>}
    </Dialog>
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
