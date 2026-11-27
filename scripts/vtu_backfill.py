"""Build reviewed VTU data from the official revision and programme catalogues."""
import hashlib
import json
import re
from pathlib import Path

from pypdf import PdfReader

ORIGIN = "https://vtu.ac.in"
CYCLE = "2026-dec-2027-jan-regular"
SLOT_DATES = {"701": 11, "702": 14, "703": 16, "714": 18, "755": 21}
# Page references are one-based PDF pages.
PROGRAMMES = {
    "cse": ("Computer Science and Engineering", "CS", "38csesch", 11),
    "ece": ("Electronics and Communication Engineering", "EC", "5ecesch", 5),
    "ise": ("Information Science and Engineering", "IS", "38issch", 10),
    "aiml": ("Artificial Intelligence and Machine Learning", "AI", "38aimlsch", 9),
    "eee": ("Electrical and Electronics Engineering", "EE", "58eesch", 5),
    "cv": ("Civil Engineering", "CV", "58civsch", 5),
    "me": ("Mechanical Engineering", "ME", "58mecsch", 5),
    "cse-ds": ("Computer Science and Engineering (Data Science)", "CD", "38csedssch", 9),
}
REVISION = "/wp-content/uploads/2026/11/RTT_UG_VII_D26J27_04_11_2026.pdf"
CATALOGUE = "/pdf/2022_3to8/"
NOTE = (
    "2022 Scheme A theory papers. The 21 December open elective requires your "
    "registered course code. Check the official notice and college registration."
)


def wildcard(pattern, code):
    expression = re.escape(pattern.strip()).replace(r"\*", "[A-Z]").replace(r"\?", "[A-Z]")
    return re.fullmatch(expression, code) is not None


def extract_courses(page):
    fixed, elective = [], []
    lines = page.extract_text().splitlines()
    for line in lines:
        core = re.match(r"\s*[123]\s+(IPCC|PCC)\s+(B[A-Z]{2}70[123])\s+(.+)", line)
        if core:
            category, code, title = core.groups()
            title = re.split(r"\s+(?:TD\s*:|EEE\s|[34]\s+\d\s+\d)", title)[0]
            fixed.append((code, " ".join(title.split()), category))
        options = re.split(r"(B[A-Z]{2}714[A-Z])\s+", line.strip())
        elective.extend((options[i], " ".join(options[i+1].split()), "PEC")
                        for i in range(1, len(options), 2))
    if len(fixed) != 3 or len(elective) != 4 or any(not name for _, name, _ in fixed+elective):
        raise ValueError("Programme catalogue layout changed; inspect the PDF")
    return fixed, elective


def build(downloads, public):
    revision_pdf = downloads / "vtu-revised.download"
    revision_hash = hashlib.sha256(revision_pdf.read_bytes()).hexdigest()
    if revision_hash != "9fb500be42b3819a983f72f7b52402c52ad32d6e0aa62476c7d8a9b1bfecc224":
        raise ValueError("Revision bytes differ from the visually reviewed copy")
    index = []
    catalogue = {}
    for branch, (name, programme, file, page) in PROGRAMMES.items():
        pdf = downloads / f"vtu-cat-{file}.pdf"
        fixed, elective = extract_courses(PdfReader(pdf).pages[page-1])
        syllabus = ORIGIN + CATALOGUE + file + ".pdf"
        # Later VTU notice adds one ME professional elective.
        additional = "https://vtu.ac.in/wp-content/uploads/2026/06/1466-Operations-Research-BME714E-P-Elective.pdf"
        if branch == "me":
            elective.append(("BME714E", "Operations Research", "PEC"))

        def exam(course):
            code, title, category = course
            slot = next(slot for slot in SLOT_DATES if wildcard(f"B**{slot}" + ("?" if category == "PEC" else ""), code))
            return dict(id=code, code=code, name=title, slot=slot, date=f"2026-12-{SLOT_DATES[slot]:02}",
                        startTime="14:00", endTime="17:00", timezone="Asia/Kolkata", session="Afternoon",
                        sourcePages=[1], courseSource={"url": additional if code == "BME714E" else syllabus,
                         "page": 1 if code == "BME714E" else page}, courseCategory=category)

        path = f"/vtu/2022/s7/{branch}/{CYCLE}"
        data = {
            "schemaVersion": 1, "universityId": "vtu", "university": "Visvesvaraya Technological University",
            "scheme": "2022", "semester": 7, "branch": {"id":branch, "label":branch.upper(), "name":name, "programmeCode":programme},
            "cycle": {"id": CYCLE, "label": "December 2026 / January 2027", "examTypes":["regular"], "curriculumTrack":"A"},
            "source": {"url":ORIGIN+REVISION, "noticeUrl":ORIGIN+"/2026/11/41960/", "sha256":revision_hash,
                       "classification":"revised", "revisedOn":"2026-11-04", "documentDate":"2026-11-04",
                       "announcementPublishedAt":"2026-11-05T09:06:45Z",
                       "supersedes":ORIGIN+"/2026/10/41852/","publishedOn":"2026-10-22","sourcePages":[1]},
            "verification":{"status":"verified-listed-papers", "lastVerifiedOn":"2026-11-21",
                            "method":"Revision table visually reviewed; programme PDF text matched by paper code."},
            "exams":[exam(course) for course in fixed],
            "choiceGroups":[{"id":"pec","label":"Professional elective","kind":"programme-elective","required":True,
                             "options":[exam(course) for course in sorted(elective)]}],
            "coverageNote":NOTE,
            "additionalNotices":[],
            "unresolved":[{"label":"Registered open elective", "date":"2026-12-21",
                           "startTime":"14:00","endTime":"17:00","pattern":"B**755*","slot":"755","sourcePages":[1]}],
        }
        catalogue[branch] = {"name":name,"programmeCode":programme,"scheme":"2022","semester":7,"track":"A",
                             "source":syllabus,"page":page,
                             "courses":[row for row in data["exams"]+data["choiceGroups"][0]["options"]]}
        target = public / f"data{path}.json"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(data, indent=2)+"\n", encoding="utf-8")
        index.append({"path":path,"branch":branch,"semester":7,"label":"2022 · Dec 2026 / Jan 2027 · Scheme A"})
    (public / "data/vtu/index.json").write_text(json.dumps(index, indent=2)+"\n", encoding="utf-8")
    Path("scripts/vtu-catalogue.json").write_text(json.dumps(catalogue, indent=2)+"\n", encoding="utf-8")


if __name__ == "__main__":
    import sys
    build(Path(sys.argv[1]), Path("public"))

