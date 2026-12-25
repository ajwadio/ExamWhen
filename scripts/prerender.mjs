import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {BRANCHES, PICKER_UNIVERSITIES, examModeLabels, universityNames, pickerUrl, timetableScope, timetableBreadcrumbs} from '../selection.mjs';
import {examDateTime, parseRoute, validateTimetable, isSlotBased, slotBasedNotice, choiceCaveats, activeNoticeCount, timetableIdentity, officialDate, verifiedOn, allTimetableRows, scheduleCompletion, formatExamDate} from '../timetable-data.mjs';
import {isPublishedVtu} from '../vtu-picker.mjs';
import {reportEndpoint, reportSubject, reportMessageLimit, reportPrivacyNote, reportUrl, reportPath} from '../report.mjs';
import ktu from '../public/data/ktu/index.json' with {type:'json'};
import ktuCycles from '../public/data/ktu/cycles.json' with {type:'json'};
import annaUniversity from '../public/data/anna-university/index.json' with {type:'json'};
import vtu from '../public/data/vtu/index.json' with {type:'json'};
import vtuCycles from '../public/data/vtu/cycles.json' with {type:'json'};
import {buildTarget} from './site-origin.mjs';
import {verifySite} from './verify-site.mjs';
import {examwhenTheme} from '../examwhen.js';
import {timetableTheme} from '../timetable.js';

const {site,preview} = buildTarget(process.env,process.argv.includes('--production'));
const shellTokens = ['--color-background-body','--color-background-surface','--color-background-muted','--color-background-gray','--color-text-primary','--color-text-secondary',
  '--color-text-accent','--color-text-gray','--color-border','--color-overlay-hover','--color-overlay-pressed','--radius-element','--radius-container','--font-family-body'];
const themeRule = (selector, theme) => `${selector}{${shellTokens.map(key=>key+':'+theme.tokens[key]).join(';')}}`;
const publishedStyles = fs.readFileSync('public/published.css','utf8')+'\n'+[
  themeRule(':root[data-shell="support"]:not([data-astryx-theme])',examwhenTheme),
  themeRule(':root[data-shell="timetable"]:not([data-astryx-theme]),.site-header',timetableTheme),
].join('\n');
const themeScript = fs.readFileSync('public/theme.js');
const version = content => createHash('sha256').update(content).digest('hex').slice(0,16);
const template = fs.readFileSync('dist/index.html', 'utf8')
  .replace('href="/published.css"', 'href="/published.css?v='+version(publishedStyles)+'"')
  .replace('src="/theme.js"', 'src="/theme.js?v='+version(themeScript)+'"');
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
const buildNow = Date.now();
const routeStatus = new Map(routes.map(route=>[route,scheduleCompletion(allTimetableRows(datasets.get(route)),buildNow)]));
const completedUniversities = PICKER_UNIVERSITIES.filter(({id})=>catalogues[id].length && catalogues[id].every(entry=>routeStatus.get(entry.path).completed)).map(({id})=>id);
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
    (preview || !isPublic ? '<meta name="robots" content="noindex">' : '');
  if (!template.includes('<main id="published"')) throw Error('Missing fallback mount point');
  let html = template.replace(/<meta name="description"[^>]*>\s*<title>[^<]*<\/title>/, () => metadata)
    .replace(/<main id="published"[\s\S]*?<\/main>/, () =>
      '<main id="published" class="published" data-page="' + type + '"' +
      (type==='landing' && completedUniversities.length ? ' data-completed-universities="' + escape(completedUniversities.join(' ')) + '"' : '') +
      (type==='timetable' && routeStatus.get(address.replace(/\/$/,''))?.completed ? ' data-completed' : '') +
      '>' + body + '</main>');
  if (type !== 'landing') {
    const timetable = type === 'timetable';
    html = html.replace('<html lang="en">','<html lang="en" data-shell="'+(timetable ? 'timetable' : 'support')+'">')
      .replace(/<button id="published-theme-toggle"[\s\S]*?<\/button>/, toggle =>
        '<header class="site-header"><div class="site-header-inner">'+
        '<a class="site-wordmark" href="/" aria-label="ExamWhen? home">ExamWhen<em>?</em></a>'+
        '<div class="site-header-actions">'+(timetable ? '<span id="timetable-share-slot"></span>' : '')+
        toggle.replace(' theme-toggle--floating','')+'</div></div></header>');
    if (timetable) {
      html = html.replace('<a href="/report/">Report an issue</a>',
        '<a href="'+escape(reportUrl(address.replace(/\/$/,'')))+'">Report an issue</a>');
    }
  }
  if (type === 'info' || type === 'directory' || type==='error') html = html.replace(/<script type="module"[^>]*><\/script>/, '');
  writeFile(documentPath(address), html);
}

