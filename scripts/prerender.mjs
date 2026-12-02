import fs from 'node:fs';
import path from 'node:path';
import {PICKER_UNIVERSITIES, universityNames, pickerUrl, timetableScope, timetableBreadcrumbs} from '../selection.mjs';
import {examDateTime, parseRoute, validateTimetable, isSlotBased, slotBasedNotice, timetableIdentity, officialDate, verifiedOn} from '../timetable-data.mjs';
import {isPublishedVtu} from '../vtu-picker.mjs';
import {homeLinks, githubUrl} from '../homepage.mjs';
import {reportEndpoint, reportSubject, reportMessageLimit, reportPrivacyNote, reportUrl, reportPath} from '../report.mjs';
import ktu from '../public/data/ktu/index.json' with {type:'json'};
import ktuCycles from '../public/data/ktu/cycles.json' with {type:'json'};
import annaUniversity from '../public/data/anna-university/index.json' with {type:'json'};
import vtu from '../public/data/vtu/index.json' with {type:'json'};
import vtuCycles from '../public/data/vtu/cycles.json' with {type:'json'};
import {siteOrigin} from './site-origin.mjs';
import {verifySite} from './verify-site.mjs';

const site = siteOrigin(process.env.SITE_URL,process.argv.includes('--production') ||
  (process.env.CF_PAGES==='1' && process.env.CF_PAGES_BRANCH==='main'));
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
const datasets = new Map(routes.map(route=>[route,loadData(route)]));
const cycleSettings = {ktu:ktuCycles,vtu:vtuCycles};
const currentCycles = {'anna-university':'nov-dec-2026', ktu:ktuCycles.defaultCycle, vtu:vtuCycles.defaultCycle};
const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const link = (url, label) => '<a href="' + escape(url) + '">' + escape(label) + '</a>';
const dateTime = (value, label = value) => '<time datetime="' + escape(value) + '">' + escape(label) + '</time>';
const shareCard = '/share-card.png';
const indexable = new Set();
const documentPath = address => address.endsWith('/') ? address.slice(1)+'index.html' : address.slice(1);
const meta = (key,value) => '<meta property="'+key+'" content="'+escape(value)+'">';

function writeFile(relative, contents) {
  const file = path.join('dist', relative);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, contents);
}

function renderPage(address, type, title, description, body, schema) {
  const isPublic = type!=='error';
  if (isPublic) indexable.add(address);
  const url = site && isPublic ? site+address : '';
  const structuredData = url && schema ? '<script type="application/ld+json">'+JSON.stringify({
    '@context':'https://schema.org','@type':schema,name:schema==='WebSite' ? 'ExamWhen?' : title,description,url,
    ...(schema==='WebSite' ? {'@id':site+'/#website'} : {isPartOf:{'@id':site+'/#website'}}),
  }).replaceAll('<','\\u003c')+'</script>' : '';
  const metadata = '<title>' + escape(title) + '</title><meta name="description" content="' +
    escape(description) + '">' + (url ? '<link rel="canonical" href="'+escape(url)+'">' +
      meta('og:title',title)+meta('og:description',description)+meta('og:url',url)+meta('og:type','website')+
      meta('og:site_name','ExamWhen?')+meta('og:image',site+shareCard)+meta('og:image:width','1200')+
      meta('og:image:height','630')+meta('og:image:alt','ExamWhen? university exam timetables')+
      '<meta name="twitter:card" content="summary_large_image">'+structuredData : '') +
    (isPublic ? '' : '<meta name="robots" content="noindex">');
  if (!template.includes('<main id="published"')) throw Error('Missing fallback mount point');
  let html = template.replace(/<meta name="description"[^>]*>\s*<title>[^<]*<\/title>/, () => metadata)
    .replace(/<main id="published"[\s\S]*?<\/main>/, () =>
      '<main id="published" class="published" data-page="' + type + '">' + body + '</main>');
  if (type === 'info' || type === 'directory' || type==='error') html = html.replace(/<script type="module"[^>]*><\/script>/, '');
  writeFile(documentPath(address), html);
}

const staticFiles = new Set(['/theme.js','/published.css','/_headers','/favicon.png',shareCard]);
for (const route of routes) {
  staticFiles.add('/data'+route+'.json');
  const archive = datasets.get(route).source.archivedPdf;
  if (archive) {
    if (!/^\/sources\/[a-z0-9/-]+\.pdf$/i.test(archive)) throw Error('Invalid public source PDF: '+archive);
    staticFiles.add(archive);
  }
}
for (const {id} of PICKER_UNIVERSITIES) {
  const mark = '/university-marks/'+id+'-monochrome.svg';
  if (fs.existsSync('public'+mark)) staticFiles.add(mark);
}
for (const file of staticFiles) writeFile(file.slice(1),fs.readFileSync('public'+file));

const directory = [];
const branchPickerRoutes = new Set();
for (const {id, label} of PICKER_UNIVERSITIES) {
  const catalogue = catalogues[id];
  writeFile('data/'+id+'/index.json',JSON.stringify(catalogue));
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
    const links = entries.map(entry=>{
      const data = datasets.get(entry.path);
      const identity = timetableIdentity(data);
      return '<li>'+link(entry.path+'/',label+' S'+semester+' '+data.branch.label+' · '+identity.context)+'</li>';
    });
    return '<details id="'+id+'-s'+semester+'"><summary>'+label+' Semester '+semester+'</summary><ul>'+links.join('')+'</ul></details>';
  });
  directory.push('<section id="' + id + '"><h2>' + escape(label) + '</h2>' + groups.join('') + '</section>');
}

