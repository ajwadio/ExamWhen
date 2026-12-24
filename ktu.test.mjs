import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {approvedKtuEntries} from './scripts/ktu-index.mjs';
import {mappedKtuSchedules, isVerifiedKtuSlotMapping} from './scripts/ktu-slot-mapping.mjs';
import {parseRoute, resolveExams, usesRegisteredPapers, nextExam, calendarDays, examStart, examEnd, examDaysAway, allTimetableRows, scheduleCompletion} from './timetable-data.mjs';
import {timetableScope} from './selection.mjs';
import s7Evidence from './scripts/ktu-reviewed-s7.json' with {type:'json'};
import slotEvidence from './scripts/ktu-slot-evidence.json' with {type:'json'};
const entries=approvedKtuEntries();
assert.equal(entries.length,56);
assert.equal(parseRoute('/ktu/2024/s1/it',entries).kind,'unavailable');
for(const item of entries.filter(entry=>[3,5].includes(entry.semester))) {
  const data=JSON.parse(fs.readFileSync('public/data'+item.path+'.json'));
  assert.equal(data.source.publishedOn,'2026-11-07');
  assert.equal(data.source.officialPdfStatus,'public-url-unverified');
  assert.equal(createHash('sha256').update(fs.readFileSync('public'+data.source.archivedPdf)).digest('hex'),data.source.sha256);
}
const s7Entries=approvedKtuEntries('public/data/ktu/2019','2019');
assert.equal(s7Entries.length,64);
const load = route => JSON.parse(fs.readFileSync('public/data'+route+'.json'));
const hash = createHash('sha256').update(fs.readFileSync('public'+slotEvidence.calendar.archivedPdf)).digest('hex');
const reviewed = mappedKtuSchedules(slotEvidence,hash);
assert.equal(reviewed.size,56);
let slotMappedCount = 0;
for (const [route,data] of reviewed) {
  const actual = load(route);
  // Detailed replacements (2024 S1 Supply, 2019 S6 Supply) own their routes once approved.
  if (actual.source.documentKind!=='slot-wise-calendar') continue;
  slotMappedCount++;
  assert.deepEqual(actual,data);
  assert.equal(timetableScope(actual).mode,'supplementary');
  assert.equal(timetableScope(actual).cycle,'november-2026');
  assert.equal(actual.source.sha256,hash);
  assert.ok(actual.exams.every(paper=>paper.timingEvidence.basis==='scheme' &&
    examEnd(paper)-examStart(paper)===(actual.scheme==='2024' ? 150 : 180)*60000 &&
    paper.curriculumEvidence.page===actual.curriculumSource.page));
}
assert.equal(slotMappedCount,40);
const s1Reg = load('/ktu/2024/s1/cse/december-2026-regular');
assert.equal(timetableScope(s1Reg).mode,'regular');
assert.equal(timetableScope(s1Reg).cycle,'november-2026');
assert.equal(s1Reg.source.documentKind,'detailed-timetable');
assert.equal(s1Reg.source.noticeNumber,'KTU/EX-II#1/957/2026');
assert.equal(s1Reg.source.archivedPdf,'/sources/ktu/2024-s1-december-2026.pdf');
assert.equal(s1Reg.source.noticeUrl,'/sources/ktu/2024-s1-slot-a-postponement-2026-12-12.pdf');
assert.equal(createHash('sha256').update(fs.readFileSync('public'+s1Reg.source.archivedPdf)).digest('hex'),s1Reg.source.sha256);
assert.equal(s1Reg.unresolved[0].status,'postponed');
assert.equal(s1Reg.unresolved[0].originalDate,'2026-12-14');
assert.equal(s1Reg.unresolved[0].originalStartTime,'09:30');
assert.equal(s1Reg.unresolved[0].originalEndTime,'12:00');
assert.equal(s1Reg.unresolved[0].noticeUrl,'/sources/ktu/2024-s1-slot-a-postponement-2026-12-12.pdf');
assert.equal(scheduleCompletion(allTimetableRows(s1Reg),Date.parse('2027-01-10T00:00:00Z')).completed,false);
assert.equal(nextExam(resolveExams(s1Reg),Date.parse('2026-12-24T12:00:00+05:30')).date,'2026-12-29');
const s1 = load('/ktu/2024/s1/ce/december-2026-supplementary');
assert.deepEqual(s1.cycle.examTypes,['regular','supplementary']);
assert.equal(s1.source.documentKind,'detailed-timetable');
assert.equal(s1.source.archivedPdf,'/sources/ktu/2024-s1-december-2026.pdf');
assert.equal(s1.unresolved[0].status,'postponed');
assert.deepEqual(s1.choiceGroups[0].options.map(paper=>paper.code),['GZPHT121','GCCYT122']);
const s6 = load('/ktu/2019/s6/it/december-2026-supplementary');
assert.equal(s6.source.documentKind,'detailed-timetable');
assert.equal(s6.source.archivedPdf,'/sources/ktu/2019-s6-december-2026-supply.pdf');
assert.equal(createHash('sha256').update(fs.readFileSync('public'+s6.source.archivedPdf)).digest('hex'),s6.source.sha256);
assert.equal(s6.exams.find(paper=>paper.code==='ITT308').date,'2026-12-30');
assert.equal(s6.choiceGroups[0].options.length,5);
const s1_2019 = load('/ktu/2019/s1/cse/december-2026-supplementary');
const s2_2019 = load('/ktu/2019/s2/cse/december-2026-supplementary');
assert.equal(s1_2019.source.archivedPdf,'/sources/ktu/2019-s1-s2-december-2026-supply.pdf');
assert.equal(createHash('sha256').update(fs.readFileSync('public'+s1_2019.source.archivedPdf)).digest('hex'),s1_2019.source.sha256);
assert.equal(s1_2019.exams.find(paper=>paper.code==='HUN101').endTime,'11:30');
assert.equal(s2_2019.exams.find(paper=>paper.code==='EST102').date,'2027-01-16');
const s2 = load('/ktu/2024/s2/it/january-2027-supplementary');
assert.equal(s2.curriculumSource.group,'A');
assert.equal(s2.exams.find(paper=>paper.code==='PCITT205').date,'2027-01-19');
assert.equal(load('/ktu/2024/s2/eee/january-2027-supplementary').exams.find(paper=>paper.slot==='C').code,'GBEST213');
const s4 = load('/ktu/2024/s4/it/january-2027-supplementary');
assert.equal(s4.exams.find(paper=>paper.code==='PCITT402').date,'2027-01-08');
assert.ok(s4.exams.every(paper=>paper.slot!=='E' && paper.slot!=='F'));
const special = load('/ktu/2019/s4/cse/february-2027-supplementary').exams.find(paper=>paper.code==='CST206');
assert.equal(special.calendarSlot,'CST206');
assert.equal(special.date,'2027-02-15');
assert.equal(special.session,'AN');
const paper = resolveExams(s2).find(item=>item.code==='GAMAT201');
assert.equal(paper.startTime,'09:30');
assert.equal(paper.endTime,'12:00');
assert.equal(examStart(paper),Date.parse('2027-01-07T04:00:00Z'));
assert.equal(nextExam([paper],Date.parse('2027-01-07T11:59:59+05:30')).code,paper.code);
assert.equal(nextExam([paper],Date.parse('2027-01-07T12:00:00+05:30')),undefined);
assert.equal(examDaysAway(paper,Date.parse('2027-01-06T09:00+05:30')),1);
assert.deepEqual(calendarDays([paper],Date.parse('2027-01-06')),['2027-01-06','2027-01-07']);
assert.deepEqual([special.startTime,special.endTime],['13:30','16:30']);
const friday2019 = load('/ktu/2019/s6/it/december-2026-supplementary').exams[0];
assert.deepEqual([friday2019.startTime,friday2019.endTime],['14:00','17:00']);

