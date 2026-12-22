import assert from 'node:assert/strict';
import {SEMESTERS, BRANCHES, initialSelection, select, pickerContext, applicableSchedules, ktuSchemePicker, pickerUrl} from './selection.mjs';

assert.deepEqual(SEMESTERS, ['S1', 'S3', 'S5']);
assert.deepEqual(BRANCHES, ['CSE', 'ECE', 'ME', 'CE', 'EEE', 'ML', 'AD', 'IT']);
assert.equal(select(initialSelection, {type: 'branch', value: 'IT'}), initialSelection);
for (const semester of SEMESTERS) {
  for (const branch of BRANCHES) {
    const state = select(select(initialSelection, {type: 'semester', value: semester}), {type: 'branch', value: branch});
    assert.deepEqual(state, {semester, branch});
    assert.equal(select(state, {type: 'branch', value: 'INVALID'}), state);
    assert.deepEqual(select(state, {type: 'semester', value: 'S1'}), {semester: 'S1', branch: null});
    assert.deepEqual(select(state, {type: 'back'}), initialSelection);
  }
}
const catalogue={defaultCycle:'current',cycles:[
  {id:'current',modes:{regular:[1,3,5,7],'registered-papers':[1,2,3,4,5,6,7,8]}},
  {id:'past',modes:{regular:[2,4],arrear:[1,7]}},
]};
const entries=[
  {cycle:'current',mode:'regular',curriculum:'2024'},
  {cycle:'current',mode:'regular',curriculum:'2019'},
  {cycle:'current',mode:'registered-papers',curriculum:'2019'},
  {cycle:'past',mode:'arrear',curriculum:'2019'},
];
assert.deepEqual(applicableSchedules(entries,pickerContext(catalogue)),entries.slice(0,2));
assert.deepEqual(applicableSchedules(entries,pickerContext(catalogue,{cycle:'past',mode:'arrear'})),[entries[3]]);
assert.deepEqual(applicableSchedules(entries,pickerContext(catalogue,{cycle:'past',mode:'registered-papers'})),[]);
const regular = applicableSchedules(entries,pickerContext(catalogue));
assert.deepEqual(ktuSchemePicker(regular).options.map(option=>option.value),['2019','2024']);
assert.deepEqual(ktuSchemePicker(regular).entries,[entries[0]]);
assert.deepEqual(ktuSchemePicker(regular,'2019').entries,[entries[1]]);
assert.equal(ktuSchemePicker(regular,'2099').scheme,'2024');
assert.equal(ktuSchemePicker([entries[1]],'2024').scheme,'2019');
assert.equal(ktuSchemePicker([]).scheme,undefined);
for (const entry of regular) {
  const other = regular.find(item=>item!==entry);
  const {scheme, options, entries: filtered} = ktuSchemePicker([entry],other.curriculum,'supplementary');
  assert.equal(scheme,entry.curriculum);
  assert.deepEqual(options.map(({value,disabled})=>[value,disabled]),[
    ['2019',entry.curriculum!=='2019'],['2024',entry.curriculum!=='2024'],
  ]);
  assert.deepEqual(filtered,[entry]);
  assert.equal(ktuSchemePicker([entry]).options.length,1);
}
assert.equal(pickerUrl({university:'ktu',semester:4,mode:'supplementary',scheme:'2019'}),
  '/?university=ktu&semester=4&mode=supplementary&scheme=2019');
console.log('Passed: all 24 combinations, invalid choices, branch reset and return.');
