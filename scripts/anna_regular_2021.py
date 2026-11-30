"""Add the R2021 theory papers verified for the November/December 2026 cohort."""
import argparse
import json
from pathlib import Path
import re

from pypdf import PdfReader

from anna_adapter import HOST, PRIORITY, parse_base
from anna_backfill import dataset, unique_papers, write_json

TABLE = re.compile(r"^SEMESTER\s+(V|VII\s*/\s*VIII\s*\*)$", re.I)
END = re.compile(r"^(?:PRACTICALS|TOTAL|SEMESTER|\*If|& Mandatory)\b", re.I)
COURSE = re.compile(r"^\d+\.?\s+([A-Z]{2}\s*\d{2}\s*\d{2})\s{2,}\S")
OPEN_TABLE = re.compile(r"OPEN ELECTIVES?\s*[–-]?\s*(I AND II|IV|III|II|I)", re.I)
OPEN_COURSE = re.compile(r"^(?:\d+\.?\s+)?([A-Z]{2,3}\s*\d{3,4})\s+.+?\s+OEC\s+\d")
OPEN_END = re.compile(r"^(?:VALUE ADDED|MANDATORY|VERTICALS\s+FOR|AUDIT|SYLLABUS|HONOURS)", re.I)


def theory_codes(pages):
    semesters = {}
    for page, pdf_page in enumerate(pages[:15], 1):
        target, theory = None, False
        for raw in pdf_page.extract_text(extraction_mode="layout").splitlines():
            line = raw.strip()
            heading = TABLE.fullmatch(line)
            if heading:
                target, theory = 5 if heading[1].upper() == "V" else 7, False
            elif END.match(line):
                target, theory = None, False
            elif target and line == "THEORY":
                theory = True
            elif theory and (match := COURSE.match(line)):
                code = re.sub(r"\s+", "", match[1])
                semesters.setdefault(target, {})[code] = page
    if set(semesters) != {5, 7}:
        raise ValueError("Expected both verified theory sections in the curriculum")
    return semesters


def open_elective_groups(pages, exams, fixed_codes, curriculum_url):
    catalogues = {}
    slots = ()
    for page, pdf_page in enumerate(pages[:24], 1):
        for raw in pdf_page.extract_text(extraction_mode="layout").splitlines():
            line = raw.strip()
            if heading := OPEN_TABLE.fullmatch(line):
                # Civil, EEE and ME share an emerging-technologies catalogue for I and II.
                slots = heading[1].upper().split(" AND ")
            elif OPEN_END.match(line):
                slots = ()
            elif slots and (course := OPEN_COURSE.match(line)):
                code = re.sub(r"\s+", "", course[1])
                for slot in slots:
                    catalogues.setdefault(slot, {})[code] = page

    groups = []
    used_codes = set(fixed_codes)
    # Elective I is in Semester VI in these curricula.
    for slot in ("II", "III", "IV"):
        catalogue = catalogues[slot]
        options = unique_papers([
            {**paper, "curriculumEvidence": {"url": curriculum_url, "page": catalogue[paper["code"]]}}
            for paper in exams if paper["code"] in catalogue
        ])
        codes = {paper["code"] for paper in options}
        if not codes or codes & used_codes:
            raise ValueError(f"Missing or overlapping published papers for Open Elective {slot}")
        used_codes.update(codes)
        groups.append({"id": f"open-elective-{slot.lower()}", "label": f"Open Elective {slot}",
                       "kind": "open-elective", "options": options})
    return groups


def add_regular_routes(downloads, timetable, public):
    pdf_url = f"https://{HOST}/ND2026/UG/aucr2021.pdf"
    source, groups, _ = parse_base(timetable.read_bytes(), pdf_url)
    index_path = public / "data/anna-university/index.json"
    existing = json.loads(index_path.read_text(encoding="utf-8"))
    linked = {item["path"] for item in existing}
    reference = next(item for item in existing if item["regulation"] == "2021" and item["mode"] == "registered-papers")
    original = json.loads((public / ("data"+reference["path"]+".json").lstrip("/")).read_text(encoding="utf-8"))
    if source["cycle"] != "nov-dec-2026" or source["regulation"] != "2021" or source["sha256"] != original["source"]["sha256"]:
        raise ValueError("Expected the reviewed November/December 2026 R2021 timetable")
    links = json.loads((downloads/"links.json").read_text(encoding="utf-8"))
    verified = []
    for programme, (branch, _) in PRIORITY.items():
        curriculum_url = links[branch]
        pages = PdfReader(downloads/(branch+".pdf")).pages
        for semester, required in theory_codes(pages).items():
            candidates = [(key, papers) for key, papers in groups.items() if key[0] == programme and key[2] == semester]
            if len(candidates) != 1:
                raise ValueError(f"Unexpected programme mapping for {branch} S{semester}")
            key, exams = candidates[0]
            rows = unique_papers([row for row in exams if row["code"] in required])
            if {row["code"] for row in rows} != set(required) or len({(row["date"],row["session"]) for row in rows}) != len(rows):
                raise ValueError(f"Insufficient official timetable evidence for {branch} S{semester}")
            papers = [{**row, "curriculumEvidence": {"url": curriculum_url, "page": required[row["code"]]}} for row in rows]
            entry, data = dataset(source, key, papers, False, curriculum_url)
            registered_path = entry["path"].removesuffix("-regular") + "-registered-papers"
            if registered_path in linked:
                data["registeredPapersPath"] = registered_path
            data["coverageNote"] = "Verified fixed theory papers only. Check your hall ticket for electives and practicals."
            if semester == 7:
                registered_data = json.loads((public / ("data"+registered_path+".json")).read_text(encoding="utf-8"))
                data["choiceGroups"] = open_elective_groups(pages, registered_data["exams"], required, curriculum_url)
                data["source"]["history"] = registered_data["source"].get("history", [])
                data["coverageNote"] = (
                    "Choose the open electives listed on your hall ticket. Check it for professional electives and practicals. "
                    "If your college schedules the internship in Semester 7, the theory papers move to Semester 8."
                )
            verified.append((entry,data))

    generated_paths = {entry["path"] for entry,_ in verified}
    for entry,data in verified:
        write_json(public / ("data"+entry["path"]+".json").lstrip("/"),data)
    write_json(index_path,[entry for entry in existing if entry["path"] not in generated_paths] + [entry for entry,_ in verified])
    print(f"Verified {len(verified)} R2021 regular theory schedules against the curricula and official timetable.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("curricula", type=Path)
    parser.add_argument("timetable", type=Path)
    parser.add_argument("--public", type=Path, default=Path("public"))
    args = parser.parse_args()
    add_regular_routes(args.curricula, args.timetable, args.public)
