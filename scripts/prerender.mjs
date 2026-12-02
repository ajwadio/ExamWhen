import fs from 'node:fs';
import path from 'node:path';
import {PICKER_UNIVERSITIES, UNIVERSITIES, universityNames, pickerUrl, timetableScope, timetableBreadcrumbs} from '../selection.mjs';
import {examDateTime, parseRoute, validateTimetable, isSlotBased, slotBasedNotice} from '../timetable-data.mjs';
import {isPublishedVtu} from '../vtu-picker.mjs';
import {homeLinks, githubUrl} from '../homepage.mjs';
import {reportEndpoint, reportSubject, reportMessageLimit, reportPrivacyNote, reportUrl, reportPath} from '../report.mjs';
import ktu from '../public/data/ktu/index.json' with {type:'json'};
import ktuCycles from '../public/data/ktu/cycles.json' with {type:'json'};
import annaUniversity from '../public/data/anna-university/index.json' with {type:'json'};
import vtu from '../public/data/vtu/index.json' with {type:'json'};
import vtuCycles from '../public/data/vtu/cycles.json' with {type:'json'};

const siteUrl = process.env.SITE_URL || process.env.URL;
const site = siteUrl ? new URL(siteUrl).origin : '';
const template = fs.readFileSync('dist/index.html', 'utf8');
const loadData = route => JSON.parse(fs.readFileSync('public/data' + route + '.json', 'utf8'));
const publishedVtu = vtu.filter(entry => {
  const data = loadData(entry.path);
  if (!isPublishedVtu(data)) return false;
  validateTimetable(data, parseRoute(entry.path));
  if (entry.semester !== data.semester || entry.branch !== data.branch.id) throw Error('Invalid VTU catalogue entry ' + entry.path);
  return true;
});
const catalogues = {ktu, vtu: publishedVtu, 'anna-university': annaUniversity};
const routes = PICKER_UNIVERSITIES.flatMap(({id})=>catalogues[id].map(entry=>entry.path));
for (const {id,enabled} of UNIVERSITIES) {
  if (enabled===false) fs.rmSync(path.join('dist','data',id),{recursive:true,force:true});
}
const datasets = new Map(routes.map(route=>[route,loadData(route)]));
const cycleSettings = {ktu:ktuCycles,vtu:vtuCycles};
const currentCycles = {'anna-university':'nov-dec-2026', ktu:ktuCycles.defaultCycle, vtu:vtuCycles.defaultCycle};
const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const link = (url, label) => '<a href="' + escape(url) + '">' + escape(label) + '</a>';
const dateTime = (value, label = value) => '<time datetime="' + escape(value) + '">' + escape(label) + '</time>';
const canonical = address => site ? '<link rel="canonical" href="' + escape(site + address) + '">' : '';

function writeFile(relative, contents) {
  const file = path.join('dist', relative);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, contents);
}

function renderPage(address, type, title, description, body) {
  const metadata = '<title>' + escape(title) + '</title><meta name="description" content="' +
    escape(description) + '">' + canonical(address);
  if (!template.includes('<main id="published"')) throw Error('Missing fallback mount point');
  let html = template.replace(/<meta name="description"[^>]*>\s*<title>[^<]*<\/title>/, () => metadata)
    .replace(/<main id="published"[\s\S]*?<\/main>/, () =>
      '<main id="published" class="published" data-page="' + type + '">' + body + '</main>');
  if (type === 'info' || type === 'directory') html = html.replace(/<script type="module"[^>]*><\/script>/, '');
  writeFile(address.slice(1) + 'index.html', html);
}

const directory = [];
const branchPickerRoutes = new Set();
for (const {id, label} of PICKER_UNIVERSITIES) {
  const catalogue = catalogues[id];
  const semesters = [...new Set(catalogue.map(entry=>entry.semester))].sort((a,b)=>a-b);
  const cycles = new Map((cycleSettings[id]?.cycles ?? []).map(cycle => [cycle.id, {...cycle, modes:{regular:new Set()}}]));
  for (const entry of catalogue) {
    const data = datasets.get(entry.path);
    const {cycle, mode} = timetableScope(data);
    if (!cycles.has(cycle)) cycles.set(cycle,{id:cycle,label:data.cycle.label,modes:{}});
    const modes = cycles.get(cycle).modes;
    (modes[mode] ||= new Set()).add(entry.semester);
  }
  const picker = {defaultCycle:cycles.has(currentCycles[id]) ? currentCycles[id] : null,
    cycles:[...cycles.values()].map(cycle=>({...cycle,modes:Object.fromEntries(
      Object.entries(cycle.modes).map(([mode,available])=>[mode,[...available].sort((a,b)=>a-b)]))}))};
  writeFile('data/' + id + '/picker.json', JSON.stringify(picker));
  const groups = semesters.map(semester => {
    const entries = catalogue.filter(entry=>entry.semester===semester);
    const compact = entries.map(entry => {
      const data = datasets.get(entry.path);
      const {cycle, mode} = timetableScope(data);
      return {branch:entry.branch,path:entry.path,label:entry.label,
        branchLabel:entry.branchLabel || data.branch.label,branchName:data.branch.name,curriculum:data.scheme,cycle,mode};
    });
    const byBranch = Object.groupBy(compact, ({cycle,mode,branch,curriculum})=>
      [cycle,mode,branch,id==='ktu' ? curriculum : ''].join('/'));
    for (const group of Object.values(byBranch)) {
      if (group.length>1) for (const {path} of group) branchPickerRoutes.add(path);
    }
    writeFile('data/' + id + '/s' + semester + '/picker.json', JSON.stringify(compact));
    const links = entries.map(entry =>
      '<li>' + link(entry.path + '/', (entry.branchLabel || entry.branch.toUpperCase()) + ' · ' + entry.label) + '</li>');
    return '<details><summary>Semester ' + semester + '</summary><ul>' + links.join('') + '</ul></details>';
  });
  directory.push('<section id="' + id + '"><h2>' + escape(label) + '</h2>' + groups.join('') + '</section>');
}

