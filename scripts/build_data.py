"""Generate branch JSON from transcriptions visually checked against the supplied scans.
Exam facts come only from the scans. Curriculum references resolve shared-course applicability.
"""
import argparse
import json, re
from pathlib import Path
from datetime import datetime, timezone
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/data/ktu/2024'
names = {'cse':'Computer Science and Engineering','ece':'Electronics and Communication Engineering','me':'Mechanical Engineering','ce':'Civil Engineering','eee':'Electrical and Electronics Engineering','ml':'Computer Science and Engineering (AI & ML)','ad':'Artificial Intelligence and Data Science','it':'Information Technology'}
sources = {3:'B.TechS3(R,S)Examinations,November2026(2024Scheme)approved.pdf',5:'B.TechS5(R)ExamNovemberAPPROVED.pdf'}
group_ref='https://ee.cet.ac.in/program/btech/KTUEO_2024/curriculum2024.pdf'
ml_ref='https://www.meaec.edu.in/uploads/Computer%20Science%20and%20Engineering(Artificial%20Intelligence%20and%20Machine%20Learining)%20(1).pdf'
ad_ref='https://icet.ac.in/wp-content/uploads/2026/02/Artificial-Intelligence-And-Data-Science-7.pdf'

# Machine-readable duplicate used only as a transcription aid. Every used row and page
# was visually cross-checked with the user-supplied approved scan (same course table).
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('s5_transcription_pdf', type=Path, help='Machine-readable S5 timetable used to transcribe the approved scan')
reader = PdfReader(parser.parse_args().s5_transcription_pdf)
s5={}
for page_no,page in enumerate(reader.pages,1):
    for line in page.extract_text().splitlines():
        m=re.match(r'([A-Z]{5}\d{3})\s*-\s*(.*)',line.strip())
        if m: s5[m[1]]={'name':m[2].strip(),'page':page_no}
# Wrapped titles, checked in approved scan.
s5.update({
 'PCEET501':{'name':'POWER GENERATION, TRANSMISSION AND PROTECTION','page':2},
 'PECST595':{'name':'ADVANCED GRAPH ALGORITHMS','page':7},
 'PEECT525':{'name':'ARM ARCHITECTURE PROGRAMMING & INTERFACING','page':7},
 'PEMET522':{'name':'DESIGN FOR MANUFACTURE AND ASSEMBLY','page':8},
})
s3_rows='''GAMAT301|MATHEMATICS FOR INFORMATION SCIENCE-3|2
GYMAT301|MATHEMATICS FOR PHYSICAL SCIENCE-3 / ELECTRICAL SCIENCE-3|2
PCCST302|THEORY OF COMPUTATION|2
PCAIT302|FOUNDATIONS OF ARTIFICIAL INTELLIGENCE|2
PCECT302|SOLID STATE DEVICES|2
PCEET302|CIRCUITS AND NETWORKS|2
PCCET302|FLUID MECHANICS|2
PCITT302|COMPUTER ORGANISATION AND ARCHITECTURE|2
PCMET302|MECHANICS OF SOLIDS|3
PCCST303|DATA STRUCTURES AND ALGORITHMS|3
PCCET303|STRUCTURAL ANALYSIS-I|3
PCECT303|ANALOG CIRCUITS|3
PCEET303|DC MACHINES AND TRANSFORMERS|3
PCITT303|DATA STRUCTURES|4
PCMET303|FLUID MECHANICS AND MACHINERY|4
PBCST304|OBJECT ORIENTED PROGRAMMING|4
PBCMT304|CONCEPTS IN MACHINE LEARNING|4
PBADT304|INTRODUCTION TO DATA SCIENCE|4
PBCET304|SURVEYING & GEOMATICS|4
PBECT304|LOGIC CIRCUIT DESIGN|4
PBEET304|ANALOG ELECTRONICS|4
PBITT304|DATABASE MANAGEMENT SYSTEM|5
PBMET304|MANUFACTURING PROCESSES|5
GAEST305|DIGITAL ELECTRONICS & LOGIC DESIGN|5
GNEST305|INTRODUCTION TO ARTIFICIAL INTELLIGENCE AND DATA SCIENCE|5
UCHUT346|ECONOMICS FOR ENGINEERS|5
UCHUT347|ENGINEERING ETHICS AND SUSTAINABLE DEVELOPMENT|5'''
s3={code:{'name':name,'page':int(page)} for code,name,page in (line.split('|') for line in s3_rows.splitlines())}
core3={'cse':['PCCST302','PCCST303','PBCST304'],'ece':['PCECT302','PCECT303','PBECT304'],'me':['PCMET302','PCMET303','PBMET304'],'ce':['PCCET302','PCCET303','PBCET304'],'eee':['PCEET302','PCEET303','PBEET304'],'ml':['PCCST302','PCCST303','PBCMT304'],'ad':['PCAIT302','PCCST303','PBADT304'],'it':['PCITT302','PCITT303','PBITT304']}
core5={'cse':['PCCST501','PCCST502','PCCST503','PBCST504'],'ece':['PCECT501','PCECT502','PCECT503','PBECT504'],'me':['PCMET501','PCMET502','PCMET503','PBMET504'],'ce':['PCCET501','PCCET502','PCCET503','PBCET504'],'eee':['PCEET501','PCEET502','PCEET503','PBEET504'],'ml':['PCCST501','PCCST502','PCCMT503','PBCMT504'],'ad':['PCCST501','PCADT502','PCCST503','PBADT504'],'it':['PCITT501','PCITT502','PCITT503','PBITT504']}
elective5={b:[c for c in s5 if c.startswith('PE'+p)] for b,p in [('cse','CST'),('ece','ECT'),('me','MET'),('ce','CET'),('eee','EET'),('it','ITT')]}
elective5['ml']=['PECST521','PECMT522','PECST524','PECST525','PECMT535']
elective5['ad']=['PECST521','PEADT522','PEADT523','PECST524','PECST527','PEADT525']
slots3={'A':('2026-11-24','13:30','16:00'),'B':('2026-11-26','13:30','16:00'),'C':('2026-11-30','13:30','16:00'),'D':('2026-12-02','13:30','16:00'),'F':('2026-12-05','13:30','16:00'),'G':('2026-12-08','13:30','16:00')}
slots5={'A':('2026-11-23','13:30','16:00'),'B':('2026-11-27','14:00','16:30'),'C':('2026-12-01','13:30','16:00'),'D':('2026-12-03','13:30','16:00'),'E':('2026-12-07','13:30','16:00')}
def exam(sem,slot,code):
    row=(s3 if sem==3 else s5)[code];date,start,end=(slots3 if sem==3 else slots5)[slot]
    return {'id':code,'code':code,'name':row['name'],'slot':slot,'date':date,'startTime':start,'endTime':end,'timezone':'Asia/Kolkata','session':'Afternoon','sourcePages':[row['page']], 'verification':'verified-against-scan'}
