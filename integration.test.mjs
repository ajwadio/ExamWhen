import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseRoute,validateTimetable,resolveExams,calendarDays,dateKey,examStart,officialDate,BRANCH_IDS} from './timetable-data.mjs';
const ktuEntries=JSON.parse(fs.readFileSync('public/data/ktu/index.json'));
let papers=0;
for(const sem of [3,5])for(const branch of BRANCH_IDS){
 const route=parseRoute(`/ktu/2024/s${sem}/${branch}`,ktuEntries);
 const d=JSON.parse(fs.readFileSync(`public/data/ktu/2024/s${sem}/${branch}.json`));
 validateTimetable(d,route);
 assert.equal(d.source.dateEvidence.page,1);assert.equal(d.source.dateExtraction.includes('not PDF'),true);
 assert.deepEqual(officialDate(d),{label:'Published',value:'2026-11-07'});
 assert.notEqual(d.source.publishedOn,d.verification.updatedAt);
 assert.equal(d.exams.length,sem===3?5:4);
 const noPreference=resolveExams(d,{});assert.equal(noPreference.filter(e=>e.needsChoice).length,1);
 const invalid=resolveExams(d,{'elective-e':'PEITT999','common-g':'UNRELATED'});assert.deepEqual(noPreference,invalid);
 for(const g of d.choiceGroups)for(const option of g.options){
  const selected=resolveExams(d,{[g.id]:option.code});assert.ok(selected.some(e=>e.code===option.code));assert.ok(!selected.some(e=>e.needsChoice));
  assert.ok(selected.every((e,i)=>!i||examStart(selected[i-1])<=examStart(e)));
  assert.ok(selected.every(e=>e.timezone==='Asia/Kolkata'));
  assert.ok(selected.every((e,i)=>!i||Date.parse(`${selected[i-1].date}T${selected[i-1].endTime}:00+05:30`)<=examStart(e)),'Selected exams must not overlap');
  papers++;
 }
 if(sem===5)assert.equal(d.exams[1].startTime,'14:00');
 if(sem===3)assert.deepEqual(d.choiceGroups[0].options.map(e=>e.code),['UCHUT346','UCHUT347']);
}
assert.equal(parseRoute('/ktu/2024/s1/cse').kind,'unavailable');
for(const p of ['/ktu/2024/s3/wrong','/ktu/invalid/s5/it','/anything'])assert.equal(parseRoute(p).kind,'invalid');
assert.equal(parseRoute('/ktu/2019/s5/it',ktuEntries).kind,'unavailable');
assert.equal(parseRoute('/ktu/2024/s5/it/',ktuEntries).kind,'timetable');
assert.equal(parseRoute('/').kind,'landing');
assert.equal(fs.existsSync('public/data/ktu/2024/s1'),false);
assert.equal(dateKey(Date.parse('2026-11-23T20:00:00Z')),'2026-11-24');
const x=[{date:'2026-11-30'},{date:'2026-12-01'},{date:'2026-12-04'},{date:'2026-12-04'}];
assert.deepEqual(calendarDays(x,'2026-11-30'),['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04']);
assert.deepEqual(calendarDays([],'2026-11-30'),[]);
const fake={...JSON.parse(fs.readFileSync('public/data/ktu/2024/s5/it.json'))};
assert.throws(()=>validateTimetable(fake,{semester:3,branch:'it'}));
fake.source.revisedOn='2026-11-15';assert.deepEqual(officialDate(fake),{label:'Revised',value:'2026-11-15'});
const diff={exams:[],choiceGroups:[{id:'e',label:'Elective',options:[{id:'a',code:'a',date:'2026-12-01',startTime:'13:30'},{id:'b',code:'b',date:'2026-12-03',startTime:'13:30'}]}]};
assert.equal(resolveExams(diff,{}).length,0);assert.equal(resolveExams(diff,{e:'b'})[0].date,'2026-12-03');
assert.deepEqual(resolveExams({choiceGroups:[],exams:[{id:'later',date:'2026-12-03',startTime:null},{id:'earlier',date:'2026-12-01',startTime:'13:30'}]}).map(e=>e.id),['earlier','later']);
console.log(`Passed 16 datasets and ${papers} choice mappings; routing, metadata, timezone, gaps and preference isolation.`);
