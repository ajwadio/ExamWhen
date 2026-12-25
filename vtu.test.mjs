import fs from 'node:fs';
import assert from 'node:assert/strict';
import {applicableSchedules} from './selection.mjs';
import {parseRoute, resolveExams, usesRegisteredPapers, validateTimetable} from './timetable-data.mjs';
import {isPublishedVtu, vtuPickerContext} from './vtu-picker.mjs';
import cycleSettings from './public/data/vtu/cycles.json' with {type:'json'};
const entries = JSON.parse(fs.readFileSync('public/data/vtu/index.json'));
const s7Entries = entries.filter(entry=>entry.semester===7);
const wave1Entries = entries.filter(entry=>[3,4,5,6].includes(entry.semester));
const wave2Entries = entries.filter(entry=>[1,2].includes(entry.semester));
assert.equal(s7Entries.length,8);
assert.equal(wave1Entries.length,32);
assert.equal(wave2Entries.length,24);
assert.equal(entries.length,64);
for (const entry of s7Entries) {
  const data = JSON.parse(fs.readFileSync('public/data'+entry.path+'.json'));
  validateTimetable(data,parseRoute(entry.path));
  assert.equal(isPublishedVtu(data),true);
  assert.equal(data.source.url,'https://vtu.ac.in/wp-content/uploads/2026/11/RTT_UG_VII_D26J27_04_11_2026.pdf');
  const rows = resolveExams(data);
  assert.deepEqual(rows.map(row=>row.date),['2026-12-11','2026-12-14','2026-12-16','2026-12-18','2026-12-21']);
  assert.ok(rows.every(row=>row.startTime==='14:00'&&row.endTime==='17:00'));
  assert.equal(rows[3].needsChoice,true);
  assert.equal(rows[4].isUnresolved,true);
  const option=data.choiceGroups[0].options[0].code;
  assert.equal(resolveExams(data,{pec:option})[3].code,option);
  assert.throws(()=>validateTimetable(data,parseRoute(entry.path.replace('2026-dec','2027-dec'))));
}
for (const entry of wave1Entries) {
  const data = JSON.parse(fs.readFileSync('public/data'+entry.path+'.json'));
  validateTimetable(data,parseRoute(entry.path));
  assert.equal(isPublishedVtu(data),true);
  assert.equal(data.source.url,'https://vtu.ac.in/wp-content/uploads/2026/12/TT_UG_PG_D26J27_30_11_2026.pdf');
  assert.equal(data.selectionMode,[4,6].includes(entry.semester)?'arrear':undefined);
  assert.deepEqual(data.cycle.examTypes,[[4,6].includes(entry.semester)?'arrear':'regular']);
  const rows = resolveExams(data);
  if (entry.semester===3) {
    assert.ok(rows.every(row=>row.startTime==='09:30'&&row.endTime==='12:30'));
    assert.equal(rows.find(row=>row.slot==='304').date,'2027-01-30');
    assert.ok(rows.every(row=>row.date!=='2027-01-15'));
    assert.equal(data.source.noticeUrl,'https://vtu.ac.in/2026/12/42347/');
  }
  if (entry.semester===4) {
    assert.ok(rows.every(row=>row.startTime==='09:30'&&row.endTime==='12:30'));
    assert.ok(rows.some(row=>row.code==='BUHK408'&&row.date==='2027-01-20'));
  }
  if (entry.semester===5) {
    assert.ok(rows.every(row=>row.startTime==='14:00'&&row.endTime==='17:00'));
    assert.ok(rows.some(row=>row.code==='BRMK557'&&row.date==='2027-02-02'));
  }
  if (entry.semester===6) {
    assert.ok(rows.every(row=>row.startTime==='09:30'&&row.endTime==='12:30'));
    assert.equal(rows.find(row=>row.slot==='654').isUnresolved,true);
  }
}
for (const entry of wave2Entries) {
  const data = JSON.parse(fs.readFileSync('public/data'+entry.path+'.json'));
  validateTimetable(data,parseRoute(entry.path));
  assert.equal(isPublishedVtu(data),true);
  const rows = resolveExams(data);
  if (data.scheme==='2025') {
    assert.equal(entry.semester,1);
    assert.equal(data.source.url,'https://vtu.ac.in/wp-content/uploads/2026/12/RTT_I_SEM_D26J27.pdf');
    assert.ok(rows.every(row=>row.date!=='2027-01-15'));
    assert.equal(rows.find(row=>row.code==='1BENG106').date,'2027-01-14');
    assert.equal(rows.find(row=>row.code==='1BAIA103').date,'2027-02-11');
  } else {
    assert.equal(data.scheme,'2022');
    assert.equal(data.selectionMode,'arrear');
    assert.equal(data.source.url,'https://vtu.ac.in/wp-content/uploads/2026/12/TT_UG_PG_D26J27_30_11_2026.pdf');
    assert.equal(rows.find(row=>row.code===`BIDTK${entry.semester}58`).date,'2027-02-02');
    assert.equal(rows.find(row=>row.code===`BICOK${entry.semester}07`).date,'2027-02-19');
  }
}

