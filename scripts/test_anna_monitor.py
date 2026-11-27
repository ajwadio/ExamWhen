from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch
from tempfile import TemporaryDirectory
import hashlib
import json
from urllib.error import HTTPError
from anna_adapter import discover, HOST, TIMETABLE, NOTIFICATIONS, timing, parse_additions, parse_base, prepare_review
from vtu_monitor import Links, monitor

BASE = f"https://{HOST}/ND2026/UG/aucr2025_rev.pdf"
ADDITION = f"https://{HOST}/PDF_ADDITION_ND26/ADDITIONUGND26.pdf"
MARKUP = {
 TIMETABLE:b'<title>Controller of Examinations</title><a href="ND2026/UG/aucr2025_rev.pdf">B.E./B.Tech./B.Arch.</a>',
 NOTIFICATIONS:b'<title>Controller of Examinations</title><a href="PDF_ADDITION_ND26/ADDITIONUGND26.pdf">Affiliated Nov/Dec 2026 UG additions</a>',
 f"https://{HOST}/robots.txt":b"User-agent: *\nAllow: /",
}
ADD_PAGE = """ANNA UNIVERSITY
TIME TABLE U.G. DEGREE EXAMINATIONS - NOVEMBER/DECEMBER -2026
ADDITIONS
B.E. Agriculture Engineering       R-2017Regulations :
MF8491    Thermodynamics    03     07-DEC-26     :FN
"""


class AnnaTests(TestCase):
    def test_official_html_and_robots(self):
        rows, errors, working = discover(lambda url:MARKUP[url],Links)
        self.assertEqual(working,2)
        self.assertEqual(errors,[])
        self.assertEqual({r["pdfs"][0] for r in rows},{BASE,ADDITION})
        blocked={**MARKUP,f"https://{HOST}/robots.txt":b"User-agent: *\nDisallow: /"}
        rows, errors, working = discover(lambda url:blocked[url],Links)
        self.assertFalse(rows)
        self.assertTrue(errors)
        self.assertFalse(working)

    def test_timing_and_addition(self):
        self.assertEqual(timing("FN: FORENOON (10.00 A.M. TO 01. 00 P.M.)"),{"FN":("10:00","13:00")})
        with patch("anna_adapter.layout_pages",return_value=[ADD_PAGE]):
            regulation,name,sem,row = parse_additions(b"%PDF-addition",ADDITION)[0]
            self.assertEqual((regulation,name,sem),("2017","B.E. Agriculture Engineering",3))
            self.assertEqual((row["code"],row["date"],row["session"],row["startTime"]),("MF8491","2026-12-07","FN",None))

    def test_old_layout_change_preserves_publication(self):
        notice={"url":NOTIFICATIONS,"documentKind":"amendment"}
        with patch("anna_adapter.layout_pages",return_value=["UNRECOGNIZED CORRECTION"]):
            doc={"url":ADDITION,"notice":notice,"sha256":"hash"}
            self.assertEqual(prepare_review(b"%PDF",doc)["status"],"needs-ai-or-manual-transcription")
            with patch("anna_adapter.sdk_review",return_value=[{"code":"MF8491"}]) as model:
                self.assertEqual(prepare_review(b"%PDF",doc,"example-key")["status"],"model-transcription")
                model.assert_called_once()
            with patch("anna_adapter.sdk_review",side_effect=TimeoutError):
                with self.assertRaises(TimeoutError):
                    prepare_review(b"%PDF",doc,"example-key")

    def test_same_url_changed_document_and_independent_state(self):
        with TemporaryDirectory() as temp:
            folder=Path(temp)
            body={**MARKUP,BASE:b"%PDF-1",ADDITION:b"%PDF-addition"}
            with patch("vtu_monitor.fetch",side_effect=lambda url:body[url]),patch("vtu_monitor.delay.sleep"),patch(
                "anna_adapter.prepare_review",return_value={"status":"deterministic-transcription"}
            ) as review:
                state,output=folder/"state.json",folder/"review"
                self.assertFalse(monitor(state,output,1,False,"anna"))
                self.assertFalse(monitor(state,output,1,False,"anna"))
                self.assertEqual(review.call_count,2)
                body[BASE]=b"%PDF-2"
                self.assertFalse(monitor(state,output,1,False,"anna"))
                self.assertEqual(review.call_count,3)
                saved=json.loads(state.read_text())
                self.assertEqual(saved["documents"][hashlib.sha256(BASE.encode()).hexdigest()[:16]]["previousSha256"],
                                 hashlib.sha256(b"%PDF-1").hexdigest())
                self.assertTrue(saved["lastSuccessfulCheck"])
                self.assertEqual(len(list(output.glob("*.json"))),3)


if __name__=="__main__":
    main()
