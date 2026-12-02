import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {BRANCH_IDS} from '../timetable-data.mjs';
import evidence from './ktu-slot-evidence.json' with {type:'json'};

const schemeDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
const isDocument = document => /^https:\/\//.test(document?.url ?? '') &&
  /^[a-f0-9]{64}$/.test(document?.sha256 ?? '') && Number.isInteger(document?.pages) && document.pages>0;
const onPage = (page, source) => Number.isInteger(page) && page>0 && page<=source.pages;
const classes = new Set(['theory','theory-with-project','shared-theory']);
const courseCode = /^(?:[A-Z]{5}|[A-Z]{3})\d{3}$/;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timeMinutes = time => Number(time.slice(0,2))*60+Number(time.slice(3));

function normalizeSession(value) {
  const label = value?.trim().toLowerCase().replaceAll('.','');
  return ['fn','forenoon'].includes(label) ? 'FN' : ['an','afternoon'].includes(label) ? 'AN' : null;
}

const isSourcedTiming = source => isDocument(source) && onPage(source.page,source);

function resolveTiming({date,session,explicit,starts,duration,basis}) {
  if (explicit) {
    const {startTime,endTime,source} = explicit;
    if (!isSourcedTiming(source) || !clock.test(startTime) || !clock.test(endTime) ||
        timeMinutes(endTime)<=timeMinutes(startTime)) throw Error('Invalid KTU examination-specific timing');
    return {startTime,endTime,timingEvidence:{basis:'examination',source}};
  }
  if (!duration) return {};
  const friday = new Date(date).getUTCDay()===5;
  const startTime = starts[session==='AN' && friday ? 'fridayAN' : session];
  const finish = timeMinutes(startTime)+duration.durationMinutes;
  if (finish>=1440) throw Error('KTU session ends outside the examination date');
  const endTime = String(Math.floor(finish/60)).padStart(2,'0')+':'+String(finish%60).padStart(2,'0');
  return {startTime,endTime,timingEvidence:{basis}};
}