const sessionFixture = structuredClone(slotEvidence);
const january = sessionFixture.schedules.find(item=>item.scheme==='2024' && item.semester===2);
const timingPDF = sessionFixture.sessionRules.schemes['2024'].source;
january.slots.A[1] = 'F.N.';
january.slots.B[1] = 'Afternoon';
january.slots.C = ['2027-01-08','A.N.',january.slots.C[2]];
january.slots.D[3] = {startTime:'10:15',endTime:'12:45',source:timingPDF};
const specimen = mappedKtuSchedules(sessionFixture,hash).get('/ktu/2024/s2/it/january-2027-supplementary');
assert.deepEqual(specimen.exams.slice(0,5).map(e=>[e.startTime,e.endTime]),
  [['09:30','12:00'],['13:30','16:00'],['13:30','16:00'],['14:00','16:30'],['10:15','12:45']]);
assert.equal(specimen.exams[4].timingEvidence.basis,'examination');
january.sessionRule = {starts:{FN:'10:00',AN:'13:30',fridayAN:'14:00'},durationMinutes:150,source:timingPDF};
const cycleOverride = mappedKtuSchedules(sessionFixture,hash).get('/ktu/2024/s2/it/january-2027-supplementary');
assert.equal(cycleOverride.exams[0].startTime,'10:00');
assert.equal(cycleOverride.exams[0].timingEvidence.basis,'cycle');
assert.equal(cycleOverride.exams[4].startTime,'10:15');
delete january.sessionRule;
delete sessionFixture.sessionRules.schemes['2024'];
assert.equal(examStart(mappedKtuSchedules(sessionFixture,hash).get('/ktu/2024/s2/it/january-2027-supplementary').exams[0]),null);
const s2Route = '/ktu/2024/s2/it/january-2027-supplementary';
assert.equal(isVerifiedKtuSlotMapping({...s2,publication:{status:'requires-review',classification:'revised'}},s2Route),false);
assert.equal(isVerifiedKtuSlotMapping({...s2,exams:[{...s2.exams[0],startTime:'09:31'},...s2.exams.slice(1)]},s2Route),false);
assert.equal(isVerifiedKtuSlotMapping(s2,'/ktu/2019/s2/it/january-2027-supplementary'),false);
assert.throws(()=>mappedKtuSchedules(slotEvidence,'0'.repeat(64)),/source evidence/);
for (const [alter,reason] of [
  [record=>{record.calendar.classification='draft';}, /source evidence/],
  [record=>{record.calendar.reviewStatus='superseded';}, /source evidence/],
  [record=>{record.schedules[0].slots.A[0]='2026-12-32';}, /Invalid KTU date/],
  [record=>{record.schedules[0].slots.A[0]='2026-11-29';}, /Invalid KTU date/],
  [record=>{delete record.schedules[0].slots.B;}, /unverified KTU paper/],
  [record=>{record.schedules[0].slots.A[2]=0;}, /Invalid KTU date/],
  [record=>{record.schedules[0].branches.it.page=0;}, /curriculum evidence/],
  [record=>{record.schedules[0].branches.it.papers[0][3]='lab';}, /unverified KTU paper/],
  [record=>{record.schedules.push(record.schedules[0]);}, /Conflicting/],
]) {
  const fixture = structuredClone(slotEvidence);
  alter(fixture);
  assert.throws(()=>mappedKtuSchedules(fixture,hash),reason);
}
for (const [branch, evidence] of Object.entries(s7Evidence.branches)) {
  const base = `/ktu/2019/s7/${branch}/november-2026-`;
  const regular = load(base+'regular');
  const supply = load(base+'supplementary');
  assert.deepEqual(regular.exams.map(paper=>paper.code),[evidence.core,'MCN401']);
  assert.deepEqual(resolveExams(regular).map(paper=>paper.date),['2026-11-23','2026-11-25','2026-11-27','2026-12-02']);
  assert.ok(resolveExams(regular).every(paper=>paper.startTime==='09:30' && paper.endTime==='12:30'));
  assert.deepEqual(supply.exams.map(paper=>paper.code),[evidence.core,'MCN401',...evidence.electives]);
  assert.equal(timetableScope(regular).mode,'regular');
  assert.equal(timetableScope(supply).mode,'supplementary');
  assert.equal(usesRegisteredPapers(regular),false);
  assert.equal(usesRegisteredPapers(supply),true);
  assert.equal(regular.source.sha256,supply.source.sha256);
}
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'examwhen-ktu-'));
try {
  const approved=JSON.parse(fs.readFileSync('public/data/ktu/2024/s3/it.json'));
  approved.semester=1;
  fs.mkdirSync(fixture+'/s1');
  const file=fixture+'/s1/it.json';
  fs.writeFileSync(file,JSON.stringify({...approved,publication:{status:'approved',classification:'draft'}}));
  assert.equal(approvedKtuEntries(fixture).length,0);
  fs.writeFileSync(file,JSON.stringify(approved));
  assert.equal(parseRoute('/ktu/2024/s1/it',approvedKtuEntries(fixture)).kind,'timetable');
  assert.equal(parseRoute('/ktu/2024/s1/ece',approvedKtuEntries(fixture)).kind,'unavailable');
  fs.writeFileSync(file,JSON.stringify({...approved,scheme:'2019'}));
  const otherScheme=approvedKtuEntries(fixture,'2019');
  assert.equal(parseRoute('/ktu/2019/s1/it',otherScheme).kind,'timetable');
  assert.equal(parseRoute('/ktu/2024/s1/it',otherScheme).kind,'unavailable');
  fs.writeFileSync(file,JSON.stringify({...approved,programmeMode:'part-time'}));
  assert.equal(approvedKtuEntries(fixture).length,0);
  fs.writeFileSync(file,JSON.stringify({...approved,source:{...approved.source,documentKind:'registration'}}));
  assert.equal(approvedKtuEntries(fixture).length,0);
} finally {
  fs.rmSync(fixture,{recursive:true});
}
console.log('Verified KTU sources, S1 availability, 2019 S7 mapping, distinct supply routes and personal countdowns.');