const staticFiles = new Set(['/_headers','/favicon.png',shareCard]);
for (const route of routes) {
  staticFiles.add('/data'+route+'.json');
  const data = datasets.get(route);
  for (const candidate of [data.source.archivedPdf, data.source.noticeUrl, ...(data.unresolved || []).map(row => row.noticeUrl)]) {
    if (candidate?.startsWith('/sources/')) {
      if (!/^\/sources\/[a-z0-9/-]+\.pdf$/i.test(candidate)) throw Error('Invalid public source PDF: '+candidate);
      staticFiles.add(candidate);
    }
  }
}
for (const {id} of PICKER_UNIVERSITIES) {
  const mark = '/university-marks/'+id+'-monochrome.svg';
  if (fs.existsSync('public'+mark)) staticFiles.add(mark);
}
for (const file of staticFiles) writeFile(file.slice(1),fs.readFileSync('public'+file));
writeFile('published.css',publishedStyles);
writeFile('theme.js',themeScript);

function universityName({id,label,name}, heading = false) {
  const tag = heading ? 'h2' : 'strong';
  return '<span class="university-emblem" aria-hidden="true" style="--university-mark:url(/university-marks/'+escape(id)+'-monochrome.svg)"></span>'+
    '<'+tag+'>'+escape(label)+'</'+tag+'><span class="university-full-name">'+escape(name || label)+'</span>';
}

function directorySemester(id, semester, entries) {
  const calendars = Object.groupBy(entries, ({path})=>{
    const data = datasets.get(path);
    return JSON.stringify([data.scheme,timetableScope(data).mode,data.cycle.id]);
  });
  const groups = Object.values(calendars).map(entries=>{
    const data = datasets.get(entries[0].path);
    const firstExam = entries.flatMap(({path})=>allTimetableRows(datasets.get(path)).map(exam=>exam.date)).sort()[0] || '';
    const completed = entries.every(({path})=>routeStatus.get(path).completed);
    return {entries,data,firstExam,mode:timetableScope(data).mode,completed};
  }).sort((a,b)=>Number(a.completed)-Number(b.completed) ||
    b.data.scheme.localeCompare(a.data.scheme,'en',{numeric:true}) ||
    Number(b.mode==='regular')-Number(a.mode==='regular') ||
    a.firstExam.localeCompare(b.firstExam) || a.data.cycle.id.localeCompare(b.data.cycle.id));
  const allCompleted = groups.length > 0 && groups.every(group=>group.completed);
  const content = groups.map(({entries,data,mode,completed})=>{
    const type = id==='vtu' && mode==='arrear' ? 'Backlogs' : examModeLabels[mode] || 'Exams';
    const scheme = data.curriculumLabel ? data.curriculumLabel+' '+data.scheme : data.scheme+' Scheme';
    const links = entries.toSorted((a,b)=>{
      const branchOrder = entry => BRANCHES.indexOf(entry.branch.toUpperCase())+1 || BRANCHES.length+1;
      return branchOrder(a)-branchOrder(b) || a.branch.localeCompare(b.branch);
    }).map(({path})=>{
      const {label,name} = datasets.get(path).branch;
      const done = routeStatus.get(path).completed;
      const aria = [label!==name && label+' · '+name, done && 'Completed'].filter(Boolean).join(' · ');
      return '<li><a href="'+escape(path)+'/"'+(done ? ' data-completed' : '')+(aria ? ' aria-label="'+escape(aria)+'"' : '')+
        '>'+escape(label)+'</a></li>';
    });
    return '<section class="directory-group"'+(completed ? ' data-completed' : '')+'><h3>'+escape(scheme)+'<span>'+escape(data.cycle.label)+'</span></h3>'+
      '<p>'+escape(type)+(completed && !allCompleted ? ' <span class="status-tag">Completed</span>' : '')+'</p><ul class="directory-branches">'+links.join('')+'</ul></section>';
  });
  return '<details id="'+id+'-s'+semester+'" name="'+id+'-semesters"'+(allCompleted ? ' data-completed' : '')+'><summary><span>Semester '+semester+
    (allCompleted ? ' <span class="status-tag">Completed</span>' : '')+'</span><span class="directory-count">'+entries.length+' '+(entries.length===1 ? 'timetable' : 'timetables')+
    '</span></summary>'+content.join('')+'</details>';
}