const footer = '<footer><nav class="published-links" aria-label="Site information">' +
  homeLinks.map(([label, href, external]) => external
    ? '<a href="' + escape(href) + '" target="_blank" rel="noopener noreferrer" aria-label="' +
      escape(label + ' (opens in new tab)') + '">' + escape(label) + ' ' +
      '<svg aria-hidden="true" width=".85em" height=".85em" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h5v5m0-5L7 9m6 0v4H3V3h4"/></svg></a>'
    : link(href, label)).join('') + '</nav></footer>';
writeFile('index.html', template.replace('</head>', canonical('/') + '</head>').replace('</main>', footer + '</main>'));

function siteInfo(address, title, description, content) {
  renderPage(address, 'info', title + ' · ExamWhen?', description,
    '<nav aria-label="Site navigation">' + link('/', 'ExamWhen? home') + '</nav><h1>' + escape(title) + '</h1>' + content);
}

siteInfo('/about/', 'About ExamWhen?', 'An independent exam timetable tool for students.',
  '<p>ExamWhen? is an independent project that helps students find exam timetables, see how long they have until the next paper, and plan study days.</p>' +
  '<p>We compile timetable information from official university sources. The university’s official documents remain authoritative. ExamWhen? is not affiliated with ' + escape(universityNames) + '.</p>');

siteInfo('/privacy/', 'Privacy', 'How ExamWhen? handles browser preferences and issue reports.',
  '<p>ExamWhen? stores your theme, elective choices, selected supply papers, and hidden papers in this browser’s local storage. These settings are specific to this browser. Clear this site’s data in your browser to remove them.</p>' +
  '<p>The site itself has no accounts or analytics scripts. The hosting provider may log standard requests. External links, including university sources, are subject to the destination site’s privacy practices.</p>' +
  '<p>If you send an issue report, you voluntarily share your email address and issue description with Formspree. When you report from a timetable, the form may include published timetable details. The maintainer uses reports to investigate problems and respond when appropriate. See ' +
  link('https://formspree.io/legal/privacy-policy/', 'Formspree’s Privacy Policy') + '.</p>');

if (!githubUrl) siteInfo('/github/', 'GitHub', 'Public source for ExamWhen?.',
  '<p>A public GitHub link is not available yet.</p>');

renderPage(reportPath, 'report', 'Report an issue · ExamWhen?', 'Report a wrong exam date, missing subject, broken link, or bug.',
  '<nav aria-label="Site navigation"><a href="/" aria-label="ExamWhen? home">ExamWhen?</a></nav><h1>Report an issue</h1>' +
  '<p>Something wrong? Let me know.</p>' +
  '<form action="' + escape(reportEndpoint) + '" method="POST">' +
  '<label for="published-report-email">Your email<input id="published-report-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>' +
  '<label for="published-report-message">What&#39;s the issue?<textarea id="published-report-message" name="message" rows="6" maxlength="' + reportMessageLimit +
  '" placeholder="Tell me what went wrong..." required></textarea></label>' +
  '<input name="subject" type="hidden" value="' + escape(reportSubject) + '">' +
  '<input name="_gotcha" type="text" hidden tabindex="-1" autocomplete="off">' +
  '<button type="submit">Submit report</button></form><p>' + escape(reportPrivacyNote) + ' ' + link('/privacy/', 'Privacy') + '</p>');

renderPage('/timetables/', 'directory', 'Published Exam Timetables · ExamWhen?',
  'Browse verified published examination timetables for ' + universityNames + '.',
  '<nav>' + link('/', 'ExamWhen? home') + '</nav><h1>Published timetables</h1><nav class="published-links" aria-label="Universities">' +
  PICKER_UNIVERSITIES.map(({id,label})=>link('#' + id,label)).join('') + '</nav>' + directory.join(''));

