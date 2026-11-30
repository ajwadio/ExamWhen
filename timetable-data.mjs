import {timetableScope} from './selection.mjs';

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
  const unresolved = (data.unresolved || []).filter(row=>row.date && row.startTime);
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
  return rows.sort((a,b)=>`${a.date}T${a.startTime||'00:00'}`.localeCompare(`${b.date}T${b.startTime||'00:00'}`)||a.id.localeCompare(b.id));
}
export const examDateTime = (date, time) => time ? `${date}T${time}:00+05:30` : date;
export const examStart=e=>e.startTime?Date.parse(examDateTime(e.date,e.startTime)):null;
export const examEnd=e=>e.endTime?Date.parse(examDateTime(e.date,e.endTime)):null;
const istDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
export function dateKey(now) {
  const parts=istDate.formatToParts(now);
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
export function calendarDays(exams,today) {
  if (!exams.length) return [];
  const first=exams[0].date<today?exams[0].date:today,last=exams.at(-1).date;
  const rows=[];
  for(let t=Date.parse(first+'T00:00:00Z');t<=Date.parse(last+'T00:00:00Z');t+=86400000) rows.push(new Date(t).toISOString().slice(0,10));
  return rows;
}
export function officialDate(data) {
  return data.source.revisedOn?{label:'Revised',value:data.source.revisedOn}:data.source.publishedOn?{label:'Published',value:data.source.publishedOn}:data.source.documentDate?{label:'Dated',value:data.source.documentDate}:null;
}
export function timetableCoverageNote(data) {
  if (data.selectionMode === 'registered-papers') {
    return 'Remove any papers that aren’t on your hall ticket. The official timetable may include regular, arrear and elective papers.';
  }
  return usesRegisteredPapers(data) ? 'Keep only the backlog papers listed on your hall ticket.' : data.coverageNote;
}

export function ktuSupply(data) {
  return (data.universityId || 'ktu') === 'ktu' && timetableScope(data).mode === 'supplementary';
}

export function selectedSupplyExams(exams, codes) {
  return Array.isArray(codes) ? exams.filter(exam => codes.includes(exam.code)) : [];
}

export function usesRegisteredPapers(data) {
  return data.selectionMode === 'registered-papers' || (data.universityId === 'vtu' && timetableScope(data).mode === 'arrear');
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
  return exams.find(exam=>exam.endTime ? now<examEnd(exam) : exam.date>=today);
}
export function examDaysAway(exam, now) {
  return Math.max(0,(Date.parse(exam.date+'T00:00:00Z')-Date.parse(dateKey(now)+'T00:00:00Z'))/86400000);
}
