from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch
from tempfile import TemporaryDirectory
import json

import vtu_monitor as monitor

REVISED = "https://vtu.ac.in/wp-content/uploads/2026/11/RTT_UG_VII_D26J27_04_11_2026.pdf"
LINK = "https://vtu.ac.in/2026/11/41960/"
TITLE = "Revised Time Table for B.E./B.Tech. Dec.2026/Jan.2027"
FEED = f"""<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<item><title>{TITLE}</title><link>{LINK}</link><pubDate>Thu, 05 Nov 2026 09:06:45 +0000</pubDate>
<content:encoded><![CDATA[<a href="{REVISED}">Read</a>]]></content:encoded></item></channel></rss>""".encode()
ROW = {"scheme":"2022","semester":7,"pattern":"B**701","date":"2026-12-11","start":"14:00","end":"17:00",
       "page":1,"category":"regular"}


class MonitorTests(TestCase):
    def test_feed_and_archive_merge(self):
        from_feed = monitor.parse_feed(FEED)
        archive_page = f'<article><a href="{LINK}" rel="bookmark">{TITLE}</a></article>'.encode()
        from_archive = monitor.parse_archive(archive_page)
        row = monitor.merge_notices(from_feed+from_archive+from_feed)["41960"]
        self.assertEqual(row["pdfs"],[REVISED])
        self.assertEqual(row["rssPublishedAt"],"2026-11-05T09:06:45+00:00")
        self.assertEqual(monitor.classification("Revised Draft Time Table"),"draft")
        self.assertEqual(monitor.classification(TITLE),"revised")
        self.assertEqual(monitor.classification("Time Table for B.E."),"final-candidate")

    def test_wildcards_respect_scheme(self):
        catalogue = json.loads(Path("scripts/vtu-catalogue.json").read_text())
        result = monitor.mapped_rows([ROW,{**ROW,"pattern":"B**714*"},{**ROW,"scheme":"2025"}],catalogue)
        self.assertEqual(len(result),8)
        self.assertEqual(result["cse"][0]["code"],"BCS701")
        self.assertEqual(result["cse"][1]["choiceGroup"],"pec")
        self.assertEqual(result["cse-ds"][0]["code"],"BDS701")
        self.assertTrue(all(row["scheme"]=="2022" for rows in result.values() for row in rows))

    def test_validation_and_deterministic_fallback(self):
        self.assertEqual(len(monitor.validate_rows([ROW,ROW],1)),1)
        for row in ({**ROW,"page":2},{**ROW,"date":"2026-02-30"},{**ROW,"start":"17:01"}):
            with self.assertRaises(ValueError):
                monitor.validate_rows([row],1)
        with self.assertRaises(ValueError):
            monitor.validate_rows([ROW,{**ROW,"date":"2026-12-12"}],1)
        self.assertEqual(monitor.deterministic_rows(["2022 S7 B**701 2026-12-11 14:00-17:00"])[0]["pattern"],"B**701")
        self.assertEqual(monitor.deterministic_rows(["14:00-17:00\nB**701"]),[])

    def test_exam_categories_and_revision_scope(self):
        for title, category in (("Regular exam timetable", "regular"),
                                ("B.E./B.Tech. arrears timetable", "arrear"),
                                ("UG Summer/Makeup Time Table", "makeup"),
                                ("B.E./B.Tech. On-Demand Examination application for backlogs", "on-demand"),
                                ("Regular/arrear semester end timetable", "mixed")):
            self.assertEqual(monitor.vtu_exam_category(title), category)
        self.assertEqual(monitor.validate_rows([{**ROW,"category":"arrear"}],1)[0]["category"],"arrear")
        self.assertTrue(monitor.matching_cycle("2026-dec-2027-jan-regular", TITLE))
        self.assertFalse(monitor.matching_cycle("2025-dec-2026-jan-regular", TITLE))
        mapped = monitor.mapped_rows([ROW,{**ROW,"category":"arrear"}],
                                     json.loads(Path("scripts/vtu-catalogue.json").read_text()))
        document = {"examCategory":"unspecified","notice":{"url":LINK,"title":TITLE}}
        changes = monitor.comparisons(mapped, document)
        self.assertEqual(len(changes),8)
        self.assertEqual(monitor.comparisons(mapped,{**document,"examCategory":"arrear"}),{})
        self.assertEqual(monitor.comparisons(mapped,{**document,"examCategory":"mixed"}),{})
        self.assertEqual(monitor.comparisons(mapped,{**document,"notice":{**document["notice"],
            "url":"https://vtu.ac.in/2026/10/41852/"}}),{})

    def test_draft_and_ode_track_without_extraction(self):
        ode_link = "https://vtu.ac.in/2026/11/12345/"
        ode_pdf = "https://vtu.ac.in/wp-content/uploads/2026/11/ode-test.pdf"
        page = FEED.replace(b"</channel>",f'''<item><title>Application for On-Demand Examination (ODE) for B.E.</title>
            <link>{ode_link}</link><content:encoded><![CDATA[<a href="{ode_pdf}">Read</a>]]></content:encoded></item>
            </channel>'''.encode()).replace(TITLE.encode(),f"Draft {TITLE}".encode())
        with TemporaryDirectory() as temp:
            state, review = Path(temp)/"state.json", Path(temp)/"review"
            def fetch(url):
                return page if url.endswith("feed/") else b"%PDF-mocked"
            with patch.object(monitor,"fetch",side_effect=fetch), patch.object(monitor.delay,"sleep"), patch.object(
                monitor,"load_json",side_effect=lambda path,fallback:
                    json.loads(path.read_text()) if path != Path("scripts/vtu-seed.json") and path.exists() else fallback
            ), patch.object(monitor,"parsed_pdf") as parsed_pdf, patch.object(monitor,"gemini") as gemini:
                self.assertFalse(monitor.monitor(state,review,0,True))
                parsed_pdf.assert_not_called()
                gemini.assert_not_called()
            self.assertEqual({doc["status"] for doc in json.loads(state.read_text())["documents"].values()},
                             {"draft-tracked","on-demand-notice-tracked"})
            self.assertEqual(list(review.glob("*.json")),[])

    def test_change_hash_and_persistence(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            state, review = folder/"state.json", folder/"review"
            pdf = b"%PDF-mocked"
            def fetch(url):
                if url.endswith("feed/"):
                    return FEED
                if url == REVISED:
                    return pdf
                return b""
            with patch.object(monitor,"fetch",side_effect=fetch), patch.object(monitor.delay,"sleep"), patch.object(
                monitor,"load_json",side_effect=lambda path,fallback:
                    json.loads(path.read_text()) if path != Path("scripts/vtu-seed.json") and path.exists() else fallback
            ), patch.object(monitor,"parsed_pdf",return_value=[""]), patch.object(
                monitor,"local_setting",side_effect=lambda key,default=None: "placeholder" if key=="GEMINI_API_KEY" else default
            ), patch.object(monitor,"gemini",return_value=[ROW]) as gemini:
                self.assertFalse(monitor.monitor(state,review,2,True))
                self.assertFalse(monitor.monitor(state,review,2,True))
                self.assertEqual(gemini.call_count,1)
                pdf += b"-changed"
                self.assertFalse(monitor.monitor(state,review,2,True))
                self.assertEqual(gemini.call_count,2)
                self.assertEqual(len(list(review.glob("*.json"))),2)
                self.assertTrue(any(json.loads(p.read_text())["previousSha256"] for p in review.glob("*.json")))

    def test_relevant_handles_hyphenated_timetable_and_reschedule(self):
        self.assertTrue(monitor.relevant("Revised Time-Table for B.E./B.Tech. Dec.2026/Jan.2027"))
        self.assertTrue(monitor.relevant("Rescheduling of UG/PG Examinations scheduled on 15/01/2027"))
        self.assertTrue(monitor.relevant("Postponement of B.E. Examinations"))
        self.assertTrue(monitor.relevant("Corrigendum for UG Examination scheduled on 15/01/2027"))
        self.assertFalse(monitor.relevant("Rescheduling of MBA Examinations"))

    def test_gemini_failure_falls_back_without_failing_run(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            state, review = folder/"state.json", folder/"review"
            def fetch(url):
                return FEED if url.endswith("feed/") else b"%PDF-mocked"
            with patch.object(monitor,"fetch",side_effect=fetch), patch.object(monitor.delay,"sleep"), patch.object(
                monitor,"load_json",side_effect=lambda path,fallback:
                    json.loads(path.read_text()) if path != Path("scripts/vtu-seed.json") and path.exists() else fallback
            ), patch.object(monitor,"parsed_pdf",return_value=[""]), patch.object(
                monitor,"local_setting",side_effect=lambda key,default=None: "placeholder" if key=="GEMINI_API_KEY" else default
            ), patch.object(monitor,"gemini",side_effect=TimeoutError("timed out")):
                self.assertFalse(monitor.monitor(state,review,2,True))
            docs = list(json.loads(state.read_text())["documents"].values())
            self.assertEqual(docs[0]["status"],"needs-ai-or-manual-transcription")
            reviews = list(review.glob("*.json"))
            self.assertEqual(len(reviews),1)
            self.assertEqual(json.loads(reviews[0].read_text())["status"],"needs-ai-or-manual-transcription")

    def test_attachments_article_only_skips_nav_pdfs(self):
        nav = '<nav><a href="https://vtu.ac.in/pdf/affiliation/AntiRagging.pdf">Anti</a><a href="https://vtu.ac.in/wp-content/uploads/2021/10/details.pdf">Dead</a></nav>'
        body = f'<article><div class="entry-content"><a href="{REVISED}">TT</a></div></article>'
        page = f"<html><body>{nav}{body}<footer>{nav}</footer></body></html>"
        self.assertEqual(monitor.attachments(page, LINK, article_only=True), [REVISED])
        self.assertEqual(monitor.attachments(f'<p><a href="{REVISED}">TT</a></p>', LINK), [REVISED])

    def test_gemini_invalid_rows_dedupe_and_retry_cap(self):
        bad_row = {**ROW, "date": "2026-02-30"}
        link2 = "https://vtu.ac.in/2026/11/41961/"
        feed2 = FEED.replace(b"</channel>",
            f'<item><title>{TITLE}</title><link>{link2}</link><content:encoded><![CDATA[<a href="{REVISED}">Read</a>]]></content:encoded></item></channel>'.encode())
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            state, review = folder/"state.json", folder/"review"
            def fetch(url):
                return feed2 if url.endswith("feed/") else b"%PDF-mocked"
            with patch.object(monitor,"fetch",side_effect=fetch), patch.object(monitor.delay,"sleep"), patch.object(
                monitor,"load_json",side_effect=lambda path,fallback:
                    json.loads(path.read_text()) if path != Path("scripts/vtu-seed.json") and path.exists() else fallback
            ), patch.object(monitor,"parsed_pdf",return_value=[""]), patch.object(
                monitor,"local_setting",side_effect=lambda key,default=None: "placeholder" if key=="GEMINI_API_KEY" else default
            ), patch.object(monitor,"gemini",return_value=[bad_row]) as gemini:
                self.assertFalse(monitor.monitor(state,review,0,True))
                self.assertEqual(gemini.call_count,1)  # deduped across two notices in the same run
                self.assertFalse(monitor.monitor(state,review,0,True))
                self.assertEqual(gemini.call_count,2)  # retried once on next run
                self.assertFalse(monitor.monitor(state,review,0,True))
                self.assertEqual(gemini.call_count,2)  # capped after 2 failures
            doc = next(iter(json.loads(state.read_text())["documents"].values()))
            self.assertEqual(doc["status"],"needs-ai-or-manual-transcription")
            self.assertEqual(doc["aiAttempts"],2)

    def test_fetch_bounds_attempts_and_retry_after(self):
        from urllib.error import HTTPError
        error = HTTPError(REVISED, 429, "Too Many Requests", {"Retry-After": "60"}, None)
        with patch.object(monitor.OPENER,"open",side_effect=error) as opener, patch.object(monitor.delay,"sleep") as sleep:
            with self.assertRaises(HTTPError):
                monitor.fetch(REVISED)
            self.assertEqual(opener.call_count,2)
            self.assertEqual(sleep.call_count,1)
            self.assertLessEqual(sleep.call_args.args[0],10)


if __name__ == "__main__":
    main()