const directory = [];
const branchPickerRoutes = new Set();
for (const university of PICKER_UNIVERSITIES) {
  const {id} = university;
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
  const byCycleMode = Object.groupBy(catalogue, entry=>{
    const {cycle,mode} = timetableScope(datasets.get(entry.path));
    return JSON.stringify([cycle,mode,entry.semester]);
  });
  const completedSemesters = {};
  for (const entries of Object.values(byCycleMode)) {
    if (!entries.every(entry=>routeStatus.get(entry.path).completed)) continue;
    const {cycle,mode,semester} = timetableScope(datasets.get(entries[0].path));
    if (cycle === currentCycles[id]) (completedSemesters[mode] ||= []).push(semester);
  }
  for (const list of Object.values(completedSemesters)) list.sort((a,b)=>a-b);
  const picker = {defaultCycle:cycles.has(currentCycles[id]) ? currentCycles[id] : null,
    completed:catalogue.length>0 && catalogue.every(entry=>routeStatus.get(entry.path).completed),
    completedSemesters,
    cycles:[...cycles.values()].map(cycle=>({...cycle,modes:Object.fromEntries(
      Object.entries(cycle.modes).map(([mode,available])=>[mode,[...available].sort((a,b)=>a-b)]))}))};
  writeFile('data/' + id + '/picker.json', JSON.stringify(picker));
  const groups = semesters.map(semester => {
    const entries = catalogue.filter(entry=>entry.semester===semester);
    const compact = entries.map(entry => {
      const data = datasets.get(entry.path);
      const {cycle, mode} = timetableScope(data);
      const {completed} = routeStatus.get(entry.path);
      return {branch:entry.branch,path:entry.path,label:entry.label,
        branchLabel:entry.branchLabel || data.branch.label,branchName:data.branch.name,curriculum:data.scheme,cycle,mode,
        ...(completed && {completed:true})};
    });
    const byBranch = Object.groupBy(compact, ({cycle,mode,branch,curriculum})=>
      [cycle,mode,branch,id==='ktu' ? curriculum : ''].join('/'));
    for (const group of Object.values(byBranch)) {
      if (group.length>1) for (const {path} of group) branchPickerRoutes.add(path);
    }
    writeFile('data/' + id + '/s' + semester + '/picker.json', JSON.stringify(compact));
    return directorySemester(id,semester,entries);
  });
  if (groups.length) directory.push('<section id="'+id+'" class="directory-university"><div class="university-identity">'+
    universityName(university,true)+'</div><div class="directory-semesters">'+groups.join('')+'</div></section>');
}

renderPage('/', 'landing', 'ExamWhen? | KTU and VTU Exam Timetables',
  'Find KTU and VTU B.Tech exam timetables by semester, branch and scheme. View subject codes, dates, IST sessions and live countdowns.',
  '<h1>ExamWhen?</h1><p>Exam timetables for '+escape(universityNames)+'.</p>','WebSite');

function siteInfo(address, title, description, content) {
  renderPage(address, 'info', title + ' · ExamWhen?', description,
    '<h1>' + escape(title) + '</h1>' + content);
}

siteInfo('/about/', 'About ExamWhen?', 'An independent exam timetable tool for students.',
  '<p class="support-lead">Exam timetables, made simpler.</p>'+
  '<p>ExamWhen? helps students find their exam timetables, see how long they have until their next paper, and plan preparation days.</p>'+
  '<section class="support-section"><h2>Supported universities</h2><ul class="about-universities">'+
  PICKER_UNIVERSITIES.filter(({id})=>catalogues[id].length).map(university=>'<li><a class="university-identity" href="'+
    escape(pickerUrl({university:university.id}))+'">'+universityName(university)+'</a></li>').join('')+'</ul></section>'+
  '<section class="support-section"><h2>Where the timetables come from</h2>'+
  '<p>Detailed listings come from official university exam PDFs. When a university publishes dates by slot, we use verified curriculum tables to map those slots to papers. These schedules are labelled slot-based until a detailed timetable is available.</p>'+
  '<p>Revisions are checked against university notices. When a revision covers the same examination, its timetable keeps the same link.</p></section>'+
  '<section class="support-section"><h2>Before your exam</h2>'+
  '<p>ExamWhen? is independent of the universities it covers. Check your hall ticket and official university notices before an exam.</p></section>'+
  '<section class="support-section"><h2>Found something incorrect?</h2><p>'+link(reportPath,'Report an issue')+' to help us correct it.</p></section>');

