import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {approvedKtuEntries} from './scripts/ktu-index.mjs';
import {parseRoute, resolveExams, selectedSupplyExams, nextExam, calendarDays} from './timetable-data.mjs';
import {timetableScope} from './selection.mjs';
import s7Evidence from './scripts/ktu-reviewed-s7.json' with {type:'json'};
const entries=approvedKtuEntries();
assert.equal(entries.length,24);
assert.equal(parseRoute('/ktu/2024/s1/it',entries).kind,'unavailable');
for(const item of entries) {
  const data=JSON.parse(fs.readFileSync('public/data'+item.path+'.json'));
  assert.equal(data.source.publishedOn,'2026-11-07');
  assert.equal(data.source.officialPdfStatus,'public-url-unverified');
  assert.equal(createHash('sha256').update(fs.readFileSync('public'+data.source.archivedPdf)).digest('hex'),data.source.sha256);
}
const s7Entries=approvedKtuEntries('public/data/ktu/2019','2019');
assert.equal(s7Entries.length,16);
const load = route => JSON.parse(fs.readFileSync('public/data'+route+'.json'));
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
  assert.equal(regular.source.sha256,supply.source.sha256);
}
const testSupply = resolveExams(load('/ktu/2019/s7/it/november-2026-supplementary'));
assert.equal(nextExam(selectedSupplyExams(testSupply,[]),Date.parse('2026-11-22')),undefined);
const picked = selectedSupplyExams(testSupply,['ITT413','MCN401','NOT-A-COURSE']);
assert.equal(nextExam(picked,Date.parse('2026-11-22')).code,'ITT413');
assert.equal(calendarDays(picked,'2026-11-25').at(-1),'2026-12-02');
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
