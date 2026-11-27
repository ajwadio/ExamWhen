"""Reproduce the reviewed November/December 2026 Anna University backfill."""
import argparse
from collections import Counter
from pathlib import Path
import json
import re
from urllib.parse import urlsplit

from pypdf import PdfReader

from anna_adapter import HOST, PRIORITY, TIMETABLE, parse_additions, parse_base, route_branch

DOCUMENTS = {
    "2025": "ND2026/UG/aucr2025_rev.pdf",
    "2021": "ND2026/UG/aucr2021.pdf",
    "2017": "ND2026/UG/aucr2017.pdf",
}
ADD_URL = f"https://{HOST}/PDF_ADDITION_ND26/ADDITIONUGND26.pdf"
SEMESTER = re.compile(r"^\s*Semester\s*[-–]\s*(I{1,3}|IV|V|VI{1,3})\s*$",re.I)
CURRICULUM_ROW = re.compile(r"^\s*\d+\.\s+([A-Z]{2}\s*25\s*[A-Z]\s*\d{2})\s+.*?\s+(T|LIT|L)\s+\d+\s*-",re.I)
HIGHER_SEMESTER_COHORT = "https://cac.annauniv.edu/Annoucement/AI/July%20-%20NoV%202026/%28Jul%20-%20Nov%2026%20session%29%20-%20Aca%20Sch%20-%20Hig.pdf"
COHORT_SOURCES = {
    1: "https://cac.annauniv.edu/Annoucement/AI/July%20-%20Nov%202026/UG%26PG%20Sem%20I.pdf",
    3: HIGHER_SEMESTER_COHORT,
    5: HIGHER_SEMESTER_COHORT,
    7: HIGHER_SEMESTER_COHORT,
}


def curriculum(path):
    current = None
    papers = {}
    for no,page in enumerate(PdfReader(path).pages[:7],1):
        for line in page.extract_text(extraction_mode="layout").splitlines():
            heading = SEMESTER.fullmatch(line)
            if heading:
                current = {"I":1,"II":2,"III":3}.get(heading[1].upper())
            match = CURRICULUM_ROW.fullmatch(line) or CURRICULUM_ROW.match(line)
            if current in (1,3) and match and match[2].upper() in ("T","LIT"):
                papers.setdefault(current,{})[re.sub(r"\s+","",match[1]).upper()] = no
    return papers