const footer = '<footer><nav class="published-links" aria-label="Site information">' +
  homeLinks.map(([label, href, external]) => external
    ? '<a href="' + escape(href) + '" target="_blank" rel="noopener noreferrer" aria-label="' +
      escape(label + ' (opens in new tab)') + '">' + escape(label) + ' ' +
      '<svg aria-hidden="true" width=".85em" height=".85em" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h5v5m0-5L7 9m6 0v4H3V3h4"/></svg></a>'
    : link(href, label)).join('') + '</nav></footer>';
renderPage('/', 'landing', 'ExamWhen? | KTU and VTU Exam Timetables',
  'Find KTU and VTU B.Tech exam timetables by semester, branch and scheme. View subject codes, dates, IST sessions and live countdowns.',
  '<h1>ExamWhen?</h1><p>Exam timetables for '+escape(universityNames)+'.</p>'+footer,'WebSite');

function siteInfo(address, title, description, content) {
  renderPage(address, 'info', title + ' · ExamWhen?', description,
    '<nav aria-label="Site navigation">' + link('/', 'ExamWhen? home') + '</nav><h1>' + escape(title) + '</h1>' + content);
}

siteInfo('/about/', 'About ExamWhen?', 'An independent exam timetable tool for students.',
  '<p>ExamWhen? is an independent project that helps students find exam timetables, see how long they have until the next paper, and plan study days.</p>' +
  '<p>Coverage includes APJ Abdul Kalam Technological University (KTU) and Visvesvaraya Technological University (VTU). ExamWhen? is independent of both universities.</p>'+
  '<p>Detailed listings come from university exam PDFs. Where a university publishes dates by slot, verified curriculum tables link those slots to papers. Those pages are labelled slot-based until a detailed timetable is available. Revisions are reviewed against university notices and applied to the same timetable URL when the exam identity stays the same.</p>'+
  '<p>Check your hall ticket and official notices before an exam. '+link(reportPath,'Report an issue')+' if you find a discrepancy, or '+link('/timetables/','browse all timetables')+'.</p>');

siteInfo('/privacy/', 'Privacy', 'How ExamWhen? handles browser preferences and issue reports.',
  '<p>ExamWhen? stores theme and elective preferences in this browser’s local storage. Papers you hide return when you refresh the page. Clear this site’s data in your browser to remove saved preferences.</p>' +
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

renderPage('/404.html','error','Page not found | ExamWhen?','The requested ExamWhen? page is unavailable.',
  '<h1>Page not found</h1><p>Find a published exam timetable or start a new search.</p>'+
  '<nav class="published-links" aria-label="Timetable navigation">'+link('/','ExamWhen? home')+link('/timetables/','All timetables')+'</nav>');

for (const route of routes) {
  const data = datasets.get(route);
  const universityId = data.universityId || 'ktu';
  const mapped = isSlotBased(data);
  const {title,description,heading,context} = timetableIdentity(data);
  const publication = officialDate(data);
  const verified = verifiedOn(data);
  const currentCycle = currentCycles[universityId];
  const archived = currentCycle && timetableScope(data).cycle!==currentCycle;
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
  const siblingDir = '/timetables/#'+universityId+'-s'+data.semester;
  renderPage(route + '/', 'timetable', title, description,
    '<nav class="published-crumbs" aria-label="Timetable path"' + (hasBranchPicker ? ' data-branch-picker' : '') +
    '><ol>' + trail.map(({label,step},index)=>'<li>' + (index ? '<span aria-hidden="true">›</span>' : '') +
      (index===trail.length-1 ? '<span aria-current="page">' + escape(label) + '</span>' : link(pickerUrl(step),label)) +
      '</li>').join('') + '</ol></nav>' +
    '<nav class="published-links" aria-label="Timetable navigation">' +
    (data.registeredPapersPath ? link(data.registeredPapersPath+'/', 'View all hall-ticket papers') : '') +
    link(siblingDir,'Other S'+data.semester+' timetables') + link(reportUrl(route), 'Report an issue') + '</nav>' +
    '<h1>' + escape(heading) + '</h1><p'+(archived ? ' data-archived-cycle' : '')+'>' + escape(context)+(archived ? ' · Archived cycle' : '')+'</p>'+
    '<p>' + (mapped ? '<strong>Slot-based timetable</strong> · ' + escape(slotBasedNotice) : 'Based on the university’s detailed timetable.') +
    (publication ? ' '+escape(publication.label)+' '+dateTime(publication.value)+'.' : '')+
    (verified ? ' Last verified '+dateTime(verified)+'.' : '')+'</p>' +
    (data.coverageNote ? '<p>' + escape(data.coverageNote) + '</p>' : '') +
    '<p class="published-note">This is the published listing. Personal filters and the live countdown require the interactive view.</p>' +
    '<p class="published-links">' + sources.join('') + '</p>' +
    '<section class="published-table" aria-label="Published exams" tabindex="0"><table><caption>Published exam schedule</caption>' +
    '<thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Session (IST)</th></tr></thead><tbody>' +
    exams.join('') + '</tbody></table></section>','WebPage');
}

writeFile('robots.txt','User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n'+(site ? '\nSitemap: '+site+'/sitemap.xml\n' : ''));
if (site) {
  writeFile('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    [...indexable].map(address=>'<url><loc>' + escape(site+address) + '</loc></url>').join('') + '</urlset>\n');
  verifySite(site);
}
