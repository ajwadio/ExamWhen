import {semesterPickerContext, timetableScope} from './selection.mjs';

export function vtuPickerContext(metadata, requested) {
  return semesterPickerContext(metadata, requested, 'arrear', 'Backlogs');
}

export function isPublishedVtu(data) {
  const {university, mode} = timetableScope(data);
  const types = data.cycle.examTypes || [];
  if (university !== 'vtu' || !['regular', 'arrear'].includes(mode) || !types.includes(mode) ||
      (!data.selectionMode && types.length !== 1) ||
      !(data.exams?.length || data.choiceGroups?.some(group => group.options?.length)) ||
      data.verification?.status !== 'verified-listed-papers') return false;

  const {source, publication} = data;
  if (!['final', 'revised', 'final-candidate'].includes(source?.classification) ||
      ['on-demand', 'makeup', 'supplementary'].includes(source.examCategory) ||
      !/^[a-f0-9]{64}$/.test(source.sha256 || '') ||
      !source.url?.startsWith('https://vtu.ac.in/') ||
      !source.noticeUrl?.startsWith('https://vtu.ac.in/')) return false;

  // The original regular S7 import recorded review in verification and source.
  return publication
    ? publication.status === 'approved' && ['final', 'revised'].includes(publication.classification)
    : mode === 'regular' && ['final', 'revised'].includes(source.classification);
}