siteInfo('/privacy/', 'Privacy', 'How ExamWhen? handles browser preferences and issue reports.',
  '<p class="support-lead">How ExamWhen? handles your information.</p>'+
  '<section class="support-section"><h2>Browser preferences</h2><p>Theme and elective preferences are saved in this browser. Papers you hide return when you refresh the page. Clear this site’s data in your browser to remove saved preferences.</p></section>'+
  '<section class="support-section"><h2>Accounts and website usage</h2><p>ExamWhen? does not require an account and does not currently load client-side analytics scripts. The site is hosted on Cloudflare Workers Static Assets, which may process standard request data.</p></section>'+
  '<section class="support-section"><h2>Issue reports</h2><p>If you send an issue report, you voluntarily share your email address and description through Formspree. Reports opened from a timetable may also include published timetable details. The maintainer uses reports to investigate problems and respond when appropriate. See '+
  link('https://formspree.io/legal/privacy-policy/', 'Formspree’s Privacy Policy') + '.</p></section>'+
  '<section class="support-section"><h2>External websites</h2><p>University source links and other external websites are subject to their own privacy practices.</p></section>');

renderPage(reportPath, 'report', 'Report an issue · ExamWhen?', 'Report a wrong exam date, missing subject, broken link, or bug.',
  '<h1>Report an issue</h1><p class="support-lead">Something wrong? Let me know.</p>' +
  '<form action="' + escape(reportEndpoint) + '" method="POST">' +
  '<label for="published-report-email">Your email<input id="published-report-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>' +
  '<label for="published-report-message">What&#39;s the issue?<textarea id="published-report-message" name="message" rows="6" maxlength="' + reportMessageLimit +
  '" placeholder="Tell me what went wrong..." required></textarea></label>' +
  '<input name="subject" type="hidden" value="' + escape(reportSubject) + '">' +
  '<input name="_gotcha" type="text" hidden tabindex="-1" autocomplete="off">' +
  '<button type="submit">Submit report</button></form><p>' + escape(reportPrivacyNote) + ' ' + link('/privacy/', 'Privacy') + '</p>');

renderPage('/timetables/', 'directory', 'Published Exam Timetables · ExamWhen?',
  'Browse verified published examination timetables for ' + universityNames + '.',
  '<h1>Timetable directory</h1><p class="support-lead">Browse published examination timetables.</p>'+directory.join(''));

renderPage('/404.html','error','Page not found | ExamWhen?','The requested ExamWhen? page is unavailable.',
  '<h1>Page not found</h1><p class="support-lead">This page may have moved, or the timetable may be unavailable.</p>'+
  '<p class="error-actions"><a class="support-button" href="/">Back to homepage</a>'+link('/timetables/','Browse timetable directory')+'</p>');

