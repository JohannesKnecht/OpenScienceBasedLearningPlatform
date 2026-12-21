import json
from pathlib import Path
import unittest

from osblp.course_studio import audit, brief, challenge, prompt_shape, verify
from osblp.course_review import agrees


class StudioTest(unittest.TestCase):
    def test_topic_and_leads(self):
        research = dict(kind="wikipedia-research-map", topic="Light", pages=[
            dict(title="Light", revision_url="url", bibliography_candidates=[
                dict(url="https://example.org"), dict(url="javascript:void(0)")])])
        with self.assertRaises(ValueError):
            brief("Heat", research, audience="first year")
        plan = brief("Light", research, audience="first year")
        self.assertEqual(plan["leads"][0]["unverifiedLinks"], ["https://example.org"])

    def test_variants(self):
        self.assertEqual(prompt_shape("Find x at 11.2 V"), prompt_shape("Find x at 5 V"))

    def test_written_answer_formats(self):
        self.assertTrue(agrees({"acceptedAnswers": ["-5"]}, " −5,0 "))
        self.assertTrue(agrees({"acceptedAnswers": ["str", "string"]}, "String"))
        for response in ("37", "37.0", "037.0", "", None, 37):
            with self.subTest(response=response):
                self.assertFalse(agrees({"acceptedAnswers": ["037"]}, response))

    def test_blind_packet(self):
        item = dict(prompt="Which is even?", choices=["2", "3"], explanation="hidden")
        rows = [dict(id="n", practice=[item], review=item, diagnostic=item)]
        packet = challenge(rows)
        self.assertNotIn("hidden", json.dumps(packet))
        with self.assertRaises(ValueError):
            verify(rows, packet)
        for q in packet["items"]:
            q.update(answer="2", reason="Divisible by two", ambiguous=False)
        self.assertEqual(verify(rows, packet)["agreedItems"], 3)
        q = packet["items"][0]
        for field, value in dict(reason=" ", answer="3", ambiguous=True, prompt="changed",
                                 choices=["2"], id=packet["items"][1]["id"]).items():
            with self.subTest(field=field), self.assertRaises(ValueError):
                verify(rows, dict(packet, items=[dict(q, **{field:value}), *packet["items"][1:]]))
        with self.assertRaises(ValueError):
            verify(rows, dict(packet, items=[q]))
        item["explanation"] = "revised"
        with self.assertRaises(ValueError):
            verify(rows, packet)

    def test_engineering_banks(self):
        content = Path(__file__).resolve().parents[1] / "content"
        concepts = json.loads((content / "engineering/concepts.json").read_text())
        for course in ("engineering-math", "physics-1", "physics-2", "electrical-engineering"):
            with self.subTest(course=course):
                report = audit(content / "workspace.json", course, concepts)
                self.assertEqual(report["candidates"], [])
                self.assertEqual(report["reviewFlags"], [])
                self.assertGreaterEqual(report["itemCount"], 6 * report["lessonCount"])