for sem in [3,5]:
 for branch,name in names.items():
    group_a=branch in ['cse','ml','ad','it']
    exams=([exam(3,'A','GAMAT301' if group_a else 'GYMAT301')]+[exam(3,slot,code) for slot,code in zip('BCD',core3[branch])]+[exam(3,'F','GAEST305' if group_a else 'GNEST305')]) if sem==3 else [exam(5,slot,code) for slot,code in zip('ABCD',core5[branch])]
    choices=[{'id':'common-g','label':'Registered common paper','kind':'institution-assigned-common','required':True,'description':'Choose the paper your college registered for S3; this varies by institution.','options':[exam(3,'G',c) for c in ['UCHUT346','UCHUT347']]}] if sem==3 else [{'id':'elective-e','label':'Programme elective','kind':'programme-elective','required':True,'options':[exam(5,'E',c) for c in sorted(elective5[branch])]}]
    refs=[{'url':group_ref,'purpose':'Group A/B/C membership and shared-paper applicability','pages':[2,8]}]
    if branch in ['ml','ad']: refs.append({'url':ml_ref if branch=='ml' else ad_ref,'purpose':'Shared core codes and elective applicability only; exam facts from supplied PDF','pages':[1,4,5,6]})
    notes=[]
    if sem==3: notes.append('Slot G requires the student to confirm the institution-assigned common paper. No course is selected by default.')
    if branch in ['ml','ad'] and sem==5: notes.append('Only curriculum-applicable electives appearing in the supplied exam PDF are offered. Unlisted curriculum electives have no confirmed exam date here.')
    data={'schemaVersion':1,'university':'APJ Abdul Kalam Technological University','scheme':'2024','semester':sem,'branch':{'id':branch,'label':branch.upper(),'name':name},'cycle':{'label':'November 2026','year':2026,'examTypes':['regular','supplementary'] if sem==3 else ['regular']},'source':{'file':sources[sem],'noticeNumber':'KTU/SO EX-IV/2122/2024' if sem==3 else 'KTU/EX-II#1/1833/2025','publishedOn':'2026-11-07','documentDate':'2026-11-07','revisedOn':None,'dateEvidence':{'page':1,'location':'Printed date at top of notification; notification says timetable is published herewith'},'dateExtraction':'visual reading of printed notice, not PDF filesystem metadata'},'applicabilitySources':refs,'verification':{'status':'verified-listed-papers','method':'visually checked against all relevant pages of supplied scanned PDF','lastVerifiedAt':datetime.now(timezone.utc).isoformat(),'updatedAt':datetime.now(timezone.utc).isoformat(),'notes':notes},'exams':exams,'choiceGroups':choices,'unresolved':[], 'additionalNotices':[]}
    if sem==5 and branch=='it': data['additionalNotices']=[{'id':'swayam-july-2026','title':'SWAYAM examination','startDate':'2026-12-08','endDate':'2026-12-12','startTime':None,'durationMinutes':180,'status':'exact-date-unannounced','source':{'type':'user-provided-announcement-image','file':'codex-clipboard-a2fafa83-0b53-4409-b0fb-959a8479acf8.png','documentDate':'2026-10-09'},'note':'Existing personal S5 IT notice; not part of the KTU PDFs and not assigned to other branches.'}]
    path=OUT/f's{sem}'/f'{branch}.json';path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print('Generated 16 S3/S5 datasets; S1 intentionally absent.')
