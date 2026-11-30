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

export function pickerUrl({university, semester, branch, cycle, mode} = {}) {
  const query = new URLSearchParams();
  if (university) query.set('university', university);
  if (semester) query.set('semester', semester);
  if (branch) query.set('branch', branch);
  if (cycle) query.set('cycle', cycle);
  if (mode) query.set('mode', mode);
  return query.size ? '/?' + query : '/';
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

export function semesterPickerContext(metadata, requested, secondaryMode, secondaryLabel) {
  let context = pickerContext(metadata, requested);
  if (context.cycle && !context.mode && requested.mode) {
    context = pickerContext(metadata, {...requested, mode: undefined});
  }
  const {cycle, mode, semesters} = context;
  const displaySemesters = mode === 'regular' ? cycle.regularSemesters ?? semesters : semesters;
  const hasSecondary = Boolean(cycle?.modes[secondaryMode]?.length);
  return {
    ...context,
    displaySemesters,
    semesters: semesters.filter(semester => displaySemesters.includes(semester)),
    examTypes: cycle ? [
      {value: 'regular', label: 'Regular Exams', disabled: !cycle.modes.regular},
      {value: secondaryMode, label: secondaryLabel, disabled: !hasSecondary,
        description: hasSecondary ? undefined : 'Timetable pending'},
    ] : [],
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
