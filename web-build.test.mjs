import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {PICKER_UNIVERSITIES, UNIVERSITIES, universityNames, pickerUrl, pickerContext, semesterPickerContext, timetableScope, pickerBreadcrumbs, timetableBreadcrumbs, applicableSchedules} from './selection.mjs';
import {dateKey, examDateTime, nextExam, allTimetableRows, scheduleCompletion, formatExamDate} from './timetable-data.mjs';
import {vtuPickerContext} from './vtu-picker.mjs';
import {reportUrl, reportContext, sendReport} from './report.mjs';
import {buildTarget, siteOrigin} from './scripts/site-origin.mjs';
import {isMobileOrWebView, isRestrictedWebView, pdfFilename} from './print-pdf.mjs';
import {posterDateSpan, posterDensity, posterTitleTier, buildQrPath} from './poster-utils.mjs';
import {createSinglePageA4Pdf} from './poster-canvas.mjs';

const file = name => fs.readFileSync('dist/' + name, 'utf8');
const json = name => JSON.parse(file(name));
const home = file('index.html');
const directory = file('timetables/index.html');
const stylesheetVersion = createHash('sha256').update(file('published.css')).digest('hex').slice(0,16);
const stylesheetLink = '<link rel="stylesheet" href="/published.css?v='+stylesheetVersion+'">';
const themeVersion = createHash('sha256').update(file('theme.js')).digest('hex').slice(0,16);
function checkThemeBootstrap(html) {
  const script = html.indexOf('<script src="/theme.js?v='+themeVersion+'"></script>');
  assert.ok(script > 0 && script < html.indexOf(stylesheetLink), 'The versioned CSS must load after the theme preference');
  assert.equal((html.match(/id="published-theme-toggle"/g) || []).length, 1);
  assert.match(html, /id="published-theme-toggle"[^>]+type="button" hidden>/);
}
checkThemeBootstrap(home);
for (const page of ['about','privacy','timetables']) {
  if (!fs.existsSync('dist/' + page + '/index.html')) continue;
  const html = file(page + '/index.html');
  checkThemeBootstrap(html);
  assert.doesNotMatch(html, /<script type="module"/, 'Static pages should only load the theme bootstrap');
}
for (const name of fs.readdirSync('dist',{recursive:true}).filter(name=>name.endsWith('.html'))) {
  const html = file(name);
  assert.ok(html.includes(stylesheetLink),name);
  const headers = [...html.matchAll(/<header class="site-header">([\s\S]*?)<\/header>/g)];
  assert.equal(headers.length,name==='index.html' ? 0 : 1,name);
  if (headers.length) {
    const header = headers[0][1];
    assert.match(header,/<a class="site-wordmark" href="\/" aria-label="ExamWhen\? home">ExamWhen<em>\?<\/em><\/a>/);
    assert.match(header,/id="published-theme-toggle"/);
    assert.equal(header.includes('id="timetable-share-slot"'),html.includes('data-page="timetable"'),name);
    assert.doesNotMatch(header,/<h1\b|theme-toggle--floating/,name);
  }
  const footers = [...html.matchAll(/<footer\b[^>]*>([\s\S]*?)<\/footer>/g)];
  assert.equal(footers.length,1,name);
  const expectedReport = html.includes('data-page="timetable"') ? reportUrl('/'+name.replaceAll('\\','/').slice(0,-'index.html'.length)) : '/report/';
  assert.deepEqual([...footers[0][1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([,href,label])=>[href,label]),[
    ['/about/','About'],
    ['/timetables/','Timetable directory'],
    [expectedReport,'Report an issue'],
    ['/privacy/','Privacy'],
  ],name);
  assert.doesNotMatch(footers[0][1],/github/i,name);
}
assert.ok(fs.existsSync('dist/theme.js'));
assert.match(home, /KTU and VTU/);
assert.match(home, /<a href="\/timetables\/">/);
assert.match(directory, /data-page="directory"/);
assert.match(directory, /<h1>Timetable directory<\/h1>/);
assert.ok(directory.includes(universityNames));
const report = file('report/index.html');
checkThemeBootstrap(report);
assert.match(home, /href="\/report\/">Report an issue<\/a>/);
assert.match(report, /<form action="https:\/\/formspree\.io\/f\/mjywqepl" method="POST">/);
assert.match(report, /<input id="published-report-email" name="email" type="email" autocomplete="email"[^>]+ required>/);
assert.match(report, /<textarea id="published-report-message" name="message"[^>]+maxlength="4000"[^>]+ required>/);
assert.match(file('privacy/index.html'), /href="https:\/\/formspree\.io\/legal\/privacy-policy\/"/);
for (const {id,label,enabled} of UNIVERSITIES) {
  if (enabled!==false) continue;
  assert.ok(!directory.includes(label));
  assert.ok(!fs.existsSync('dist/' + id));
  assert.ok(!fs.existsSync('dist/data/' + id));
  assert.ok(fs.existsSync('public/data/' + id + '/index.json'));
}

for (const {id} of PICKER_UNIVERSITIES) {
  const index = json('data/' + id + '/index.json');
  const semesters = [...new Set(index.map(entry=>entry.semester))].sort((a,b)=>a-b);
  const metadata = json('data/' + id + '/picker.json');
  assert.equal(Boolean(metadata.completed),index.length>0 && index.every(entry=>scheduleCompletion(allTimetableRows(json('data'+entry.path+'.json'))).completed),id);
  const homeCompleted = new Set((home.match(/data-completed-universities="([^"]*)"/)?.[1] || '').split(/\s+/).filter(Boolean));
  assert.equal(homeCompleted.has(id),Boolean(metadata.completed),id);
  const context = pickerContext(metadata);
  if (id==='ktu') {
    const current = semesterPickerContext(metadata,{},'supplementary','Supply Exams');
    assert.equal(current.mode,'regular');
    assert.deepEqual(current.displaySemesters,[1,2,3,4,5,6,7,8]);
    assert.deepEqual(current.semesters,[1,3,5,7]);
    assert.equal(current.examTypes[1].disabled,false);
    const supply = semesterPickerContext(metadata,{mode:'supplementary'},'supplementary','Supply Exams');
    assert.deepEqual(supply.displaySemesters,[1,2,3,4,5,6,7,8]);
    assert.deepEqual(supply.semesters,[1,2,3,4,5,6,7]);
    const fixture = {cycles:[{id:'fixture',modes:{regular:[],supplementary:[2,4]}}]};
    const supplyOnly = semesterPickerContext(fixture,{},'supplementary','Supply Exams');
    assert.equal(supplyOnly.mode,'supplementary');
    assert.equal(supplyOnly.examTypes[0].disabled,true);
    assert.deepEqual(supplyOnly.semesters,[2,4]);
    delete fixture.cycles[0].modes.supplementary;
    const pending = semesterPickerContext(fixture,{},'supplementary','Supply Exams');
    assert.equal(pending.mode,null);
    assert.ok(pending.examTypes.every(option=>option.disabled));
  }
  if (id==='vtu') {
    const current = vtuPickerContext(metadata,{});
    assert.equal(current.mode,'regular');
    assert.deepEqual(current.displaySemesters,[1,2,3,4,5,6,7,8]);
    assert.deepEqual(current.semesters,[1,3,5,7]);
    assert.equal(current.examTypes.find(option=>option.value==='arrear').disabled,false);
    assert.deepEqual(vtuPickerContext(metadata,{mode:'arrear'}).semesters,[1,2,4,6]);
    const fixture = {cycles:[{id:'fixture',modes:{regular:[7],arrear:[4,6]}}]};
    assert.deepEqual(vtuPickerContext(fixture,{mode:'arrear'}).semesters,[4,6]);
    const regularOnly = {cycles:[{id:'fixture',modes:{regular:[7]}}]};
    assert.equal(vtuPickerContext(regularOnly,{mode:'arrear'}).mode,'regular');
  }
  if (id==='anna-university') {
    assert.equal(context.cycle.id,'nov-dec-2026');
    assert.equal(context.mode,'regular');
    assert.deepEqual(context.semesters,[1,3,5,7]);
    assert.deepEqual(pickerContext(metadata,{mode:'registered-papers'}).semesters,[1,2,3,4,5,6,7,8]);
  }
  for (const semester of semesters) {
    const picker = json('data/' + id + '/s' + semester + '/picker.json');
    const disclosure = new RegExp('<details id="'+id+'-s'+semester+'" name="'+id+'-semesters"(?: data-completed)?>([\\s\\S]*?)</details>').exec(directory)?.[1];
    assert.ok(disclosure?.includes(picker.length+' '+(picker.length===1?'timetable':'timetables')+'</span>'));
    assert.deepEqual([...disclosure.matchAll(/<a href="([^"]+)"/g)].map(([,href])=>href).sort(),
      picker.map(({path})=>path+'/').sort());
    assert.deepEqual(picker.map(entry=>entry.path), index.filter(entry=>entry.semester===semester).map(entry=>entry.path));
    const groupStates = [...disclosure.matchAll(/<section class="directory-group"( data-completed)?>/g)].map(([,done])=>Boolean(done));
    assert.deepEqual(groupStates,[...groupStates].sort((a,b)=>Number(a)-Number(b)),'Active directory groups must precede completed ones');
    const summaryDone = disclosure.includes('<summary><span>Semester '+semester+' <span class="status-tag">Completed</span></span>');
    const innerGroupTags = (disclosure.match(/<section class="directory-group"[^>]*>[\s\S]*?<span class="status-tag">Completed<\/span>/g) || []).length;
    if (summaryDone) assert.equal(innerGroupTags,0,'Completed semester should not repeat Completed tag on inner groups: '+id+'-s'+semester);
    for (const entry of picker) {
      const status = scheduleCompletion(allTimetableRows(json('data'+entry.path+'.json')));
      assert.equal(Boolean(entry.completed),status.completed,entry.path);
      const page = file(entry.path.slice(1)+'/index.html');
      assert.equal(page.includes('class="completed-notice"'),status.completed,entry.path);
      if (status.completed) {
        assert.ok(page.includes(formatExamDate(status.lastDate)),entry.path);
        assert.ok(page.includes('href="/?university='+id+'"'),entry.path);
        assert.ok(disclosure.includes('href="'+entry.path+'/" data-completed'),entry.path);
      }
    }
    if (id==='anna-university' && context.semesters.includes(semester)) {
      const regular = applicableSchedules(picker,context);
      assert.ok(regular.length>0 && regular.every(entry=>entry.curriculum===(semester<=3?'2025':'2021')));
      assert.equal(regular.filter(entry=>entry.branch==='cse').length,1);
      const registered = pickerContext(metadata,{mode:'registered-papers'});
      assert.ok(applicableSchedules(picker,registered).every(entry=>entry.mode==='registered-papers'));
    }
    for (const {path} of picker) {
      assert.ok(directory.includes('href="' + path + '/"'), 'Missing no-script link to ' + path);
      const html = file(path.slice(1) + '/index.html');
      checkThemeBootstrap(html);
      assert.match(html, /data-page="timetable"/);
      assert.match(html, /<caption>Published exam schedule<\/caption>/);
      assert.match(html, /<th scope="col">Session \(IST\)<\/th>/);
      const data = json('data' + path + '.json');
      if (data.source.documentKind==='slot-wise-calendar') {
        assert.match(html, /Slot-based timetable/);
        assert.match(html, /Official exam calendar/);
        assert.match(html, /Curriculum<\/a>/);
        assert.match(html, /Session timing rules/);
        for (const row of data.exams) {
          assert.ok(html.includes(row.code));
          assert.ok(html.includes('datetime="'+examDateTime(row.date,row.startTime)+'"'));
          assert.ok(html.includes('datetime="'+examDateTime(row.date,row.endTime)+'"'));
        }
      }
      assert.match(html, /<nav class="published-crumbs" aria-label="Timetable path"/);
      for (const item of timetableBreadcrumbs(data,false).slice(0,-1)) {
        assert.ok(html.includes('href="'+pickerUrl(item.step).replaceAll('&','&amp;')+'">'), 'Missing breadcrumb to '+item.label);
      }
      assert.match(html, /<span aria-current="page">/);
      assert.ok(html.includes('href="' + reportUrl(path) + '">Report an issue'), 'Missing contextual report link');
    }
  }
}
const supplyScope = {university:'ktu',cycle:'november-2026',mode:'supplementary',semester:7,branch:'it'};
const supplyTrail = pickerBreadcrumbs(supplyScope,'IT');
assert.deepEqual(supplyTrail.map(item=>item.label),['Home','KTU','S7','IT']);
assert.deepEqual(supplyTrail.slice(0,-1).map(item=>pickerUrl(item.step)),[
  '/',
  '/?university=ktu&cycle=november-2026&mode=supplementary',
  '/?university=ktu&semester=7&cycle=november-2026&mode=supplementary',
]);
const vtuTimetable = json('data/vtu/2022/s7/cse/2026-dec-2027-jan-regular.json');
const variantTrail = timetableBreadcrumbs(vtuTimetable,true);
assert.equal(variantTrail.at(-1).label,'Timetable');
assert.match(pickerUrl(variantTrail.at(-2).step), /branch=cse.*mode=regular/);
if (PICKER_UNIVERSITIES.some(({id})=>id==='anna-university')) {
  const anna = file('anna-university/affiliated/r2017/s3/agriculture-engineering-108/nov-dec-2026-registered-papers/index.html');
  assert.match(anna, /MF8491/);
  assert.match(anna, /<time datetime="2026-12-07">/);
  assert.match(anna, /Official addition/);
}
assert.equal(examDateTime('2026-12-07'), '2026-12-07');
assert.equal(examDateTime('2026-12-07','14:00'), '2026-12-07T14:00:00+05:30');
assert.equal(dateKey(Date.parse('2026-12-06T18:29:59Z')), '2026-12-06');
assert.equal(dateKey(Date.parse('2026-12-06T18:30:00Z')), '2026-12-07');
assert.equal(nextExam([{date:'2026-12-07'}],Date.parse('2026-12-07T18:30:00Z')), undefined);
assert.match(file('404.html'),/<meta name="robots" content="noindex">/);
assert.doesNotMatch(file('404.html'),/<script type="module"/);
assert.equal(siteOrigin(undefined),'');
assert.throws(()=>siteOrigin(undefined,true),/SITE_URL/);
assert.throws(()=>siteOrigin('https://examwhen.pages.dev'),/SITE_URL/);
assert.throws(()=>siteOrigin('https://examwhen.example.workers.dev'),/SITE_URL/);
assert.throws(()=>siteOrigin('https://examwhen.info/invalid'),/SITE_URL/);
const mainBuild = {WORKERS_CI:'1',WORKERS_CI_BRANCH:'main'};
assert.throws(()=>buildTarget(mainBuild),/SITE_URL/);
assert.throws(()=>buildTarget({...mainBuild,SITE_URL:'https://preview.example.workers.dev'}),/SITE_URL/);
assert.throws(()=>buildTarget({WORKERS_CI:'1'}),/WORKERS_CI_BRANCH/);
assert.deepEqual(buildTarget({...mainBuild,SITE_URL:'https://examwhen.info'}),{site:'https://examwhen.info',preview:false});
assert.deepEqual(buildTarget({...mainBuild,WORKERS_CI_BRANCH:'feature',SITE_URL:'https://examwhen.info'}),{site:'',preview:true});
const {site:origin,preview} = buildTarget(process.env);
if (origin) {
  assert.ok(home.includes('rel="canonical" href="' + origin + '/"'));
  const sitemap = file('sitemap.xml');
  assert.ok(sitemap.includes(origin + '/timetables/'));
  assert.ok(sitemap.includes(origin + '/vtu/2022/s7/cse/2026-dec-2027-jan-regular/'));
  assert.ok(sitemap.includes(origin + '/ktu/2024/s4/it/january-2027-supplementary/'));
} else {
  assert.ok(!fs.existsSync('dist/sitemap.xml'));
  assert.doesNotMatch(home,/<link rel="canonical"/);
  assert.doesNotMatch(file('robots.txt'),/^Sitemap:/m);
  if (preview) {
    for (const name of fs.readdirSync('dist',{recursive:true}).filter(name=>name.endsWith('.html'))) {
      const head = file(name).split('</head>')[0];
      assert.match(head,/<meta name="robots" content="noindex">/,name);
      assert.doesNotMatch(head,/<link rel="canonical"|property="og:url"|application\/ld\+json/,name);
    }
  }
}
const originalFetch = globalThis.fetch;
const form = new FormData();
form.set('email', 'student@example.com');
form.set('message', 'Please check this exam date.');
form.set('registration', 'ignored');
const ktuReportUrl = reportUrl('/ktu/2024/s5/it/');
let result = {next:'/thanks'};
let status = 200;
let posted;
try {
  globalThis.fetch = async (url, options) => {
    if (url === '/data/ktu/2024/s5/it.json') return Response.json(json(url.slice(1)));
    assert.equal(url, 'https://formspree.io/f/mjywqepl');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Accept, 'application/json');
    assert.equal(options.referrerPolicy, 'no-referrer');
    posted = Object.fromEntries(options.body);
    return Response.json(result, {status});
  };
  assert.deepEqual(await sendReport(form, ktuReportUrl.split('?')[1] + '&hall_ticket=ignored'), {sent:true});
  assert.deepEqual(posted, {email:'student@example.com', message:'Please check this exam date.', _gotcha:'',
    subject:'ExamWhen? — New issue report', university:'KTU', semester:'S5', branch:'Information Technology',
    scheme:'2024', exam_type:'Regular', exam_cycle:json('data/ktu/2024/s5/it.json').cycle.label, timetable_route:'/ktu/2024/s5/it'});
  assert.equal(reportUrl('/ktu/2024/s5/it?token=ignored'), '/report/');
  assert.deepEqual(await reportContext('?timetable=%2F..%2Fsecret'), {});
  result = {errors:[{field:'email',message:'server-only details'}]};
  status = 422;
  assert.deepEqual((await sendReport(form, '')).fields, {email:'Please check your email address.'});
  assert.equal(posted.timetable_route, undefined);
  status = 429;
  assert.match((await sendReport(form, '')).message, /submission limit/);
  result = {error:'unexpected',next:'/thanks'};
  status = 200;
  assert.equal((await sendReport(form, '')).sent, undefined);
} finally {
  globalThis.fetch = originalFetch;
}
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',platform:'Win32',maxTouchPoints:0}), false);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',platform:'MacIntel',maxTouchPoints:0}), false);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0.0.0 Mobile Safari/537.36'}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Safari/537.36'}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Instagram 350.0.0'}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/345.0.0 Mobile/15E148 Safari/604.1'}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',platform:'MacIntel',maxTouchPoints:5}), true);
assert.equal(isMobileOrWebView({userAgent:'Mozilla/5.0 (X11; Linux x86_64)',userAgentData:{mobile:true}}), true);
assert.equal(isRestrictedWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'}), false);
assert.equal(isRestrictedWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/345.0.0 Mobile/15E148 Safari/604.1'}), true);
assert.equal(isRestrictedWebView({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'}), true);
assert.equal(isRestrictedWebView({userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0.0.0 Mobile Safari/537.36'}), false);
assert.equal(isRestrictedWebView({userAgent:'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Safari/537.36'}), true);
const testPdf = createSinglePageA4Pdf(new Uint8Array([0xff,0xd8,0xff,0xd9]), 10, 14);
assert.equal(testPdf.type, 'application/pdf');
const testPdfText = await testPdf.text();
assert.match(testPdfText, /^%PDF-1\.4\n/);
assert.match(testPdfText, /\/MediaBox \[0 0 595\.28 841\.89\]/);
assert.match(testPdfText, /\/Filter \/DCTDecode/);
assert.match(testPdfText, /%%EOF\n$/);
assert.equal(pdfFilename('KTU S1 IT · Dec 2026 Exam Timetable'), 'ktu-s1-it-dec-2026-exam-timetable.pdf');
assert.equal(posterDateSpan([{date:'2026-12-17'},{date:'2027-01-05'}]), 'DEC 2026 \u2013 JAN 2027');
assert.equal(posterDateSpan([{date:'2026-12-17'},{date:'2026-12-29'}]), 'DEC 2026');
assert.equal(posterDateSpan([], 'December 2026'), 'DECEMBER 2026');
assert.equal(posterDensity(5), 'relaxed');
assert.equal(posterDensity(7), 'medium');
assert.equal(posterDensity(10), 'compact');
assert.equal(posterDensity(14), 'dense');
assert.equal(posterTitleTier('Information Technology (IT)'), 'normal');
assert.equal(posterTitleTier('Computer Science and Engineering (CSE)'), 'long');
assert.equal(posterTitleTier('Computer Science and Engineering (Artificial Intelligence and Machine Learning) (ML)'), 'xlong');
assert.deepEqual(buildQrPath({getModuleCount:()=>2,isDark:(r,c)=>r===0||c===1}), {size:2,d:'M0 0h2v1h-2zM1 1h1v1h-1z'});
console.log('Verified generated fallback schedules, picker data, IST midnight, metadata and mocked issue reporting.');
