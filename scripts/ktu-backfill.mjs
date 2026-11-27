import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {BRANCH_IDS, parseRoute, validateTimetable} from '../timetable-data.mjs';
import evidence from './ktu-reviewed-s7.json' with {type:'json'};

const cycle = {label:'November 2026',year:2026,examTypes:['regular','supplementary']};
const cycleSlug = 'november-2026';
const archiveHash = url => createHash('sha256').update(fs.readFileSync('public'+url)).digest('hex');
if (archiveHash(evidence.archivedPdf) !== evidence.sha256) throw Error('KTU S7 archive differs from the reviewed scan');

const rows = new Map(evidence.papers.map(({code,name,slot,page})=>[code,{
  id:code,code,name,slot,date:evidence.sessions[slot],startTime:evidence.start,endTime:evidence.end,
  timezone:'Asia/Kolkata',session:'FN',sourcePages:[page],verification:'verified-against-scan',
}]));
const openElective = {
  pattern:'slot-c-open-elective',label:'Open elective · check your registered code',slot:'C',
  date:evidence.sessions.C,startTime:evidence.start,endTime:evidence.end,timezone:'Asia/Kolkata',
  session:'FN',sourcePages:evidence.openElectivePages,
};

function writeDataset(data, mode) {
  const cycleId = `${cycleSlug}-${mode}`;
  const dataset = {...data,programme:'B.Tech',programmeMode:'full-time',selectionMode:mode,
    cycle:{...cycle,id:cycleId}};
  const route = `/ktu/${data.scheme}/s${data.semester}/${data.branch.id}/${cycleId}`;
  validateTimetable(dataset,parseRoute(route,[{path:route}]));
  const target = 'public/data'+route+'.json';
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,JSON.stringify(dataset,null,2)+'\n');
}

const supplyNote = 'Select only the papers listed on your hall ticket. The published dates below apply to the listed papers.';
for (const branch of BRANCH_IDS) {
  const s3 = JSON.parse(fs.readFileSync(`public/data/ktu/2024/s3/${branch}.json`,'utf8'));
  if (!s3.cycle.examTypes.includes('supplementary') || archiveHash(s3.source.archivedPdf) !== s3.source.sha256) {
    throw Error('KTU S3 supply source is unverified for '+branch);
  }
  writeDataset({...s3,exams:[...s3.exams,...s3.choiceGroups.flatMap(group=>group.options)],choiceGroups:[],
    source:{...s3.source,documentKind:'detailed-timetable'},coverageNote:supplyNote},'supplementary');

  const {core,electives,sources} = evidence.branches[branch];
  const fixed = [rows.get(core),rows.get('MCN401')];
  const options = electives.map(code=>rows.get(code));
  if (fixed[0]?.slot!=='A' || fixed[1]?.slot!=='D' || !options.length || options.some(paper=>paper?.slot!=='B')) {
    throw Error('KTU S7 branch has an invalid reviewed paper mapping '+branch);
  }

  const slotCNote = 'Slot C open electives share the 27 November forenoon session. Confirm the registered code and college offering in the linked PDF.';
  const coverageNote = branch==='ml' ? slotCNote+' The programme-elective list includes the paper with verified AIML mapping.' : slotCNote;
  const common = {
    schemaVersion:1,university:s3.university,scheme:'2019',semester:7,branch:s3.branch,
    source:{noticeNumber:evidence.noticeNumber,documentDate:evidence.issued,publishedOn:evidence.issued,
      revisedOn:null,archivedPdf:evidence.archivedPdf,sha256:evidence.sha256,
      officialPdfStatus:'public-url-unverified',mirrorUrls:evidence.mirrors,documentKind:'detailed-timetable',
      dateEvidence:{page:1,location:'Printed date of the Controller of Examinations notification'},
      latestRevisionStatus:'no-conflict-in-16-november-calendar',
      history:[{kind:'calendar-cross-check',url:evidence.calendar,documentDate:'2026-11-16',appliesTo:'2019 Scheme S7 (R, S)',
        findings:'Theory slots A–D retain the same dates and forenoon sessions. Slot M is outside the detailed theory timetable.'}]},
    applicabilitySources:sources.map(url=>({url,purpose:'2019 Scheme S7 programme and course mapping'})),
    verification:{status:'verified-listed-papers',lastVerifiedOn:evidence.checked,
      method:'Reviewed the KTU-issued timetable in two mirrors, checked slot boundaries against the scan, and cross-checked curricula and the revised calendar.'},
    publication:{status:'approved',classification:'final'},
  };
  writeDataset({...common,exams:fixed,choiceGroups:[{
    id:'elective-b',kind:'programme-elective',label:'Programme Elective II',slot:'B',options,
  }],unresolved:[openElective],coverageNote},'regular');
  writeDataset({...common,exams:[...fixed,...options],choiceGroups:[],
    coverageNote:supplyNote+' '+coverageNote},'supplementary');
}

console.log('Backfilled eight 2019 Scheme S7 regular and supply pairs and eight 2024 Scheme S3 supply schedules.');
