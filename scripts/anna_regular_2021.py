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


def theory_codes(file):
    semesters = {}
    for page, pdf_page in enumerate(PdfReader(file).pages[:15], 1):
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
        raise ValueError(f"Expected both verified theory sections in {file}")
    return semesters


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
        for semester, required in theory_codes(downloads/(branch+".pdf")).items():
            candidates = [(key, papers) for key, papers in groups.items() if key[0] == programme and key[2] == semester]
            if len(candidates) != 1:
                raise ValueError(f"Unexpected programme mapping for {branch} S{semester}")
            key, exams = candidates[0]
            rows = unique_papers([row for row in exams if row["code"] in required])
            if {row["code"] for row in rows} != set(required) or len({(row["date"],row["session"]) for row in rows}) != len(rows):
                raise ValueError(f"Insufficient official timetable evidence for {branch} S{semester}")
            papers = [{**row, "curriculumEvidence": {"url": curriculum_url, "page": required[row["code"]]}} for row in rows]
            entry, data = dataset(source, key, papers, False, curriculum_url)
            data["coverageNote"] = (
                "Verified fixed theory papers only. Check your hall ticket for electives and practicals."
                + (" If your college schedules the internship in Semester 7, the theory papers move to Semester 8."
                   if semester == 7 else "")
            )
            registered_path = entry["path"].removesuffix("-regular") + "-registered-papers"
            if registered_path in linked:
                data["registeredPapersPath"] = registered_path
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
