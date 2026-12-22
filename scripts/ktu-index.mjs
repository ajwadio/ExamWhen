import fs from 'node:fs';
import path from 'node:path';
import {BRANCH_IDS, parseRoute, validateTimetable} from '../timetable-data.mjs';
import {timetableScope} from '../selection.mjs';
import {isVerifiedKtuSlotMapping} from './ktu-slot-mapping.mjs';

export function approvedKtuEntries(root='public/data/ktu/2024', scheme='2024') {
  const entries = [];
  function add(file, address) {
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(data.publication?.status!=='approved'||!['final','revised'].includes(data.publication.classification)||
       !data.cycle?.label||!['regular','arrear','supplementary'].some(type=>data.cycle.examTypes?.includes(type))||
       !data.source?.noticeNumber||!(data.source.url||data.source.archivedPdf)||!data.exams?.length) return;
    const {mode} = timetableScope(data);
    if (data.source.documentKind==='slot-wise-calendar') {
      if (mode!=='supplementary' || !isVerifiedKtuSlotMapping(data,address)) return;
    } else if ((data.programme && data.programme!=='B.Tech') || (data.programmeMode && data.programmeMode!=='full-time') ||
        (data.source.documentKind && data.source.documentKind!=='detailed-timetable') || !data.cycle.examTypes.includes(mode) ||
        (mode==='supplementary' && (data.selectionMode!=='supplementary'||data.programmeMode!=='full-time'||
          data.source.documentKind!=='detailed-timetable'||!data.cycle.id||data.verification?.status!=='verified-listed-papers'||
          !/^[a-f0-9]{64}$/.test(data.source.sha256 || '')))) return;
    validateTimetable(data,parseRoute(address,[{path:address}]));
    if(data.source.archivedPdf && (!data.source.archivedPdf.startsWith('/sources/ktu/') ||
       !fs.existsSync('public'+data.source.archivedPdf))) throw Error('Missing KTU archive for '+address);
    entries.push({path:address,branch:data.branch.id,semester:data.semester,label:data.cycle.label});
  }
  for (const folder of fs.readdirSync(root,{withFileTypes:true})) {
    if (!folder.isDirectory()||!/^s[1-8]$/.test(folder.name)) continue;
    for (const branch of BRANCH_IDS) {
      const base = '/ktu/'+scheme+'/'+folder.name+'/'+branch;
      const legacy = path.join(root,folder.name,branch+'.json');
      if (fs.existsSync(legacy)) add(legacy,base);
      const cycles = path.join(root,folder.name,branch);
      if (fs.existsSync(cycles)) {
        for(const name of fs.readdirSync(cycles).filter(name=>/^[a-z0-9-]+\.json$/.test(name)).sort()) {
          add(path.join(cycles,name),base+'/'+name.slice(0,-5));
        }
      }
    }
  }
  return entries;
}

if(process.argv.includes('--write')) {
  const root = 'public/data/ktu';
  const schemes = fs.readdirSync(root,{withFileTypes:true}).filter(folder=>folder.isDirectory()&&/^20\d\d$/.test(folder.name));
  const rows = schemes.flatMap(({name})=>approvedKtuEntries(path.join(root,name),name));
  fs.writeFileSync(path.join(root,'index.json'),JSON.stringify(rows,null,2)+'\n');
}