export function mappedKtuSchedules(review, archiveHash) {
  const {calendar, curricula, branches, schedules, sessionRules} = review;
  if (!isDocument(calendar) || !calendar.noticeNumber || !calendar.archivedPdf?.startsWith('/sources/ktu/') ||
      !['final','revised'].includes(calendar.classification) || calendar.reviewStatus!=='verified' ||
      ![calendar.documentDate,calendar.from,calendar.through].every(schemeDate) ||
      calendar.documentDate>calendar.from || calendar.from>calendar.through || calendar.sha256!==archiveHash) {
    throw Error('KTU slot calendar requires verified, current source evidence');
  }
  const entries = new Map();
  for (const schedule of schedules) {
    const {scheme,semester,cycle,slots,window,sessionRule} = schedule;
    if (!/^20\d{2}$/.test(scheme) || !Number.isInteger(semester) || semester<1 || semester>8 ||
        !/^[a-z]+-20\d{2}$/.test(cycle.id) || !cycle.label || !schedule.examTypes.includes('supplementary') ||
        schedule.programmeMode!=='full-time' || !Object.keys(slots).length ||
        !window?.every(schemeDate) || window.length!==2 || window[0]<calendar.from ||
        window[0]>window[1] || window[1]>calendar.through) {
      throw Error('Invalid KTU slot calendar scope');
    }
    const timingRule = sessionRule || sessionRules?.schemes?.[scheme];
    const starts = sessionRule ? sessionRule.starts : sessionRules?.starts;
    const basis = sessionRule ? 'cycle' : 'scheme';
    if (timingRule && (!isSourcedTiming(timingRule.source) || (!sessionRule && !isSourcedTiming(sessionRules.manual)) ||
        !['FN','AN','fridayAN'].every(key=>clock.test(starts?.[key])) ||
        !Number.isInteger(timingRule.durationMinutes) || timingRule.durationMinutes<=0)) {
      throw Error('KTU session timings require verified source evidence');
    }
    for (const [id,[date,session,page]] of Object.entries(slots)) {
      if (!/^[A-Z][A-Z0-9]*$/.test(id) || !schemeDate(date) || date<window[0] || date>window[1] ||
          !normalizeSession(session) || !onPage(page,calendar)) throw Error('Invalid KTU date, slot or session: '+id);
    }
    for (const [id,{curriculum,group,page,papers}] of Object.entries(schedule.branches)) {
      const doc = curricula[curriculum];
      if (!BRANCH_IDS.includes(id) || !branches[id] || !isDocument(doc) || !doc.version || doc.scheme!==scheme ||
          !doc.branches.includes(id) || !onPage(page,doc) || (scheme==='2024' && !/^[A-D]$/.test(group ?? ''))) {
        throw Error('Missing programme curriculum evidence for '+id);
      }
      const seen = new Set();
      const exams = papers.map(([slot,code,name,kind,revision])=>{
        // Some calendars explicitly put a course code on its own date instead of the assigned slot.
        const scheduledSlot = slots[code] ? code : slot;
        const session = slots[scheduledSlot];
        if (!session || !slots[slot] || !courseCode.test(code) || !name?.trim() || !classes.has(kind) || seen.has(code)) {
          throw Error('Invalid, conflicting or unverified KTU paper '+code);
        }
        let amendment;
        if (revision) {
          const source = curricula[revision[0]];
          if (!isDocument(source) || source.scheme!==scheme || !source.branches.includes(id) ||
              !onPage(revision[1],source) || !schemeDate(source.documentDate)) throw Error('Missing curriculum amendment for '+code);
          amendment = {...source,page:revision[1]};
        }
        seen.add(code);
        const [date,label,sourcePage,explicit] = session;
        const designation = normalizeSession(label);
        const timing = resolveTiming({date,session:designation,explicit:schedule.paperTimings?.[code] || explicit,
          starts,duration:timingRule,basis});
        return {id:code,code,name,slot,date,session:designation,timezone:'Asia/Kolkata',sourcePages:[sourcePage],
          ...timing,
          ...(scheduledSlot===slot ? {} : {calendarSlot:scheduledSlot}),
          curriculumEvidence:{page,courseType:kind,...(amendment && {amendment})}};
      });
      if (!exams.length) throw Error('No verified KTU papers for '+id);
      const cycleId = cycle.id+'-supplementary';
      const route = '/ktu/'+scheme+'/s'+semester+'/'+id+'/'+cycleId;
      if (entries.has(route)) throw Error('Conflicting KTU slot calendar revisions for '+route);
      entries.set(route,{
        schemaVersion:1,universityId:'ktu',university:'APJ Abdul Kalam Technological University',
        scheme,semester,branch:{id,label:id.toUpperCase(),name:branches[id]},programme:'B.Tech',programmeMode:'full-time',
        cycle:{id:cycleId,label:cycle.label,year:Number(cycle.id.slice(-4)),examTypes:schedule.examTypes},
        selectionMode:'supplementary',
        source:{url:calendar.url,archivedPdf:calendar.archivedPdf,sha256:calendar.sha256,noticeNumber:calendar.noticeNumber,
          documentDate:calendar.documentDate,revisedOn:calendar.classification==='revised' ? calendar.documentDate : null,
          documentKind:'slot-wise-calendar',mappingMethod:'official-slot-curriculum',cycle:calendar.pickerCycle,
          ...(timingRule && {sessionTiming:{basis,starts,durationMinutes:timingRule.durationMinutes,
            source:timingRule.source,...(!sessionRule && {manual:sessionRules.manual})}}),
          dateEvidence:{page:1,location:'Printed date on the Controller of Examinations notice'},
          supersedes:calendar.supersedes},
        curriculumSource:{...doc,page,...(group ? {group} : {})},
        coverageNote:schedule.coverageNote,
        verification:{status:'verified-slot-mapping',method:'Reviewed calendar cells joined to reviewed programme curriculum rows'},
        publication:{status:'approved',classification:calendar.classification},
        exams,choiceGroups:[],unresolved:[],
      });
    }
  }
  return entries;
}

let reviewed;
function reviewedMappings() {
  if (!reviewed) {
    const archive = fs.readFileSync('public'+evidence.calendar.archivedPdf);
    reviewed = mappedKtuSchedules(evidence,createHash('sha256').update(archive).digest('hex'));
  }
  return reviewed;
}

export function isVerifiedKtuSlotMapping(data, route) {
  return isDeepStrictEqual(data,reviewedMappings().get(route));
}

if (process.argv[1] && path.resolve(process.argv[1])===path.resolve('scripts/ktu-slot-mapping.mjs') && process.argv.includes('--write')) {
  for (const [route,data] of reviewedMappings()) {
    const file = 'public/data'+route+'.json';
    // A detailed replacement owns the same route once approved.
    if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file,'utf8')).source?.documentKind!=='slot-wise-calendar') continue;
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
  }
}