const [cycle] = cycleSettings.cycles;
const regularOnly = {...cycleSettings,cycles:[{...cycle,modes:{regular:[7]}}]};
const regular = vtuPickerContext(regularOnly,{});
assert.equal(regular.mode,'regular');
assert.deepEqual(regular.displaySemesters,[1,2,3,4,5,6,7,8]);
assert.deepEqual(regular.semesters,[7]);
assert.deepEqual(regular.examTypes[1],{value:'arrear',label:'Backlogs',disabled:true,description:'Timetable pending'});
assert.equal(vtuPickerContext(regularOnly,{mode:'arrear'}).mode,'regular');

const approved = JSON.parse(fs.readFileSync('public/data'+entries[0].path+'.json'));
const mock = {...approved,semester:4,selectionMode:'arrear',cycle:{...approved.cycle,id:cycle.id+'-arrear',examTypes:['arrear']},
  publication:{status:'approved',classification:'final'},source:{...approved.source,classification:'final',examCategory:'arrear'}};
assert.ok(isPublishedVtu(mock) && usesRegisteredPapers(mock));
assert.equal(isPublishedVtu({...mock,publication:undefined}),false);
assert.equal(isPublishedVtu({...mock,source:{...mock.source,classification:'draft'}}),false);
assert.equal(isPublishedVtu({...mock,publication:{status:'approved',classification:'draft'}}),false);
assert.equal(isPublishedVtu({...mock,source:{...mock.source,examCategory:'on-demand'}}),false);
assert.equal(isPublishedVtu({...mock,selectionMode:undefined,cycle:{...mock.cycle,examTypes:['regular','arrear']}}),false);
assert.equal(isPublishedVtu({...mock,verification:{status:'requires-source-review'}}),false);
const withBacklogs = {...regularOnly,cycles:[{...cycle,modes:{regular:[7],arrear:[4]}}]};
assert.equal(vtuPickerContext(withBacklogs,{}).mode,'regular');
const backlog = vtuPickerContext(withBacklogs,{mode:'arrear'});
assert.equal(backlog.examTypes[1].disabled,false);
assert.deepEqual(backlog.displaySemesters,[1,2,3,4,5,6,7,8]);
assert.deepEqual(applicableSchedules([{cycle:cycle.id,mode:'regular'},{cycle:cycle.id,mode:'arrear',curriculum:'2022'},
  {cycle:cycle.id,mode:'arrear',curriculum:'2025'},{cycle:'prior',mode:'arrear'}],backlog).map(entry=>entry.curriculum), ['2022','2025']);
const evenCycle = {id:'2027-jun-2027-jul',regularSemesters:[2,4,6,8],modes:{regular:[6]}};
assert.deepEqual(vtuPickerContext({...withBacklogs,cycles:[...withBacklogs.cycles,evenCycle]},{cycle:evenCycle.id}).semesters,[6]);
console.log('Verified revised VTU datasets, elective and scheme selection, approved backlog gating, and cycle-scoped semesters.');
