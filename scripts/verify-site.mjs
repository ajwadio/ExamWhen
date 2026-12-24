import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PICKER_UNIVERSITIES} from '../selection.mjs';
import {examDateTime} from '../timetable-data.mjs';
import {siteOrigin} from './site-origin.mjs';

export function verifySite(site) {
  const read = name=>fs.readFileSync('dist/'+name,'utf8');
  const json = name=>JSON.parse(read(name));
  const files = fs.readdirSync('dist',{recursive:true,withFileTypes:true}).filter(item=>item.isFile())
    .map(item=>path.relative('dist',path.join(item.parentPath,item.name)).replaceAll(path.sep,'/'));
  const schedules = new Set(PICKER_UNIVERSITIES.flatMap(({id})=>json('data/'+id+'/index.json').map(row=>row.path)));
  const pages = files.filter(name=>name.endsWith('/index.html')||name==='index.html');
  const urls = pages.map(name=>site+'/'+name.slice(0,-'index.html'.length));
  const sitemap = read('sitemap.xml');
  assert.match(sitemap,/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">(?:<url><loc>[^<>&]+<\/loc><\/url>)+<\/urlset>\s*$/);
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
  assert.deepEqual(listed.sort(),urls.sort(),'Sitemap must list each canonical HTML page once');
  assert.ok(read('robots.txt').includes('\nSitemap: '+site+'/sitemap.xml\n'));
  assert.match(read('robots.txt'),/User-agent: \*\nAllow: \/\n/);
  assert.doesNotMatch(read('robots.txt'),/User-agent: (?:Googlebot|Bingbot|OAI-SearchBot)/i);
  assert.match(read('404.html'),/<meta name="robots" content="noindex">/);
  assert.ok(!files.includes('_redirects'),'An SPA rewrite would mask missing pages');
  const headers = read('_headers').replaceAll('\r\n','\n');
  const noindexPaths = headers.trim().split(/\n\s*\n/)
    .filter(block=>block.includes('X-Robots-Tag: noindex')).map(block=>block.split('\n')[0]);
  assert.deepEqual(noindexPaths.sort(),['/data/*','https://:version.:subdomain.workers.dev/*']);
  assert.ok(files.length<=20000,'Workers Free permits up to 20,000 static files');

  const titles = new Set(), descriptions = new Set(), visibleSchedules = new Set();
  const directory = read('timetables/index.html');
  const directoryMain = directory.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  const directoryLinks = [...directoryMain.matchAll(/<a\s+href="([^"]+)"/g)].map(([,href])=>href);
  assert.deepEqual(directoryLinks.sort(),[...schedules].map(route=>route+'/').sort(),
    'The directory must link to every approved schedule exactly once');
  const fileSet = new Set(files);
  for (const name of pages) {
    const url = site+'/'+name.slice(0,-'index.html'.length);
    const html = read(name);
    const [head] = html.split('</head>');
    assert.doesNotMatch(head,/\b(?:noindex|nofollow|localhost|127\.0\.0\.1|(?:pages|workers)\.dev)\b|{{|%SITE_URL%/,name);
    assert.deepEqual([...head.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(match=>match[1]),[url],name);
    const title = [...head.matchAll(/<title>([^<]+)<\/title>/g)].map(match=>match[1]);
    const description = [...head.matchAll(/<meta name="description" content="([^"]+)">/g)].map(match=>match[1]);
    assert.equal(title.length,1,name);
    assert.equal(description.length,1,name);
    assert.ok(!titles.has(title[0]) && !descriptions.has(description[0]),'Duplicate page metadata at '+name);
    titles.add(title[0]);
    descriptions.add(description[0]);
    assert.equal((html.match(/<h1(?: |>)/g)||[]).length,1,name);
    assert.ok(head.includes('<meta property="og:url" content="'+url+'">'),name);
    assert.ok(head.includes('<meta property="og:image" content="'+site+'/share-card.png">'),name);
    for (const match of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      const target = new URL(match[1].replaceAll('&amp;','&'),site);
      assert.equal(target.origin,site,name);
      const relative = target.pathname.slice(1)+(target.pathname.endsWith('/')?'index.html':'');
      assert.ok(fileSet.has(relative),name+' links to missing '+target.pathname);
      if (target.hash) assert.ok(read(relative).includes('id="'+target.hash.slice(1)+'"'),name+' links to a missing anchor');
    }
    const route = new URL(url).pathname.slice(0,-1);
    const isTimetable = html.includes('data-page="timetable"');
    if (name==='index.html'||isTimetable) {
      const schema = JSON.parse(head.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1]||'null');
      assert.equal(schema?.['@type'],isTimetable ? 'WebPage' : 'WebSite',name);
      assert.equal(schema.url,url,name);
    }
    if (!isTimetable) continue;
    visibleSchedules.add(route);
    const data = json('data'+route+'.json');
    const sourcePdf = data.source.archivedPdf || data.source.url;
    assert.ok(sourcePdf && /\.pdf(?:#.*)?$/i.test(sourcePdf),route+' must link directly to a PDF');
    const pdfLabel = data.source.documentKind==='slot-wise-calendar' ? 'Official exam calendar'
      : data.source.archivedPdf ? 'Source PDF (archived copy)' : 'Source PDF';
    const escapedPdf = sourcePdf.replaceAll('&','&amp;');
    assert.ok(html.includes('<a class="source-button" href="'+escapedPdf+'">'),route+' is missing primary direct PDF button');
    assert.ok(html.includes('<span>'+pdfLabel+'</span></a>'),route+' is missing direct PDF label');
    assert.ok(html.includes('<details class="source-details">'),route+' is missing source details disclosure');
    assert.doesNotMatch(html,/timetable-clock/,route+' must not render a live clock');
    const detailsHtml = html.match(/<details class="source-details">([\s\S]*?)<\/details>/)[1];
    assert.doesNotMatch(detailsHtml,/Other S\d+ timetables|Report an issue/,route+' has redundant link in Details & notes');
    assert.ok(!detailsHtml.includes('href="'+escapedPdf+'"'),route+' duplicates Source PDF inside Details & notes');
    if (sourcePdf.startsWith('/')) assert.ok(fileSet.has(sourcePdf.slice(1).split('#')[0]),route+' links to missing PDF '+sourcePdf);
    for (const row of [...data.exams,...data.choiceGroups.flatMap(group=>group.options)]) {
      assert.ok(html.includes(row.code)&&html.includes('datetime="'+row.date+'"'),route+' is missing '+row.code);
      if (row.startTime) assert.ok(html.includes('datetime="'+examDateTime(row.date,row.startTime)+'"'),route+' is missing IST timing');
    }
    for (const row of (data.unresolved || []).filter(item=>item.status==='postponed')) {
      assert.ok(html.includes(row.pattern||row.code)&&html.includes('Postponed'),route+' is missing postponed paper');
      if (row.noticeUrl) assert.ok(html.includes('href="'+row.noticeUrl.replaceAll('&','&amp;')+'"'),route+' is missing postponement notice link');
    }
  }
  assert.deepEqual(visibleSchedules,schedules);
  for (const name of files) {
    assert.ok(fs.statSync('dist/'+name).size<=25*1024*1024,'File exceeds Workers static asset limit: '+name);
    assert.doesNotMatch(name,/(^|\/)(?:anna-university|\.env[^/]*|node_modules|review|\.git)(?:\/|$)|\.(?:key|log|pem|map)$/i);
    if (name.startsWith('data/')&&/\/s[1-8]\/.+\.json$/.test(name)&&!name.endsWith('/picker.json')) {
      assert.ok(schedules.has(name.slice(4,-5)),'Unapproved public dataset '+name);
    }
    if (/\.(?:html|js|json|txt|css)$/.test(name)) {
      assert.ok(!/AIza[\w-]{35}|AQ\.Ab8[\w-]{30,}|github_pat_[\w]{30,}|gh[pousr]_[a-zA-Z0-9]{25,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(read(name)),
        'Potential credential in public file '+name);
    }
  }
  console.log('Verified '+schedules.size+' timetables, '+pages.length+' indexable HTML pages and '+files.length+' public files.');
}

if (process.argv[1] && path.resolve(process.argv[1])===path.resolve('scripts/verify-site.mjs')) {
  verifySite(siteOrigin(process.env.SITE_URL,true));
}
