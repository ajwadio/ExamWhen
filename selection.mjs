export const SEMESTERS = ['S1', 'S3', 'S5'];
export const BRANCHES = ['CSE', 'ECE', 'ME', 'CE', 'EEE', 'ML', 'AD', 'IT'];
export const initialSelection = {semester: null, branch: null};
export const UNIVERSITIES = [
  {id: 'ktu', label: 'KTU', name: 'APJ Abdul Kalam Technological University', state: 'Kerala'},
  {id: 'vtu', label: 'VTU', name: 'Visvesvaraya Technological University', state: 'Karnataka'},
  {id: 'anna-university', label: 'Anna University', enabled: false},
];
export const PICKER_UNIVERSITIES = UNIVERSITIES.filter(university=>university.enabled!==false);
export const universityNames = PICKER_UNIVERSITIES.map(university=>university.label).join(' and ');

export const examModeLabels = {
  regular: 'Regular exams',
  'registered-papers': 'Arrears & hall-ticket papers',
  arrear: 'Arrear exams',
  supplementary: 'Supplementary exams',
};

export function timetableScope(data) {
  const mode = data.selectionMode || ['regular','arrear','supplementary'].find(type=>data.cycle.examTypes?.includes(type)) || 'other';
  const slug = data.cycle.id || data.cycle.label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const cycle = /^[a-z0-9-]+$/.test(data.source?.cycle || '') ? data.source.cycle :
    slug.endsWith('-' + mode) ? slug.slice(0,-mode.length-1) : slug;
  return {university:data.universityId || 'ktu',semester:data.semester,cycle,mode};
}

export function pickerUrl({university, semester, branch, cycle, mode, scheme} = {}) {
  const query = new URLSearchParams();
  if (university) query.set('university', university);
  if (semester) query.set('semester', semester);
  if (branch) query.set('branch', branch);
  if (cycle) query.set('cycle', cycle);
  if (mode) query.set('mode', mode);
  if (university === 'ktu' && scheme) query.set('scheme', scheme);
  return query.size ? '/?' + query : '/';
}

export function pickerBreadcrumbs({university, cycle, mode, semester, branch, scheme}, branchLabel) {
  const scope = {university,cycle,mode,scheme};
  const items = [{label:'Home', step:{}}];
  if (university) items.push({label:UNIVERSITIES.find(item=>item.id===university).label, step:scope, focus:university});
  if (semester) items.push({label:'S'+semester, step:{...scope,semester}, focus:'S'+semester});
  if (branchLabel) items.push({label:branchLabel, step:{...scope,semester,branch}, focus:branch});
  return items;
}

export function timetableBreadcrumbs(data, hasBranchPicker) {
  const scope = timetableScope(data);
  const items = pickerBreadcrumbs({...scope,branch:data.branch.id,scheme:scope.university==='ktu' ? data.scheme : undefined}, data.branch.label);
  if (hasBranchPicker) items.push({label:'Timetable'});
  return items;
}

export function pickerContext(metadata, requested = {}) {
  const cycles = metadata?.cycles || [];
  const cycle = requested.cycle ? cycles.find(item=>item.id===requested.cycle) :
    cycles.find(item=>item.id===metadata?.defaultCycle) || (cycles.length===1 ? cycles[0] : null);
  const modes = cycle ? Object.keys(cycle.modes) : [];
  const mode = requested.mode ? modes.find(value=>value===requested.mode) :
    modes.includes('regular') ? 'regular' : modes.length===1 ? modes[0] : null;
  const semesters = mode ? cycle.modes[mode] : [];
  return {cycle, mode, semesters};
}

export function applicableSchedules(entries, context) {
  if (!context.cycle || !context.mode) return [];
  return entries.filter(entry=>entry.cycle===context.cycle.id && entry.mode===context.mode);
}

export function ktuSchemePicker(entries, requested, mode) {
  const available = [...new Set(entries.map(entry=>entry.curriculum))].sort();
  const scheme = available.includes(requested) ? requested : available.includes('2024') ? '2024' : available[0];
  const options = (mode === 'supplementary' ? ['2019','2024'] : available).map(value=>{
    const disabled = !available.includes(value);
    return {value,label:value+' Scheme',disabled,description:disabled ? 'No timetable available' : undefined};
  });
  return {options,scheme,entries:entries.filter(entry=>entry.curriculum===scheme)};
}

export function semesterPickerContext(metadata, requested, secondaryMode, secondaryLabel) {
  const {cycle, mode:requestedMode} = pickerContext(metadata, requested);
  const examTypes = cycle ? [{value:'regular', label:'Regular Exams'}, {value:secondaryMode, label:secondaryLabel}]
    .map(option=>{
      const disabled = !cycle.modes[option.value]?.length;
      return {...option,disabled,description:disabled ? 'Timetable pending' : undefined};
    }) : [];
  const enabled = examTypes.filter(option=>!option.disabled);
  const mode = (enabled.find(option=>option.value===requestedMode) || enabled[0])?.value ?? null;
  const semesters = mode ? cycle.modes[mode] : [];
  const applicable = mode === 'regular' ? cycle.regularSemesters ?? semesters : semesters;
  return {
    cycle, mode, examTypes,
    displaySemesters: cycle ? [1,2,3,4,5,6,7,8] : [],
    semesters: semesters.filter(semester => applicable.includes(semester)),
  };
}

export function select(state, action) {
  if (action.type === 'semester' && SEMESTERS.includes(action.value)) {
    return {semester: action.value, branch: null};
  }
  if (action.type === 'branch' && state.semester && BRANCHES.includes(action.value)) {
    return {...state, branch: action.value};
  }
  if (action.type === 'back') return initialSelection;
  return state;
}
