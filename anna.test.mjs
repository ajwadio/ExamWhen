import assert from 'node:assert/strict';
import fs from 'node:fs';
import {nextExam,examDaysAway,parseRoute,validateTimetable,officialDate,resolveExams} from './timetable-data.mjs';
const entries=JSON.parse(fs.readFileSync('public/data/anna-university/index.json'));
const read=entry=>JSON.parse(fs.readFileSync('public/data'+entry.path+'.json'));
assert.equal(new Set(entries.map(item=>item.path)).size,entries.length);
const regular=entries.filter(item=>item.mode==='regular');
assert.equal(regular.length,32);
assert.deepEqual([...new Set(regular.map(item=>item.semester))],[1,3,5,7]);
assert.ok(regular.every(item=>item.regulation===(item.semester<=3?'2025':'2021')));
for(const entry of entries) {
  const route=parseRoute(entry.path);
  const data=validateTimetable(read(entry),route);
  assert.equal(route.institutionScope,'affiliated-colleges');
  assert.equal(data.source.cycle,'nov-dec-2026');
  assert.equal(data.publication.status,'approved');
  assert.equal(new URL(data.source.url).hostname,'aucoe.annauniv.edu');
  assert.equal(data.selectionMode,entry.mode);
  assert.ok(data.exams.every(exam=>exam.sourcePages[0]>0&&exam.evidence.sha256.length===64));
  if(entry.mode==='regular') assert.ok(data.exams.every(exam=>exam.curriculumEvidence?.page>0));
  if(entry.mode==='regular'&&entry.semester===7) {
    assert.match(data.coverageNote,/internship/);
    assert.deepEqual(data.choiceGroups.map(group=>group.label),['Open Elective II','Open Elective III','Open Elective IV']);
    const registered = new Map(read({path:data.registeredPapersPath}).exams.map(paper=>[paper.code,paper]));
    for (const group of data.choiceGroups) {
      assert.equal(group.kind,'open-elective');
      assert.ok(group.options.length>0);
      for (const {curriculumEvidence,...paper} of group.options) {
        assert.equal(curriculumEvidence.url,data.curriculumSource);
        assert.ok(curriculumEvidence.page>0);
        assert.deepEqual(paper,registered.get(paper.code));
      }
    }
  }
}
const r2021 = read(regular.find(item=>item.branch==='cse'&&item.semester===5));
assert.deepEqual(r2021.exams.map(row=>row.code),['CB3491','CS3591','CS3501','CS3551']);
assert.ok(r2021.registeredPapersPath.endsWith('-registered-papers'));
assert.deepEqual(r2021.choiceGroups,[]);
const itS7=read(regular.find(item=>item.branch==='it'&&item.semester===7));
const itElective=resolveExams(itS7).find(paper=>paper.choiceGroup==='open-elective-iii');
assert.equal(itElective.date,'2026-11-30');
assert.equal(itElective.session,'FN');
assert.equal(itElective.needsChoice,true);
const civilS7=read(regular.find(item=>item.branch==='civil'&&item.semester===7));
const civilElective=civilS7.choiceGroups[0];
assert.ok(!resolveExams(civilS7).some(paper=>paper.choiceGroup===civilElective.id));
for (const option of civilElective.options) {
  const chosen=resolveExams(civilS7,{[civilElective.id]:option.code}).find(paper=>paper.choiceGroup===civilElective.id);
  assert.equal(chosen.date,option.date);
  assert.equal(chosen.session,option.session);
}
const cse=read(entries.find(item=>item.branch==='cse'&&item.regulation==='2025'&&item.semester===1&&item.mode==='regular'));
assert.equal(cse.branch.programmeCode,'104');
assert.deepEqual(officialDate(cse),{label:'Revised',value:'2026-10-27'});
assert.deepEqual(cse.exams.find(row=>row.code==='PH25C01').date,'2026-12-22');
assert.deepEqual(cse.exams.find(row=>row.code==='CS25C01').startTime,'14:00');
const agriculture=read(entries.find(item=>item.programmeCode==='108'&&item.regulation==='2017'&&item.semester===3));
const addition=agriculture.exams.find(item=>item.code==='MF8491');
assert.equal(addition.date,'2026-12-07');
assert.equal(addition.session,'FN');
assert.equal(addition.startTime,null);
assert.equal(addition.evidence.url,agriculture.source.history[0].url);
assert.equal(examDaysAway(addition,Date.parse('2026-12-05T18:40:00Z')),1);
assert.equal(nextExam([addition],Date.parse('2026-12-07T18:40:00Z')),undefined);
assert.equal(parseRoute('/anna-university/departments/r2025/s1/cse/nov-dec-2026-regular').kind,'unavailable');
console.log('Verified',entries.length,'Anna routes, official provenance, real sampled papers and an FN-only addition.');
