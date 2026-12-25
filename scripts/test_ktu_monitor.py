import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json

import ktu_adapter as ktu
import vtu_monitor as monitor

TITLE = "Detailed Timetable of B.Tech S5 (R) Exam November 2026 (2024 Scheme)"
PDF = "https://ktu.edu.in/example-test.pdf" # Test fixture only, no network request.
COVER = TITLE + " is published herewith."
PAGES = [COVER, "PCITT501 - MACHINE LEARNING\nA 23.11.2026 Monday 1.30pm-4.00pm",
         "PCITT502 - ALGORITHM ANALYSIS AND DESIGN\nB 27.11.2026 Friday 2.00pm-4.30pm"]


class KtuTests(unittest.TestCase):
    def test_source_access(self):
        parse = lambda html,url: monitor.Links(html,url,ktu.official)
        fixture = f'<a href="{PDF}">{TITLE}</a><a href="https://test.example/timetable.pdf">{TITLE}</a>'
        rows, errors, accessible = ktu.discover(lambda url: fixture.encode(),parse,[])
        self.assertTrue(accessible)
        self.assertFalse(errors)
        self.assertEqual(monitor.merge_notices(rows)[rows[0]["id"]]["pdfs"],[PDF])
        _, errors, accessible = ktu.discover(lambda url: b'<noscript>Enable JavaScript</noscript>',parse,[])
        self.assertFalse(accessible)
        self.assertIn("verification flow",errors[-1])

    def test_browser_verification_does_not_mark_a_successful_check(self):
        with TemporaryDirectory() as folder:
            state = Path(folder) / "state.json"
            with patch.object(ktu, "discover", return_value=([], [ktu.DISCOVERY_UNAVAILABLE], False)):
                self.assertEqual(monitor.monitor(state, state.parent / "review", 1, False, "ktu"), 75)
            snapshot = json.loads(state.read_text())
            self.assertEqual(snapshot["discoveryStatus"], "official-listing-unavailable")
            self.assertNotIn("lastSuccessfulCheck", snapshot)
            with patch.object(ktu, "discover", return_value=([], [ktu.DISCOVERY_UNAVAILABLE, "Source failed"], False)):
                self.assertEqual(monitor.monitor(state, state.parent / "review", 1, False, "ktu"), 1)

    def test_deterministic_slots_and_scope(self):
        rows = monitor.validate_rows(ktu.deterministic_rows(PAGES),len(PAGES))
        self.assertEqual([(r["pattern"],r["start"]) for r in rows],[("PCITT501","13:30"),("PCITT502","14:00")])
        self.assertEqual(ktu.deterministic_rows(["Draft "+COVER,*PAGES[1:]]),[])
        self.assertEqual(ktu.deterministic_rows([COVER.replace("2024","2019"),*PAGES[1:]]),[])
        document = {"notice":{"title":TITLE,"url":ktu.PORTAL},"sha256":"abc","classification":"revised","url":PDF}
        changed_row={**rows[0],"date":"2026-11-24"}
        mapped, comparisons, candidates = ktu.proposals([changed_row],document)
        self.assertIn("it",mapped)
        self.assertEqual(comparisons["it"]["changed"][0]["proposed"][0],"2026-11-24")
        self.assertFalse(candidates)
        document["notice"]["title"] = TITLE.replace("November","December")
        self.assertEqual(ktu.proposals([changed_row],document)[1],{})

    def test_intake_preserves_state_and_checks_hash_before_extraction(self):
        with TemporaryDirectory() as temp:
            work=Path(temp)
            (work/"notices.json").write_text(json.dumps([{"id":"test-2026-s5","title":TITLE,"file":"fixture.pdf"}]))
            pdf=work/"fixture.pdf"
            pdf.write_bytes(b"%PDF-fake fixture")
            state, review = work/"state.json", work/"review"
            with patch.object(monitor,"parsed_pdf",return_value=PAGES) as parse, patch.object(monitor.delay,"sleep"):
                self.assertFalse(monitor.monitor(state,review,1,False,"ktu",work))
                self.assertFalse(monitor.monitor(state,review,1,False,"ktu",work))
                self.assertEqual(parse.call_count,1)
                pdf.write_bytes(b"%PDF-fake fixture revised")
                self.assertFalse(monitor.monitor(state,review,1,False,"ktu",work))
                self.assertEqual(parse.call_count,2)
                self.assertEqual(len(list(review.glob("*.json"))),2)
                self.assertFalse(json.loads(state.read_text()).get("lastSuccessfulCheck"))
                self.assertTrue(all(json.loads(item.read_text())["university"]=="ktu" for item in review.glob("*.json")))

    def test_reviewed_s7_matches_both_full_time_modes(self):
        source = json.loads(Path("scripts/ktu-reviewed-s7.json").read_text(encoding="utf-8"))
        rows = monitor.validate_rows(ktu.reviewed_rows(source["sha256"]),9)
        title = "Detailed Timetable of B.Tech S7 (R, S) Exam November 2026 (2019 Scheme) / Working Professionals (R, S)"
        document = {"notice":{"title":title,"url":ktu.PORTAL},"sha256":source["sha256"],"classification":"final-candidate"}
        self.assertEqual(ktu.document_scope(title)["examTypes"],["regular","supplementary"])
        self.assertEqual(ktu.document_scope(title)["scheme"],"2019")
        mapped, changes, candidates = ktu.proposals(rows,document)
        regular = "/ktu/2019/s7/it/november-2026-regular"
        supply = "/ktu/2019/s7/it/november-2026-supplementary"
        self.assertIn(regular,mapped)
        self.assertIn(supply,mapped)
        self.assertEqual(changes[supply]["changed"],[])
        self.assertEqual(candidates[supply]["selectionMode"],"supplementary")
        self.assertNotIn(regular,candidates)  # Slot C needs its own source evidence during revision review.
        document["notice"]["title"] = "Detailed Time Table of B.Tech S7 (PT) (S, FE) Exam November 2026 (2019 Scheme)"
        self.assertEqual(ktu.document_scope(document["notice"]["title"])["examTypes"],["supplementary","first-examination"])
        self.assertEqual(ktu.proposals(rows,document),({},{},{}))

    def test_registration_and_calendar_never_enter_extraction(self):
        with TemporaryDirectory() as temp:
            work=Path(temp)
            (work/"notices.json").write_text(json.dumps([
                {"id":"registration","title":"Exam Registration for B.Tech S6 (S, FE) December 2026 (2019 Scheme)","file":"fixture.pdf"},
                {"id":"calendar","title":"UG Revised Examination Calendar November 2026","file":"fixture.pdf"}]))
            (work/"fixture.pdf").write_bytes(b"%PDF-fake fixture")
            state, review = work/"state.json", work/"review"
            with patch.object(monitor,"parsed_pdf") as parse, patch.object(monitor,"gemini") as gemini, patch.object(monitor.delay,"sleep"):
                self.assertFalse(monitor.monitor(state,review,1,True,"ktu",work))
                parse.assert_not_called()
                gemini.assert_not_called()
            self.assertEqual({item["status"] for item in json.loads(state.read_text())["documents"].values()
                              if item["noticeId"] in {"registration","calendar"}},
                             {"registration-tracked","calendar-tracked"})
            self.assertEqual(list(review.glob("*.json")),[])

    def test_slot_calendar_revision_queues_only_applicable_mapped_routes(self):
        review = json.loads(Path("scripts/ktu-slot-evidence.json").read_text(encoding="utf-8"))
        title = "UG programmes Revised Examination Calendar November 2026 to February 2027 Regular/Supplementary"
        notice = {"title":title,"officialDate":"2026-11-16"}
        accepted = {"sha256":review["calendar"]["sha256"],"notice":notice}
        self.assertEqual(ktu.slot_source_reconciliation(accepted)["status"],"calendar-reviewed-match")
        revised = {**accepted,"sha256":"1"*64}
        changes = ktu.slot_source_reconciliation(revised)
        self.assertEqual(changes["status"],"requires-source-review")
        expected = [
            f'/{f.relative_to(Path("public/data")).with_suffix("").as_posix()}'
            for f in Path("public/data/ktu").rglob("*.json")
            if f.name != "index.json" and f.name != "cycles.json"
            and json.loads(f.read_text(encoding="utf-8")).get("source", {}).get("documentKind") == "slot-wise-calendar"
        ]
        self.assertEqual(len(changes["affectedRoutes"]),len(expected))
        self.assertEqual(set(changes["affectedRoutes"]),set(expected))
        self.assertIn("/ktu/2024/s2/it/january-2027-supplementary",changes["affectedRoutes"])
        self.assertTrue(all("/s7/" not in route for route in changes["affectedRoutes"]))
        notice["officialDate"] = "2026-10-13"
        self.assertEqual(ktu.slot_source_reconciliation(revised)["status"],"calendar-superseded")
        notice["title"] = "UG Examination Calendar April 2027 to May 2027"
        self.assertEqual(ktu.slot_source_reconciliation(revised)["status"],"calendar-tracked")
        notice["curriculumId"] = "it"
        updates = ktu.slot_source_reconciliation(revised)
        expected_it = [route for route in expected if "/2024/" in route and "/it/" in route]
        self.assertEqual(set(updates["affectedRoutes"]),set(expected_it))
        self.assertTrue(all("/2024/" in route and "/it/" in route for route in updates["affectedRoutes"]))

    def test_detailed_reconciliation_keeps_the_slot_route_and_review_gate(self):
        route = "/ktu/2024/s2/it/january-2027-supplementary"
        original = json.loads(Path("public/data"+route+".json").read_text(encoding="utf-8"))
        covering = [{"scheme":"2024","semester":2,"pattern":paper["code"],"date":paper["date"],
                    "start":"14:00","end":"16:30","page":2,"category":"supplementary",
                    "slot":paper["slot"],"name":paper["name"]} for paper in original["exams"]]
        added = {**covering[0],"pattern":"PCITT299","name":"Unassigned fixture paper"}
        document = {"notice":{"title":"Detailed Timetable of B.Tech S2 (S) Exam January 2027 (2024 Scheme)",
                              "url":ktu.PORTAL,"officialDate":"2027-01-01"},
                    "sha256":"1"*64,"classification":"revised","url":PDF,"officialNoticeNumber":"KTU/EX-I/1234/2026"}
        rows = monitor.validate_rows([*covering,added],2)
        _, changes, candidates = ktu.proposals(rows,document)
        self.assertEqual(changes[route]["absentFromSource"],[])
        self.assertIn("PCITT299",changes[route]["unassignedSourcePapers"])
        self.assertTrue(all(row["previous"]=="FN" and row["proposed"]=="AN" for row in changes[route]["sessionChanges"]))
        replacement = candidates[route]
        self.assertEqual(replacement["cycle"],original["cycle"])
        self.assertEqual(replacement["source"]["cycle"],original["source"]["cycle"])
        self.assertEqual(replacement["publication"]["status"],"requires-review")
        self.assertEqual(replacement["source"]["documentKind"],"detailed-timetable")
        self.assertEqual(replacement["source"]["history"][0]["curriculumSource"],original["curriculumSource"])
        self.assertNotIn("coverageNote",replacement)
        self.assertEqual(replacement["exams"][0]["startTime"],"14:00")
        _, changes, candidates = ktu.proposals(rows[1:],document)
        self.assertTrue(changes[route]["absentFromSource"])
        self.assertNotIn(route,candidates)
        document["notice"]["title"] = document["notice"]["title"].replace("January 2027","January 2026")
        self.assertNotIn(route,ktu.proposals(rows,document)[1])


if __name__ == "__main__":
    unittest.main()