for (const route of routes) {
  const data = datasets.get(route);
  const universityId = data.universityId || 'ktu';
  const mapped = isSlotBased(data);
  const {title,description,metaLine,universityLabel} = timetableIdentity(data);
  const publication = officialDate(data);
  const verified = verifiedOn(data);
  const noticeCount = activeNoticeCount(data);
  const currentCycle = currentCycles[universityId];
  const archived = currentCycle && timetableScope(data).cycle!==currentCycle;
  const rows = [...data.exams, ...data.choiceGroups.flatMap(group=>group.options.map(row=>({...row,elective:group.label}))),
    ...(data.unresolved || []).filter(row=>row.date || row.status==='postponed')]
    .sort((a,b)=>Number(b.status==='postponed')-Number(a.status==='postponed') || (a.date||'9999-99-99').localeCompare(b.date||'9999-99-99'));
  const exams = rows.map(row => row.status==='postponed'
    ? '<tr><td>Postponed<br>Revised date TBA</td><th scope="row">' +
      escape([row.pattern||row.code,row.label||row.name,row.slot && 'Slot '+row.slot].filter(Boolean).join(' · ')) +
      (row.originalDate ? ' — Originally ' + dateTime(row.originalDate,formatExamDate(row.originalDate)) : ' — Postponed · revised date TBA') +
      (row.noticeNumber ? ' · ' + (row.noticeUrl ? link(row.noticeUrl, row.noticeNumber + (row.noticeDate ? ' (' + formatExamDate(row.noticeDate) + ')' : '')) : escape(row.noticeNumber + (row.noticeDate ? ' (' + formatExamDate(row.noticeDate) + ')' : ''))) : '') +
      '</th><td>' + escape(row.originalStartTime && row.originalEndTime ? row.originalStartTime+'–'+row.originalEndTime+' · Date TBA' : 'TBA') + '</td></tr>'
    : '<tr><td>' + dateTime(row.date) + '</td><th scope="row">' +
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
  const pdf = data.source.archivedPdf || data.source.url;
  const primaryLabel = mapped ? 'Official exam calendar' : data.source.archivedPdf ? 'Source PDF (archived copy)' : 'Source PDF';
  const primaryHref = mapped ? data.source.archivedPdf : pdf;
  const timingSource = data.source.sessionTiming?.manual || data.source.sessionTiming?.source;
  const secondarySources = [
    !mapped && data.source.noticeUrl && link(data.source.noticeUrl,'Official notice'),
    mapped && link(data.curriculumSource.url+'#page='+data.curriculumSource.page,'Curriculum'),
    timingSource && link(timingSource.url+'#page='+timingSource.page,'Session timing rules'),
    !mapped && data.curriculumSource && data.choiceGroups.some(group=>group.kind==='open-elective') && link(data.curriculumSource,'Elective curriculum'),
    ...(data.universityId === 'anna-university' ? (data.source.history || []).map(entry =>
      link(entry.url, entry.kind === 'addition' ? 'Official addition' : 'Official amendment')) : []),
  ].filter(Boolean);
  const hasBranchPicker = branchPickerRoutes.has(route);
  const trail = timetableBreadcrumbs(data,hasBranchPicker);
  const status = routeStatus.get(route);
  const completedNotice = status.completed ? '<section class="completed-notice" aria-label="Examination status"><p><strong>Completed</strong> — last exam held on '+
    dateTime(status.lastDate,formatExamDate(status.lastDate))+'.</p><p>'+
    link(pickerUrl({university:universityId}),'Browse '+universityLabel+' timetables')+'</p></section>' : '';
  const sourceMeta = [
    mapped ? '<strong>Slot-based timetable</strong> · '+escape(slotBasedNotice) : 'Detailed timetable',
    publication && escape(publication.label)+' '+dateTime(publication.value),
    verified && 'Last verified '+dateTime(verified),
  ].filter(Boolean).join(' · ');
  const noticeBadge = noticeCount > 0 ? ' <span class="source-notice-count">'+noticeCount+' '+(noticeCount===1?'notice':'notices')+'</span>' : '';
  const notesText = data.coverageNote ? escape(data.coverageNote)
    : 'Check official '+escape(universityLabel)+' notices and your hall ticket before reporting to the exam hall.';
  const caveatsHtml = choiceCaveats(data).map(note=>'<p>'+escape(note)+'</p>').join('');
  const externalSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>';
  renderPage(route + '/', 'timetable', title, description,
    '<nav class="published-crumbs" aria-label="Timetable path"' + (hasBranchPicker ? ' data-branch-picker' : '') +
    '><ol>' + trail.map(({label,step},index)=>'<li>' + (index ? '<span aria-hidden="true">›</span>' : '') +
      (index===trail.length-1 ? '<span aria-current="page">' + escape(label) + '</span>' : link(pickerUrl(step),label)) +
      '</li>').join('') + '</ol></nav>' +
    '<h1>' + escape(data.branch.name) + '</h1>' +
    '<p class="published-meta"'+(archived ? ' data-archived-cycle' : '')+'>' + escape(metaLine)+(archived ? ' · Archived' : '')+
    (data.institutionScope==='affiliated-colleges' ? ' · Affiliated non-autonomous colleges' : '')+'</p>' +
    '<details class="source-details"><summary><span>Details &amp; notes'+noticeBadge+'</span></summary>' +
    '<div class="source-details-panel">' +
    '<p>'+sourceMeta+'</p>' +
    (secondarySources.length ? '<p class="published-links">'+secondarySources.join(' · ')+'</p>' : '') +
    '<p>'+notesText+'</p>' +
    caveatsHtml +
    (data.registeredPapersPath ? '<p>'+link(data.registeredPapersPath+'/','View all hall-ticket papers')+'</p>' : '') +
    '</div></details>' +
    completedNotice +
    '<p class="published-note">This is the published listing. Personal filters and the live countdown require the interactive view.</p>' +
    '<section class="published-table" aria-label="Published exams" tabindex="0"><table><caption>Published exam schedule</caption>' +
    '<thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Session (IST)</th></tr></thead><tbody>' +
    exams.join('') + '</tbody></table></section>' +
    (pdf ? '<p class="source-footer"><a class="source-button" href="'+escape(primaryHref)+'">'+externalSvg+'<span>'+escape(primaryLabel)+'</span></a></p>' : ''),'WebPage');
}

writeFile('robots.txt','User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n'+(site ? '\nSitemap: '+site+'/sitemap.xml\n' : ''));
if (site) {
  writeFile('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    [...indexable].map(address=>'<url><loc>' + escape(site+address) + '</loc></url>').join('') + '</urlset>\n');
  verifySite(site);
}
