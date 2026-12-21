from contextlib import redirect_stderr, redirect_stdout
import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from osblp.wiki_research import WikiClient, WikiResearchError, _NoRedirect, discover, main


def parsed(title, page_id, revision, *, links=(), external=(), markup=""):
    return {"parse": {
        "title": title, "pageid": page_id, "revid": revision, "text": markup,
        "links": [{"ns": 0, "title": value} if isinstance(value, str) else value for value in links],
        "externallinks": list(external),
    }}


class StubClient:
    def __init__(self, hits, pages):
        self.hits, self.pages = hits, pages
        self.calls = []

    def request(self, params):
        self.calls.append(params)
        if params["action"] == "query":
            return {"query": {"search": self.hits, "searchinfo": {"totalhits": len(self.hits)}}}
        key = params.get("pageid", params.get("page"))
        page = self.pages[key]
        if isinstance(page, Exception):
            raise page
        return page


class Response(io.BytesIO):
    def __init__(self, payload, headers=None):
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        super().__init__(data)
        self.headers = headers or {}


class Opener:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.calls = []

    def open(self, request, timeout):
        self.calls.append((request, timeout))
        response = next(self.responses)
        if isinstance(response, Exception):
            raise response
        return response


def error(code, retry_after):
    return HTTPError("https://en.wikipedia.org/w/api.php", code, "", {"Retry-After": retry_after},
                     io.BytesIO())


class WikiTransportTest(unittest.TestCase):
    def test_fixed_endpoint_identification_and_retry_after(self):
        opener = Opener([
            error(429, "7"),
            Response({"errors": [{"code": "maxlag"}]}, {"Retry-After": "2"}),
            Response({"query": {"search": []}}),
        ])
        waits = []
        client = WikiClient("de", opener=opener, sleep=waits.append,
                            user_agent="OSBLP test (https://example.com/contact)")
        answer = client.request({"action": "query", "list": "search", "srsearch": "x & y"})
        self.assertEqual(answer, {"query": {"search": []}})
        self.assertEqual(waits, [7, 5])
        self.assertEqual(len(opener.calls), 3)
        request, timeout = opener.calls[0]
        parts = urlsplit(request.full_url)
        query = parse_qs(parts.query)
        self.assertEqual((parts.scheme, parts.netloc, parts.path), ("https", "de.wikipedia.org", "/w/api.php"))
        self.assertEqual(query["srsearch"], ["x & y"])
        self.assertEqual(query["maxlag"], ["5"])
        self.assertEqual(query["formatversion"], ["2"])
        self.assertIn("https://example.com/contact", request.get_header("User-agent"))
        self.assertEqual(timeout, 8)

    def test_long_retry_after_and_http_redirect_do_not_retry(self):
        waits = []
        opener = Opener([error(503, "60")])
        with self.assertRaisesRegex(WikiResearchError, "HTTP 503"):
            WikiClient(opener=opener, sleep=waits.append).request({"action": "query"})
        self.assertEqual(waits, [])
        self.assertEqual(len(opener.calls), 1)
        handle = io.BytesIO()
        with self.assertRaisesRegex(WikiResearchError, "redirect refused"):
            _NoRedirect().redirect_request(None, handle, 301, "", {}, "https://example.com/")
        self.assertTrue(handle.closed)

    def test_retry_budget_and_malformed_response(self):
        opener = Opener([error(503, "1"), error(503, "1"), error(503, "1")])
        waits = []
        with self.assertRaisesRegex(WikiResearchError, "HTTP 503"):
            WikiClient(opener=opener, sleep=waits.append).request({"action": "query"})
        self.assertEqual(len(opener.calls), 3)
        self.assertEqual(waits, [1, 2])
        with self.assertRaisesRegex(WikiResearchError, "valid JSON"):
            WikiClient(opener=Opener([Response(b"not JSON")])).request({"action": "query"})

    def test_rejects_non_read_only_action_and_bad_language(self):
        with self.assertRaisesRegex(ValueError, "read-only"):
            WikiClient(opener=Opener([])).request({"action": "edit"})
        with self.assertRaisesRegex(ValueError, "language"):
            WikiClient("en.example.com")
        with self.assertRaisesRegex(ValueError, "user_agent"):
            WikiClient(user_agent="invalid\nheader")