def write_json(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")


def unique_papers(papers):
    result = {}
    for row in papers:
        previous = result.get(row["code"])
        if previous:
            key = lambda p: (p["date"],p["session"]," ".join(p["name"].lower().split()))
            if key(previous)!=key(row):
                raise ValueError(f"Conflicting rows for {row['code']}")
            continue
        result[row["code"]] = row
    return sorted(result.values(),key=lambda row:(row["date"],row["startTime"] or "",row["code"]))


def dataset(source, key, papers, registered=True, curriculum_source=None, amendments=()):
    code,name,sem = key
    branch, label = route_branch(code,name)
    regulation=source["regulation"]
    mode = "registered-papers" if registered else "regular"
    path=f"/anna-university/affiliated/r{regulation}/s{sem}/{branch}/{source['cycle']}-{mode}"
    description = ("Select only the papers on your hall ticket. The university PDF can list regular, arrear and elective papers together."
                   if registered else "Regular theory papers matched to the official curriculum. Use your hall ticket for registration-specific details.")
    display_name = re.sub(r"^(?:B\.E\.|B\.Tech\.)\s*","",name)
    data = {
        "schemaVersion":1,"universityId":"anna-university","university":"Anna University",
        "institutionScope":"affiliated-colleges","programme":"BE-BTech","mode":"full-time",
        "scheme":regulation,"curriculumLabel":"Regulation","semester":sem,
        "branch":{"id":branch,"label":label if code in PRIORITY else f"{code}","name":display_name,"programmeCode":code},
        "cycle":{"id":source["cycle"]+"-"+mode,"label":source["cycleLabel"],"examTypes":[mode]},
        "source":{**source,"classification":"revised" if source["revisedOn"] else "final",
                  "history":list(amendments)},
        "verification":{"status":"verified-listed-papers","method":"Official linked PDF layout and course-code reconciliation",
                        "lastVerifiedOn":"2026-11-21"},
        "publication":{"status":"approved","classification":"revised" if source["revisedOn"] else "final"},
        "selectionMode":mode,"coverageNote":description,
        "exams":papers,"choiceGroups":[],"unresolved":[]
    }
    if curriculum_source:
        data["curriculumSource"]=curriculum_source
        data["cohortSource"]=COHORT_SOURCES[sem]
    index = {"path":path,"branch":branch,"branchLabel":label,"branchName":display_name,
             "semester":sem,"regulation":regulation,"programmeCode":code,
             "label":f"R{regulation} · {'Registered papers' if registered else 'Regular'} · {source['cycleLabel']}",
             "mode":mode}
    return index,data


def backfill(downloads, public):
    index, report = [], {}
    verified_links=json.loads((downloads/"curriculum-links.json").read_text(encoding="utf-8"))
    curricula={code:curriculum(downloads/f"programme-{code}.pdf") for code in verified_links}
    additions=parse_additions((downloads/"doc-3.pdf").read_bytes(),ADD_URL)
    applied = set()
    for i,(regulation,pdf) in enumerate(DOCUMENTS.items()):
        source,groups,excluded=parse_base((downloads/f"doc-{i}.pdf").read_bytes(),f"https://{HOST}/{pdf}")
        if source["regulation"]!=regulation or source["cycle"]!="nov-dec-2026":
            raise ValueError("Wrong regulation or current cycle")
        withheld = {(item["name"],item["semester"]) for item in excluded if "semester" in item}
        exclusions = []
        registered,regular = Counter(),Counter()
        for key, papers in groups.items():
            code,name,sem = key
            if (name,sem) in withheld:
                exclusions.append(f"{key}: incomplete source title")
                continue
            amendments = []
            for reg,programme,semester,row in additions:
                if (reg,programme,semester)!=(regulation,name,sem):
                    continue
                # The addition provides FN/AN. Its same-cycle base defines that session's hours.
                candidates = {(e["startTime"],e["endTime"]) for e in papers if e["session"]==row["session"]}
                if len(candidates)==1:
                    start,end = next(iter(candidates))
                    row = {**row,"startTime":start,"endTime":end,"timingSource":source["url"]}
                amendments.append({"kind":"addition","url":row["evidence"]["url"],
                    "sha256":row["evidence"]["sha256"],"sourcePages":row["sourcePages"],"codes":[row["code"]]})
                papers = [*papers,row]
                applied.add((reg,programme,semester,row["code"]))
            try:
                papers=unique_papers(papers)
            except ValueError as error:
                exclusions.append(f"{key}: {error}")
                continue
            modes = [(True,papers,None)]
            expected = curricula.get(code,{}).get(sem) if regulation=="2025" else None
            if expected:
                core=[{**row,"curriculumEvidence":{"url":verified_links[code],"page":expected[row["code"]]}}
                      for row in papers if row["code"] in expected]
                if len(core)==len(expected) and len({(r["date"],r["session"]) for r in core})==len(core):
                    modes.insert(0,(False,core,verified_links[code]))
                else:
                    exclusions.append(f"{key}: regular cohort needs course review ({sorted(expected.keys()-{r['code'] for r in core})})")
            for registration,rows,syl in modes:
                entry,data=dataset(source,key,rows,registration,syl,amendments)
                write_json(public/("data"+entry["path"]+".json").lstrip("/"),data)
                index.append(entry)
                (registered if registration else regular)[sem]+=1
        report[regulation]={"source":source,"detectedProgrammes":len({key[0] for key in groups}),
            "registeredRoutesBySemester":dict(registered),"regularRoutesBySemester":dict(regular),
            "parsedRows":sum(map(len,groups.values())),"heldForReview":exclusions}
    if len(applied)!=len(additions):
        raise ValueError("An official addition did not match its base cycle and programme")
    write_json(public/"data/anna-university/index.json",index)
    return report,sorted(applied)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("downloads",type=Path)
    parser.add_argument("--public",type=Path,default=Path("public"))
    parser.add_argument("--report",type=Path,required=True)
    args=parser.parse_args()
    report,applied=backfill(args.downloads,args.public)
    write_json(args.report,{"regulations":report,"appliedAdditions":applied})
    for regulation,value in report.items():
        print(regulation,"registered",value["registeredRoutesBySemester"],"regular",value["regularRoutesBySemester"],
              "held notes",len(value["heldForReview"]))
