import {PICKER_UNIVERSITIES, timetableScope} from './selection.mjs';
import {parseRoute, validateTimetable} from './timetable-data.mjs';

export const reportPath = '/report/';
export const reportEndpoint = 'https://formspree.io/f/mjywqepl';
export const reportSubject = 'ExamWhen? — New issue report';
export const reportMessageLimit = 4000;
export const reportPrivacyNote = 'Your email may be used to respond to your report.';

const examTypes = new Map([
  ['regular', 'Regular'],
  ['supplementary', 'Supply'],
  ['arrear', 'Backlog'],
  ['registered-papers', 'Arrears and hall-ticket papers'],
]);

function timetableRoute(value) {
  if (typeof value !== 'string' || value.length > 200 || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\/?$/.test(value)) return null;
  const path = value.replace(/\/$/, '');
  const route = parseRoute(path, [{path}]);
  return route.kind === 'timetable' && PICKER_UNIVERSITIES.some(item=>item.id===route.university)
    ? {path, route} : null;
}

export function reportUrl(path) {
  const timetable = timetableRoute(path);
  return timetable ? reportPath + '?' + new URLSearchParams({timetable:timetable.path}) : reportPath;
}

export async function reportContext(search) {
  const timetable = timetableRoute(new URLSearchParams(search).get('timetable'));
  if (!timetable) return {};
  const {path, route} = timetable;
  try {
    const response = await fetch('/data' + path + '.json', {signal:AbortSignal.timeout(5000)});
    if (!response.ok) return {};
    const data = validateTimetable(await response.json(), route);
    const {mode} = timetableScope(data);
    const university = PICKER_UNIVERSITIES.find(item=>item.id===route.university);
    const fields = {
      university: university.label,
      semester: 'S' + route.semester,
      branch: data.branch.name,
      [data.curriculumLabel === 'Regulation' ? 'regulation' : 'scheme']: data.scheme,
      exam_type: examTypes.get(mode),
      exam_cycle: data.cycle.label,
      timetable_route: path,
    };
    return Object.fromEntries(Object.entries(fields)
      .filter(([,value])=>typeof value==='string' && value.trim().length>0 && value.length<=200 && !/[\u0000-\u001f\u007f]/.test(value))
      .map(([key,value])=>[key,value.trim()]));
  } catch {
    return {};
  }
}

export const reportFailure = "Couldn't send your report. Please try again.";

export async function sendReport(form, search) {
  const payload = new FormData();
  for (const key of ['email','message','_gotcha']) payload.set(key, String(form.get(key) || '').trim());
  payload.set('subject', reportSubject);
  for (const [key,value] of Object.entries(await reportContext(search))) payload.set(key,value);
  const response = await fetch(reportEndpoint, {
    method:'POST',
    headers:{Accept:'application/json'},
    body:payload,
    credentials:'omit',
    referrerPolicy:'no-referrer',
    redirect:'error',
    signal:AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(()=>null);
  const errors = Array.isArray(body?.errors) ? body.errors : [];
  if (response.ok && (body?.ok === true || typeof body?.next === 'string') &&
      body?.ok !== false && typeof body?.error !== 'string' && !errors.length) return {sent:true};

  const fields = {};
  for (const error of errors) {
    if (error?.field === 'email') fields.email = 'Please check your email address.';
    if (error?.field === 'message') fields.message = 'Please check that your message is filled in and within the length limit.';
  }
  const limit = [402,429].includes(response.status);
  return {fields, message:limit
    ? "Couldn't send your report. The form has reached a submission limit. Please try again later."
    : reportFailure};
}