class WikiDiscoveryTest(unittest.TestCase):
    def test_single_hop_relevance_with_citation_provenance(self):
        client = StubClient(
            [
                {"pageid": 8, "ns": 0, "title": "Photosynthesis", "snippet": "DO NOT COPY SNIPPET"},
                {"pageid": 9, "ns": 0, "title": "Too many returned search results"},
            ],
            {
                8: parsed(
                    "Photosynthesis", 8, 201,
                    links=["Leaf", "Photosynthesis proteins",
                           {"ns": 1, "title": "Talk:Photosynthesis"},
                           {"ns": 0, "title": "Photosynthesis missing", "exists": False}],
                    external=["https://example.net/article#different", "//example.org/archive",
                              "javascript:alert(1)", "https://someone:password@example.org/"],
                    markup=('<span>ARTICLE BODY MUST NOT APPEAR.</span>'
                            '<li id="cite_note-paper-1"><span>REFERENCE PROSE MUST NOT APPEAR.</span>'
                            '<a href="https://example.net/article#toc">A paper</a></li>'
                            '<a href="https://elsewhere.invalid/body-only">A random anchor</a>'),
                ),
                "Photosynthesis proteins": parsed(
                    "Protein complexes in photosynthesis", 18, 336,
                    links=["Photosynthesis", "Photosynthesis pigments"],
                ),
            },
        )
        result = discover("photosynthesis", seed_limit=1, follow_limit=1, reference_limit=7, client=client)
        self.assertEqual([p["page_id"] for p in result["pages"]], [8, 18])
        self.assertEqual([p["revision_id"] for p in result["pages"]], [201, 336])
        self.assertTrue(result["pages"][0]["revision_url"].endswith("?oldid=201"))
        self.assertEqual(result["pages"][0]["bibliography_candidates"], [
            {"url": "https://example.net/article", "kind": "citation-link", "verified": False},
            {"url": "https://example.org/archive", "kind": "other-external-link", "verified": False},
        ])
        self.assertEqual(len(client.calls), 3)
        self.assertNotIn("Photosynthesis pigments", repr(client.calls))
        self.assertEqual(result["discovery_edges"], [
            {"from_page_id": 8, "to_page_id": 18, "kind": "article-link"},
            {"from_page_id": 18, "to_page_id": 8, "kind": "article-link"},
        ])
        wire = json.dumps(result)
        for marker in ["SNIPPET", "ARTICLE BODY", "REFERENCE PROSE", "elsewhere.invalid",
                       "password", "prerequisite"]:
            self.assertNotIn(marker, wire)

    def test_partial_failures_and_zero_reference_budget(self):
        client = StubClient(
            [{"pageid": 1, "title": "Copper"}, {"pageid": 2, "title": "Copper refining"}],
            {1: WikiResearchError("Wikipedia API omitted page or revision identity."),
             2: parsed("Copper refining", 2, 3, external=["https://example.org/"])},
        )
        result = discover("copper", seed_limit=2, follow_limit=0, reference_limit=0, client=client)
        self.assertEqual([p["page_id"] for p in result["pages"]], [2])
        self.assertEqual(result["pages"][0]["bibliography_candidates"], [])
        self.assertEqual(result["warnings"][0]["page"], "Copper")
        self.assertEqual(client.calls[2]["prop"], "links|revid")

    def test_limits_are_checked_before_search(self):
        client = StubClient([], {})
        for params in [{"seed_limit": 0}, {"follow_limit": 9}, {"reference_limit": -1},
                       {"seed_limit": True}, {"language": "../en"}]:
            with self.assertRaises(ValueError):
                discover("Python", client=client, **params)
        self.assertEqual(client.calls, [])


class WikiCliTest(unittest.TestCase):
    def test_writes_json_on_success_and_error_on_invalid_arguments(self):
        client = StubClient([], {})
        with patch("osblp.wiki_research.WikiClient", return_value=client), redirect_stdout(io.StringIO()) as out:
            self.assertEqual(main(["python", "--seed-limit", "1"]), 0)
        self.assertEqual(json.loads(out.getvalue())["pages"], [])
        with redirect_stderr(io.StringIO()) as err:
            self.assertEqual(main(["python", "--follow-limit", "100"]), 1)
        self.assertIn("follow_limit", err.getvalue())


if __name__ == "__main__":
    unittest.main()


class DirectTitle(unittest.TestCase):
    def test_saturated_search_can_still_resolve_the_requested_article(self):
        client = WikiClient("en", opener=Opener([
            Response({"error": {"code": "cirrussearch-too-busy-error"}}), Response(parsed("Light", 1, 123))]))
        result = discover("Light", client=client)
        self.assertEqual(result["pages"][0]["discovered_via"], "direct")
        self.assertEqual(result["pages"][0]["revision_id"], 123)
        self.assertTrue(result["warnings"])