for (const route of routes) {
  const data = datasets.get(route);
  const universityId = data.universityId || 'ktu';
  const university = PICKER_UNIVERSITIES.find(item=>item.id===universityId).label;
  const mapped = isSlotBased(data);
  const title = university + ' S' + data.semester + ' ' + data.branch.name + ' Exam Timetable · ' +
    (data.curriculumLabel ? data.curriculumLabel + ' ' + data.scheme : data.scheme + ' Scheme') + ' · ' + data.cycle.label +
    (universityId === 'vtu' && timetableScope(data).mode === 'arrear' ? ' · Backlogs' :
      universityId === 'ktu' && timetableScope(data).mode === 'supplementary' ? ' · Supply Exams' :
      data.selectionMode ? ' · ' + (data.selectionMode === 'regular' ? 'Regular' : 'Registered papers') : '');
  const description = 'Exam dates and sessions for ' + data.branch.name + '. ' + data.cycle.label + '.' +
    (mapped ? ' '+slotBasedNotice : '') +
    (data.institutionScope === 'affiliated-colleges' ? ' Non-autonomous affiliated colleges.' : '');
  const rows = [...data.exams, ...data.choiceGroups.flatMap(group=>group.options.map(row=>({...row,elective:group.label}))),
    ...(data.unresolved || []).filter(row=>row.date)].sort((a,b)=>a.date.localeCompare(b.date));
  const exams = rows.map(row => '<tr><td>' + dateTime(row.date) + '</td><th scope="row">' +
    escape([row.code,row.name||row.label,row.elective].filter(Boolean).join(' · ')) + '</th><td>' +
    (row.startTime ? dateTime(examDateTime(row.date,row.startTime),row.startTime) + '–' +
      dateTime(examDateTime(row.date,row.endTime),row.endTime) : escape((mapped
        ? [row.session==='FN' ? 'Forenoon' : 'Afternoon','Exact time pending']
        : [row.session,'Time pending']).filter(Boolean).join(' · '))) +
    '</td></tr>');
  for (const notice of data.additionalNotices || []) {
    exams.push('<tr><td>' + dateTime(notice.startDate) + '–' + dateTime(notice.endDate) + '</td><th scope="row">' +
      escape(notice.title) + '</th><td>Possible date window · exact date and time unannounced</td></tr>');
  }
  const pdf = data.source.url || data.source.archivedPdf;
  const timingSource = data.source.sessionTiming?.manual || data.source.sessionTiming?.source;
  const sources = [
    data.source.noticeUrl && link(data.source.noticeUrl,'Official notice'),
    pdf && (mapped ? link(data.source.archivedPdf,'Official exam calendar') : link(pdf, data.source.url ? 'Source PDF' : 'Source PDF (archived copy)')),
    mapped && link(data.curriculumSource.url+'#page='+data.curriculumSource.page,'Curriculum'),
    timingSource && link(timingSource.url+'#page='+timingSource.page,'Session timing rules'),
    data.curriculumSource && data.choiceGroups.some(group=>group.kind==='open-elective') && link(data.curriculumSource,'Elective curriculum'),
    ...(data.universityId === 'anna-university' ? (data.source.history || []).map(entry =>
      link(entry.url, entry.kind === 'addition' ? 'Official addition' : 'Official amendment')) : []),
  ].filter(Boolean);
  const hasBranchPicker = branchPickerRoutes.has(route);
  const trail = timetableBreadcrumbs(data,hasBranchPicker);
  renderPage(route + '/', 'timetable', title, description,
    '<nav class="published-crumbs" aria-label="Timetable path"' + (hasBranchPicker ? ' data-branch-picker' : '') +
    '><ol>' + trail.map(({label,step},index)=>'<li>' + (index ? '<span aria-hidden="true">›</span>' : '') +
      (index===trail.length-1 ? '<span aria-current="page">' + escape(label) + '</span>' : link(pickerUrl(step),label)) +
      '</li>').join('') + '</ol></nav>' +
    '<nav class="published-links" aria-label="Timetable navigation">' +
    (data.registeredPapersPath ? link(data.registeredPapersPath+'/', 'View all hall-ticket papers') : '') +
    link('/timetables/#' + universityId, 'Browse published timetables') + link(reportUrl(route), 'Report an issue') + '</nav>' +
    '<h1>' + escape(title) + '</h1><p>' + (mapped ? '<strong>Slot-based timetable</strong> · ' + escape(slotBasedNotice) : escape(description)) +
    '</p>' + (data.coverageNote ? '<p>' + escape(data.coverageNote) + '</p>' : '') +
    '<p class="published-note">This is the published listing. Personal filters and the live countdown require the interactive view.</p>' +
    '<p class="published-links">' + sources.join('') + '</p>' +
    '<section class="published-table" aria-label="Published exams" tabindex="0"><table><caption>Published exam schedule</caption>' +
    '<thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Session (IST)</th></tr></thead><tbody>' +
    exams.join('') + '</tbody></table></section>');
}

if (site) {
  const addresses = ['/', '/about/', '/privacy/', '/timetables/', reportPath, ...routes.map(route=>route + '/')];
  writeFile('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    addresses.map(address=>'<url><loc>' + escape(site+address) + '</loc></url>').join('') + '</urlset>\n');
}
