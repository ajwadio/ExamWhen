import {UNIVERSITIES,timetableScope} from './selection.mjs';

export const BRANCH_IDS = ['cse','ece','me','ce','eee','ml','ad','it'];
export function parseRoute(path, ktuEntries=[]) {
  if (path === '/' || path === '/index.html') return {kind:'landing'};
  const anna=path.match(/^\/anna-university\/affiliated\/r(\d{4})\/s([1-8])\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
  if (anna) return {kind:'timetable', university:'anna-university', institutionScope:'affiliated-colleges',
    scheme:anna[1],semester:Number(anna[2]),branch:anna[3],cycle:anna[4]};
  if(path.startsWith('/anna-university/')) return {kind:'unavailable',university:'anna-university'};
  const vtu = path.match(/^\/vtu\/(\d{4})\/s([1-8])\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
  if (vtu) return {kind:'timetable', university:'vtu', scheme:vtu[1], semester:Number(vtu[2]), branch:vtu[3], cycle:vtu[4]};
  if (path.startsWith('/vtu/')) return {kind:'unavailable', university:'vtu'};
  const match = path.match(/^\/ktu\/(20\d\d)\/s([1-8])\/([a-z]+)(?:\/([a-z0-9-]+))?\/?$/);
  if (!match || !BRANCH_IDS.includes(match[3])) return {kind:'invalid'};
  return {kind:ktuEntries.some(entry=>entry.path===path.replace(/\/$/,''))?'timetable':'unavailable',
    university:'ktu',scheme:match[1],semester:Number(match[2]),branch:match[3],...(match[4] && {cycle:match[4]})};
}
export function resolveExams(data, preferences={}) {
  const unresolved = (data.unresolved || []).filter(row=>(row.date && row.startTime) || row.status==='postponed');
  const rows=[...data.exams, ...unresolved.map(row=>({...row, id:row.pattern, name:row.label, isUnresolved:true}))];
  for (const group of data.choiceGroups) {
    const option=group.options.find(o=>o.code===preferences[group.id]);
    if (option) rows.push({...option,choiceGroup:group.id});
    else {
      const sameSession=group.options.every(o=>['date','session','startTime','endTime'].every(k=>o[k]===group.options[0][k]));
      if(sameSession) rows.push({...group.options[0],id:group.id,code:null,name:group.label,choiceGroup:group.id,needsChoice:true});
      // Different sessions stay unresolved until a student selects a paper.
    }
  }
  const sortKey = row => row.date ? `${row.date}T${row.startTime||'00:00'}` : '9999-99-99T00:00';
  return rows.sort((a,b)=>sortKey(a).localeCompare(sortKey(b))||a.id.localeCompare(b.id));
}
export const examDateTime = (date, time) => time ? `${date}T${time}:00+05:30` : date;
export const examStart=e=>e.startTime?Date.parse(examDateTime(e.date,e.startTime)):null;
export const examEnd=e=>e.endTime?Date.parse(examDateTime(e.date,e.endTime)):null;
const istDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
export function dateKey(now) {
  const parts=istDate.formatToParts(now);
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
export function calendarDays(exams,now) {
  const dates = [...new Set(exams.filter(exam=>exam.date).map(exam=>exam.date))];
  if (!dates.length) return [];
  const today = dateKey(now);
  const upcoming = nextExam(exams,now);
  if (!upcoming) return dates;
  const first = Math.max(Date.parse(today),Date.parse(upcoming.date)-3*86400000);
  const future = [];
  for (let day=first; day<=Date.parse(dates.at(-1)); day+=86400000) {
    future.push(new Date(day).toISOString().slice(0,10));
  }
  const history = dates.filter(date=>Date.parse(date)<first);
  return [...history,...future];
}
export function officialDate(data) {
  return data.source.revisedOn?{label:'Revised',value:data.source.revisedOn}:data.source.publishedOn?{label:'Published',value:data.source.publishedOn}:data.source.documentDate?{label:'Dated',value:data.source.documentDate}:null;
}
export function verifiedOn(data) {
  const {lastVerifiedOn,lastVerifiedAt} = data.verification || {};
  const value = lastVerifiedOn || lastVerifiedAt;
  return value && Number.isFinite(Date.parse(value)) ? dateKey(Date.parse(value)) : null;
}

export function timetableIdentity(data) {
  const {university,mode} = timetableScope(data);
  const label = UNIVERSITIES.find(item=>item.id===university).label;
  const kind = {supplementary:'Supplementary',arrear:'Backlog','registered-papers':'Registered Papers'}[mode];
  const modeLabel = {regular:'Regular',supplementary:'Supplementary',arrear:'Backlogs','registered-papers':'Registered Papers'}[mode];
  const type = kind ? kind+' Exam Timetable' : 'Exam Timetable';
  const scheme = data.curriculumLabel ? data.curriculumLabel+' '+data.scheme : data.scheme+' Scheme';
  const term = data.cycle.label;
  const headingContext = label+' S'+data.semester+' '+type;
  return {
    heading:data.branch.name+' · '+headingContext,headingContext,universityLabel:label,
    metaLine:[label,'S'+data.semester,scheme,modeLabel,term].filter(Boolean).join(' · '),
    title:label+' S'+data.semester+' '+data.branch.label+' '+type+' · '+term+' · '+scheme+' | ExamWhen?',
    context:[data.programme || (university==='vtu' ? 'B.E. / B.Tech' : 'B.Tech'),scheme,
      kind ? kind+' Exams' : mode==='regular' ? 'Regular Exams' : null,term].filter(Boolean).join(' · '),
    description:`${label} Semester ${data.semester} ${data.branch.name} ${kind ? kind.toLowerCase()+' ' : ''}exam dates and IST sessions for ${term}, ${scheme}. `+
      (isSlotBased(data) ? 'Mapped from the university calendar and curriculum.' : 'Includes paper codes and the official timetable source.'),
  };
}
export const isSlotBased = data => data.source.documentKind==='slot-wise-calendar';
export const slotBasedNotice = 'Subject dates mapped from KTU’s examination calendar and curriculum. Detailed timetable pending.';
export function choiceCaveats(data) {
  const note = (data.coverageNote || '').toLowerCase();
  const out = [];
  for (const group of data.choiceGroups || []) {
    if (group.kind === 'open-elective') continue;
    const slot = group.options?.[0]?.slot;
    if (group.kind === 'programme-elective') {
      if (note.includes('elective')) continue;
      out.push(`Choose your registered ${group.label}.`);
    } else {
      if (slot && note.includes('slot '+slot.toLowerCase())) continue;
      out.push(`Your college assigns the ${slot ? 'Slot '+slot+' ' : ''}common paper (${group.label}).`);
    }
  }
  return [...new Set(out)];
}
export const activeNoticeCount = data =>
  ((data.unresolved || []).filter(row=>row.status==='postponed').length ||
    (data.source.history || []).filter(item=>['postponement','revision','reschedule'].includes(item.kind)).length) +
  (data.additionalNotices || []).length +
  choiceCaveats(data).length;

export function usesRegisteredPapers(data) {
  return ['registered-papers','supplementary','arrear'].includes(timetableScope(data).mode);
}
export function validateTimetable(data,route) {
  if(data.schemaVersion!==1||data.scheme!==(route.scheme||'2024')||data.semester!==route.semester||data.branch.id!==route.branch||(route.cycle&&(data.cycle.id!==route.cycle||(data.universityId||'ktu')!==route.university))||(route.institutionScope&&data.institutionScope!==route.institutionScope)) throw Error('Timetable identity does not match this address.');
  if(!Array.isArray(data.exams)||!Array.isArray(data.choiceGroups)) throw Error('Timetable data is incomplete.');
  const ids=new Set();
  for(const e of [...data.exams,...data.choiceGroups.flatMap(g=>g.options)]) {
    if(ids.has(e.code)||!e.code||!e.name||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!e.sourcePages?.length) throw Error('Timetable contains an invalid or duplicate paper.');
    ids.add(e.code);
    if(e.startTime&&(!Number.isFinite(examStart(e))||examEnd(e)<=examStart(e))) throw Error('Timetable has an invalid examination session.');
  }
  return data;
}

export function nextExam(exams, now) {
  const today=dateKey(now);
  return exams.find(exam=>exam.date && (exam.endTime ? now<examEnd(exam) : exam.date>=today));
}
const completedDate = new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const formatExamDate = value => completedDate.format(Date.parse(value+'T00:00:00Z'));
export const allTimetableRows = data => [
  ...data.exams,
  ...data.choiceGroups.flatMap(group=>group.options),
  ...(data.unresolved || []).filter(row=>row.date || row.status==='postponed'),
];
export function scheduleCompletion(rows, now = Date.now()) {
  if (!rows.length) return {completed:false,lastDate:null};
  const today=dateKey(now);
  const dates=rows.filter(row=>row.date).map(row=>row.date).sort();
  const lastDate=dates.at(-1) || null;
  return {completed:rows.every(row=>row.status!=='postponed' && row.date && (row.endTime ? now>=examEnd(row) : row.date<today)),lastDate};
}
export function examDaysAway(exam, now) {
  return Math.max(0,(Date.parse(exam.date+'T00:00:00Z')-Date.parse(dateKey(now)+'T00:00:00Z'))/86400000);
}
