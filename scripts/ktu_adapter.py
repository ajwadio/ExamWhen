"""KTU public sources, reviewed intake and scheme-specific paper mapping."""
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit

PORTAL = "https://ktu.edu.in/Menu/announcements"
DISCOVERY_URLS = (PORTAL, "https://ktu.edu.in/exam/notification")
DISCOVERY_UNAVAILABLE = "KTU announcements require the public browser's verification flow. No machine-readable official listing was available."
HOSTS = {"ktu.edu.in", "www.ktu.edu.in", "app.ktu.edu.in", "api.ktu.edu.in"}
CODE = re.compile(r"\b([A-Z]{5}\d{3})\s*[-–]\s*([^\r\n]+)")
SESSION = re.compile(r"(?m)^\s*([A-Z]\d?)\s+(\d{2}[.\-/]\d{2}[.\-/]\d{4})\s+"
                     r"(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+"
                     r"(\d{1,2}[.:]\d{2}\s*[ap]m)\s*[-–]\s*(\d{1,2}[.:]\d{2}\s*[ap]m)", re.I)
PROGRAMME = re.compile(r"B\.?\s*TECH\s*S([1-8])\b", re.I)
CYCLE = re.compile(r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
                   r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(20\d{2})\b", re.I)


def official(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc.lower() in HOSTS


def pdf_url(url):
    parts = urlsplit(url)
    return official(url) and (parts.path.lower().endswith(".pdf") or
        (parts.path == "/eu/att/attachments.htm"
         and any(name.lower().endswith(".pdf") for name in parse_qs(parts.query).get("fileName",[]))))


def relevant(title):
    if not re.search(r"time\s*table|postpon|reschedul|cancell|examination calendar|\bregistration\b", title, re.I):
        return False
    return bool(re.search(r"B\.?\s*TECH|\bUG\b|theory examinations", title, re.I))


def notice(url, title, pdfs, notice_id=None, **fields):
    if not official(url) or not title or not all(pdf_url(pdf) for pdf in pdfs):
        raise ValueError("KTU notice and attachments must come from university hosts")
    identity = str(notice_id or hashlib.sha256((pdfs[0] if pdfs else url).encode()).hexdigest()[:16])
    if not re.fullmatch(r"[a-zA-Z0-9-]{1,100}", identity):
        raise ValueError("Invalid KTU notice identifier")
    return {"id":identity,"url":url,"title":title,"rssPublishedAt":None,"pdfs":list(pdfs),**fields}


def discover(fetch, links, configured):
    rows, errors, open_listing = [], [], False
    for url in DISCOVERY_URLS:
        try:
            anchors = links(fetch(url).decode("utf-8","replace"), url).links
            # KTU's current JS shell contains no notice links. A 200 shell is not an empty notice feed.
            current = [notice(href,title,[href]) for href,title,_ in anchors if pdf_url(href) and relevant(title)]
            if current:
                open_listing = True
                rows.extend(current)
        except (OSError, ValueError) as error:
            errors.append(f"{url}: {type(error).__name__}")
    if not open_listing:
        errors.append(DISCOVERY_UNAVAILABLE)
    for entry in configured:
        fields = {key:entry[key] for key in ("officialDate","activeUntil") if key in entry}
        rows.append(notice(entry["url"],entry["title"],entry["pdfs"],entry.get("id"),**fields))
    return rows, errors, open_listing


def read_intake(folder):
    manifest = json.loads((folder/"notices.json").read_text(encoding="utf-8"))
    rows = []
    for item in manifest:
        path = Path(item["file"])
        if path.name != item["file"] or path.suffix.lower() != ".pdf":
            raise ValueError("Intake PDF must be a filename in the intake folder")
        row = notice(item.get("url",PORTAL),item["title"],item.get("pdfs",[]),item["id"],
                     officialDate=item.get("officialDate"),localFile=str(folder/path))
        rows.append(row)
    return rows


def scope(text):
    programme = PROGRAMME.search(text)
    cycle = CYCLE.search(text)
    schemes = set(re.findall(r"(20\d{2})\s+scheme",text,re.I))
    if not programme or not cycle or len(schemes) != 1:
        return None
    return schemes.pop(), int(programme[1]), f"{cycle[1][:3].lower()}-{cycle[2]}"


def document_scope(title):
    if re.search(r"examination calendar",title,re.I):
        kind = "calendar"
    elif re.search(r"\bregistration\b",title,re.I):
        kind = "registration"
    elif re.search(r"\b(?:lab|practical|viva|honou?rs|minor)\b",title,re.I):
        kind = "special-examination"
    elif re.search(r"time\s*table",title,re.I):
        kind = "detailed-timetable"
    else:
        kind = "postponement" if re.search(r"postpon|reschedul|cancell",title,re.I) else "other"

    programme = PROGRAMME.search(title)
    after_programme = title[programme.end():] if programme else ""
    variant = re.match(r"\s*\((WP|PT)\)",after_programme,re.I)
    mode = {"WP":"working-professionals","PT":"part-time"}[variant[1].upper()] if variant else "full-time"
    if not variant and not re.search(r"including|\bIncl\.|/\s*Working Professionals",title,re.I):
        if re.search(r"\bpart[ -]time\b|\(PT\)",title,re.I):
            mode = "part-time"
        elif re.search(r"\bWorking Professionals?\b|\(WP\)",title,re.I):
            mode = "working-professionals"
    categories = re.match(r"\s*(?:\((?:WP|PT)\)\s*)?\(([RSFE, /]+)\)",after_programme,re.I)
    codes = re.split(r"[, /]+",categories[1].upper()) if categories else []
    exam_types = [name for symbol,name in (("R","regular"),("S","supplementary"),("FE","first-examination")) if symbol in codes]
    if not exam_types:
        exam_types = [name for pattern,name in ((r"\bregular\b","regular"),
            (r"\bsupplementary\b","supplementary"),(r"\b(?:first examination|FE)\b","first-examination"))
            if re.search(pattern,title,re.I)]
    at = scope(title)
    return {"documentKind":kind,"programmeMode":mode if programme else None,"examTypes":exam_types,
            **({"scheme":at[0],"semester":at[1],"cycle":at[2]} if at else {})}


def reviewed_rows(sha256):
    capture = json.loads(Path("scripts/ktu-reviewed-s7.json").read_text(encoding="utf-8"))
    if capture["sha256"] != sha256:
        return []
    return [dict(scheme="2019",semester=7,pattern=row["code"],date=capture["sessions"][row["slot"]],
                 start=capture["start"],end=capture["end"],page=row["page"],category="unspecified",
                 slot=row["slot"],name=row["name"]) for row in capture["papers"]]


def deterministic_rows(pages):
    if not pages or not re.search(r"published herewith", pages[0], re.I):
        return []
    cover = scope(pages[0])
    if not cover or re.search(r"\bdraft\b|\btentative\b",pages[0],re.I):
        return []
    scheme, semester, _ = cover
    if scheme != "2024":
        return []
    category = "unspecified"  # R/S scope comes from the verified notice, not a paper row.
    slots, results = {}, []
    for number, page in enumerate(pages[1:],2):
        codes = CODE.findall(page)
        sessions = SESSION.findall(page)
        if len(sessions)>1 or (codes and not sessions and not slots):
            return []
        if sessions:
            slot, value, start, end = sessions[0]
            # The PDF places a few carryover codes before the next slot's rows.
            slots[slot.upper()] = (
                datetime.strptime(re.sub(r"[-/]",".",value), "%d.%m.%Y").date().isoformat(),
                *[datetime.strptime(re.sub(r"\s+","",t).replace(".",":").upper(),"%I:%M%p").strftime("%H:%M")
                  for t in (start,end)])
        for code, name in codes:
            # Continuation-only pages and mixed slot membership are ambiguous in this layout.
            # The source's course suffix selects only a slot independently identified on a page.
            results.append((number,code," ".join(name.split()),sessions[0][0].upper() if sessions else None))
    rows = []
    for number,code,name,observed in results:
        if code.startswith("PE") and semester==5:
            slot = "E"
        elif semester==5 and code[-3:] in {"501","502","503","504"}:
            slot = chr(ord("A")+int(code[-1])-1)
        else:
            # Without an explicit row/slot association, stop and use structured review.
            return []
        if slot not in slots or (observed and abs(ord(slot)-ord(observed))>1):
            return []
        value,start,end = slots[slot]
        rows.append(dict(scheme="2024",semester=semester,pattern=code,date=value,start=start,end=end,
                         page=number,category=category,slot=slot,name=name))
    return rows


def proposals(rows, document):
    scope_metadata = document_scope(document["notice"]["title"])
    if (scope_metadata["documentKind"]!="detailed-timetable" or scope_metadata["programmeMode"]!="full-time"
            or not scope_metadata.get("scheme")):
        return {}, {}, {}
    scheme, semester, cycle = (scope_metadata[key] for key in ("scheme","semester","cycle"))
    same_semester = [row for row in rows if (row["scheme"],row["semester"])==(scheme,semester)]
    mapped, changes, candidates = {}, {}, {}
    root = Path("public/data")
    directory = root/f"ktu/{scheme}/s{semester}"
    # An unknown semester requires an approved programme/course catalogue before branch mapping.
    for file in sorted([*directory.glob("*.json"),*directory.glob("*/*.json")]):
        data = json.loads(file.read_text(encoding="utf-8"))
        if data.get("publication",{}).get("status")!="approved" or data.get("programmeMode","full-time")!="full-time":
            continue
        mode = data.get("selectionMode","regular")
        if mode not in (scope_metadata["examTypes"] or ["regular"]):
            continue
        scoped_rows = [row for row in same_semester if row["category"] in (mode,"unspecified")]
        by_code = {row["pattern"]:row for row in scoped_rows}
        if len(by_code)!=len(scoped_rows):
            continue
        branch = data["branch"]["id"]
        route = "/"+file.relative_to(root).with_suffix("").as_posix()
        key = branch if not data.get("cycle",{}).get("id") else route
        papers = data["exams"]+[paper for group in data["choiceGroups"] for paper in group["options"]]
        old = {paper["code"]:paper for paper in papers}
        matching = [dict(by_code[code], code=code, verifiedName=paper["name"], slot=paper["slot"])
                    for code,paper in old.items() if code in by_code]
        if not matching:
            continue
        mapped[key] = matching
        published_cycle = "-".join([data["cycle"]["label"][:3].lower(),str(data["cycle"].get("year",""))])
        if cycle!=published_cycle:
            continue
        changes[key] = {
            "absentFromSource":sorted(old.keys()-by_code.keys()),
            "changed":[{"code":row["code"],"previous":[old[row["code"]][key] for key in ("date","startTime","endTime")],
                        "proposed":[row["date"],row["start"],row["end"]]} for row in matching
                       if [old[row["code"]][key] for key in ("date","startTime","endTime")]!=
                          [row["date"],row["start"],row["end"]]],
            "titleEvidence":[{"code":row["code"],"previous":row["verifiedName"],"proposed":row["name"]}
                             for row in matching if row.get("name") and
                             row["name"].casefold()!=row["verifiedName"].casefold()],
        }
        matched_slots = {row["code"]:(row["date"],row["start"],row["end"]) for row in matching}
        if len(matching)!=len(old) or data.get("unresolved"):
            continue
        groups = [set(matched_slots[item["code"]] for item in group["options"]) for group in data["choiceGroups"]]
        if any(len(group)!=1 for group in groups):
            continue
        times = sorted(set([matched_slots[paper["code"]] for paper in data["exams"]]+
                           [next(iter(group)) for group in groups]))
        if any(right[:2] < (left[0],left[2]) for left,right in zip(times,times[1:])):
            continue
        for paper in papers:
            evidence = by_code[paper["code"]]
            paper.update(date=evidence["date"],startTime=evidence["start"],endTime=evidence["end"],
                         sourcePages=[evidence["page"]])
        data["publication"] = {"status":"requires-review","classification":document["classification"]}
        data["source"] = {"url": document.get("url"),"noticeUrl":document["notice"]["url"],
                          "sha256":document["sha256"],"documentDate":document["notice"].get("officialDate"),
                          "documentKind":"detailed-timetable",
                          "history":[data["source"]]}
        data["verification"] = {"status":"requires-source-review"}
        candidates[route] = data
    return mapped, changes, candidates
