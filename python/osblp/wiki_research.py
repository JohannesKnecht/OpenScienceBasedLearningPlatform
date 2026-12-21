"""Discover public Wikipedia topics and unverified bibliography candidates.

The only network destination is the selected language's Wikipedia Action API.
This tool publishes no teaching content. Wikipedia link edges are not learning
prerequisites, and links to external sources are never opened.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from http.client import HTTPException
import json
import os
import re
import sys
import time
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


_DEFAULT_AGENT = (
    "OSBLP-WikiResearch/1.0 "
    "(https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/issues)"
)
_LANGUAGE = re.compile(r"[a-z]{2,12}(?:-[a-z0-9]{2,12}){0,2}\Z")
_RETRYABLE_HTTP = frozenset({429, 500, 502, 503, 504})
_RETRYABLE_API = frozenset({"maxlag", "ratelimited", "readonly"})
_STOP_WORDS = frozenset(
    "a an and are as at by for from in is of on or the to with "
    "das dem den der die ein eine im in mit oder und vom von zu zur".split()
)
_MAX_BODY = 4 * 1024 * 1024
_WIKI_API_DOC = "https://www.mediawiki.org/wiki/API:Main_page"


class WikiResearchError(RuntimeError):
    """The Wikipedia request could not be completed."""


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        fp.close()
        raise WikiResearchError("Wikipedia API redirect refused.")


def _language(value):
    if not isinstance(value, str) or not _LANGUAGE.fullmatch(value):
        raise ValueError("language must be a Wikipedia language subdomain, such as en or de.")
    return value


def _bounds(name, value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"{name} must be an integer from {low} to {high}.")
    return value


def _retry_after(value):
    if not value:
        return None
    try:
        # Retry-After permits integer seconds or an HTTP date.
        return max(0, int(value))
    except ValueError:
        try:
            stamp = parsedate_to_datetime(value)
            if stamp.tzinfo is None:
                stamp = stamp.replace(tzinfo=timezone.utc)
            return max(0, (stamp - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            return None


class WikiClient:
    """Small sequential read-only Action API client with bounded retry delays."""

    def __init__(self, language="en", *, user_agent=None, opener=None, sleep=time.sleep,
                 retries=2, timeout=8, max_delay=15):
        if user_agent is None:
            user_agent = os.environ.get("OSBLP_WIKIMEDIA_USER_AGENT") or _DEFAULT_AGENT
        if (not isinstance(user_agent, str) or not 1 <= len(user_agent) <= 256
                or not user_agent.isascii() or not all(32 <= ord(ch) < 127 for ch in user_agent)
                or not user_agent.strip()):
            raise ValueError("user_agent must be a descriptive ASCII single-line header.")
        self.language = _language(language)
        self.endpoint = f"https://{self.language}.wikipedia.org/w/api.php"
        self.user_agent = user_agent
        self.opener = opener if opener is not None else build_opener(_NoRedirect())
        self.sleep = sleep
        self.retries = _bounds("retries", retries, 0, 3)
        self.timeout = _bounds("timeout", timeout, 1, 15)
        self.max_delay = _bounds("max_delay", max_delay, 5, 30)

    def request(self, params):
        if params.get("action") not in {"query", "parse"}:
            raise ValueError("Only read-only Wikipedia API requests are supported.")
        params = dict(params, format="json", formatversion=2, maxlag=5, errorformat="plaintext")
        request = Request(self.endpoint + "?" + urlencode(params),
                          headers={"User-Agent": self.user_agent, "Accept": "application/json"})
        for attempt in range(self.retries + 1):
            wait = None
            try:
                with self.opener.open(request, timeout=self.timeout) as response:
                    retry_after = _retry_after(response.headers.get("Retry-After"))
                    raw = response.read(_MAX_BODY + 1)
                if len(raw) > _MAX_BODY:
                    raise WikiResearchError("Wikipedia API response exceeded the size limit.")
                try:
                    payload = json.loads(raw)
                except (ValueError, UnicodeError) as exc:
                    raise WikiResearchError("Wikipedia API did not return valid JSON.") from exc
                if not isinstance(payload, dict):
                    raise WikiResearchError("Wikipedia API response was not a JSON object.")
                if "error" not in payload and not payload.get("errors"):
                    return payload
                error = payload.get("error")
                if not isinstance(error, dict):
                    errors = payload.get("errors")
                    error = errors[0] if isinstance(errors, list) and errors else {}
                code = error.get("code") if isinstance(error, dict) else None
                if not isinstance(code, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,60}", code):
                    code = "unknown"
                reason = "Wikipedia API error: " + code + "."
                if code in _RETRYABLE_API:
                    wait = max(5, retry_after or 0)
            except HTTPError as exc:
                try:
                    reason = f"Wikipedia API returned HTTP {exc.code}."
                    if exc.code in _RETRYABLE_HTTP:
                        minimum = 5 if exc.code == 429 else 2 ** attempt
                        retry_after = _retry_after(exc.headers.get("Retry-After")) if exc.headers else None
                        wait = max(minimum, retry_after or 0)
                finally:
                    exc.close()
            except (URLError, TimeoutError, ConnectionError, HTTPException):
                reason = "Could not reach the Wikipedia API."
                wait = 2 ** attempt
            if wait is None or attempt == self.retries or wait > self.max_delay:
                raise WikiResearchError(reason)
            self.sleep(wait)


class _References(HTMLParser):
    """Collect hrefs from cite_note list items, without retaining any prose."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active_items = []
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "li":
            active = (values.get("id") or "").startswith("cite_note-")
            self.active_items.append(active or bool(self.active_items and self.active_items[-1]))
        elif tag == "a" and self.active_items and self.active_items[-1]:
            if isinstance(values.get("href"), str):
                self.hrefs.append(values["href"])

    def handle_endtag(self, tag):
        if tag == "li" and self.active_items:
            self.active_items.pop()


def _reference_url(value):
    if isinstance(value, dict):
        value = value.get("url") or value.get("*")
    if not isinstance(value, str) or len(value) > 2048 or any(
        c.isspace() or ord(c) < 32 or ord(c) == 127 for c in value
    ):
        return None
    if value.startswith("//"):
        value = "https:" + value
    try:
        url = urlsplit(value)
        if (url.scheme not in {"http", "https"} or not url.hostname
                or url.username is not None or url.password is not None):
            return None
        return url._replace(fragment="").geturl()
    except ValueError:
        return None


def _references(document, limit):
    if not limit:
        return []
    markup = document.get("text", "")
    if isinstance(markup, dict):
        markup = markup.get("*", "")
    parser = _References()
    if isinstance(markup, str):
        parser.feed(markup)
        parser.close()
    external = document.get("externallinks")
    if not isinstance(external, list):
        external = []
    output, seen = [], set()
    for kind, values in (("citation-link", parser.hrefs), ("other-external-link", external)):
        for value in values:
            url = _reference_url(value)
            if url is not None and url not in seen:
                seen.add(url)
                output.append({"url": url, "kind": kind, "verified": False})
                if len(output) == limit:
                    return output
    return output


def _title(value):
    if not isinstance(value, str) or any(ord(char) < 32 for char in value):
        return None
    name = " ".join(unicodedata.normalize("NFC", value).replace("_", " ").split())
    return name if 0 < len(name) <= 300 else None


def _terms(text):
    return set(re.findall(r"[^\W_]+", text.casefold(), flags=re.UNICODE)) - _STOP_WORDS


def _id(value):
    return type(value) is int and value > 0


def _parse(client, page, reference_limit):
    params = {"action": "parse", "redirects": 1, "disablelimitreport": 1,
              "prop": "links|revid"}
    if reference_limit:
        params["prop"] += "|externallinks|text"
    params.update(page)
    document = client.request(params).get("parse")
    if not isinstance(document, dict):
        raise WikiResearchError("Wikipedia API omitted parse metadata.")
    title = _title(document.get("title"))
    page_id, revision = document.get("pageid"), document.get("revid")
    if not title or not _id(page_id) or not _id(revision):
        raise WikiResearchError("Wikipedia API omitted page or revision identity.")
    targets = document.get("links")
    if not isinstance(targets, list):
        targets = []
    links = {
        name for entry in targets
        if isinstance(entry, dict) and entry.get("ns") == 0
        and entry.get("exists", True) is not False
        and (name := _title(entry.get("title") or entry.get("*"))) is not None
    }
    return title, page_id, revision, links, _references(document, reference_limit)


def discover(topic, *, language="en", seed_limit=3, follow_limit=3, reference_limit=20,
             user_agent=None, client=None):
    """Return a JSON-serializable research map for a short public topic.

    At most seed_limit search hits and follow_limit relevant linked titles
    are requested. Link following is one hop from the successfully parsed
    search hits. External URLs are included only as unverified candidates.
    """
    language = _language(language)
    if not isinstance(topic, str) or not 1 <= len(topic.strip()) <= 180 or any(
        ord(ch) < 32 for ch in topic
    ):
        raise ValueError("topic must be a short single-line public research query (1–180 characters).")
    topic = topic.strip()
    seed_limit = _bounds("seed_limit", seed_limit, 1, 8)
    follow_limit = _bounds("follow_limit", follow_limit, 0, 8)
    reference_limit = _bounds("reference_limit", reference_limit, 0, 25)
    if client is None:
        client = WikiClient(language, user_agent=user_agent)
    base = f"https://{language}.wikipedia.org"
    direct = False
    try:
        found = client.request(
            {"action": "query", "list": "search", "srsearch": topic,
             "srnamespace": 0, "srlimit": seed_limit, "srprop": ""}
        ).get("query")
    except WikiResearchError as exc:
        # A saturated search service can still serve the named article. Do
        # not retry other errors here or bypass a rate-limit instruction.
        if "cirrussearch-too-busy-error" not in str(exc) or not _title(topic):
            raise
        found = {"search": []}
        direct = True
    hits = found.get("search") if isinstance(found, dict) else None
    if not isinstance(hits, list):
        raise WikiResearchError("Wikipedia API omitted search hits.")

    warnings, pages, links, title_to_id = [], {}, {}, {}
    seed_ids = set()
    attempted = set()

    def add(params, requested_title, via):
        attempted.add(requested_title)
        try:
            title, page_id, revision, internal, references = _parse(
                client, params, reference_limit
            )
        except WikiResearchError as exc:
            warnings.append({"page": requested_title, "message": str(exc)})
            return None
        title_to_id[title] = title_to_id[requested_title] = page_id
        if page_id not in pages:
            pages[page_id] = {
                "page_id": page_id,
                "title": title,
                "url": base + "/wiki/" + quote(title.replace(" ", "_"), safe=""),
                "revision_id": revision,
                "revision_url": base + "/w/index.php?" + urlencode({"oldid": revision}),
                "discovered_via": via,
                "bibliography_candidates": references,
            }
            links[page_id] = internal
        return page_id

    if direct:
        warnings.append({"page": topic, "message": "Search busy. Used the exact article title."})
        parsed = add({"page": topic}, topic, "direct")
        if parsed is not None:
            seed_ids.add(parsed)

    seen_hits = set()
    for hit in hits[:seed_limit]:
        if not isinstance(hit, dict) or hit.get("ns", 0) != 0:
            continue
        page_id, title = hit.get("pageid"), _title(hit.get("title"))
        if not _id(page_id) or not title or title in attempted or page_id in seen_hits:
            continue
        seen_hits.add(page_id)
        parsed = add({"pageid": page_id}, title, "search")
        if parsed is not None:
            seed_ids.add(parsed)

    topic_terms = _terms(topic)
    candidates = {}
    if follow_limit and topic_terms:
        for from_id in sorted(seed_ids):
            for target in links[from_id]:
                if target not in attempted and target not in title_to_id:
                    overlap = len(topic_terms & _terms(target))
                    if overlap:
                        row = candidates.setdefault(target, [overlap, set()])
                        row[1].add(from_id)
        ranked = sorted(candidates, key=lambda t: (
            -candidates[t][0], -len(candidates[t][1]), t.casefold(), t
        ))
        for title in ranked[:follow_limit]:
            add({"page": title}, title, "article-link")

    edges = {
        (from_id, to_id)
        for from_id, targets in links.items()
        for title in targets
        if (to_id := title_to_id.get(title)) is not None and to_id != from_id
    }
    return {
        "schemaVersion": "1.0",
        "kind": "wikipedia-research-map",
        "topic": topic,
        "language": language,
        "provider": _WIKI_API_DOC,
        "pages": list(pages.values()),
        "discovery_edges": [{"from_page_id": a, "to_page_id": b, "kind": "article-link"}
                            for a, b in sorted(edges)],
        "warnings": warnings,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("topic", help="Public topic to send to Wikipedia's search API.")
    parser.add_argument("--language", default="en")
    parser.add_argument("--seed-limit", default=3, type=int)
    parser.add_argument("--follow-limit", default=3, type=int)
    parser.add_argument("--reference-limit", default=20, type=int)
    parser.add_argument("--user-agent", help="Descriptive agent with a contact URL or address.")
    args = parser.parse_args(argv)
    try:
        result = discover(args.topic, language=args.language, seed_limit=args.seed_limit,
                          follow_limit=args.follow_limit, reference_limit=args.reference_limit,
                          user_agent=args.user_agent)
    except (ValueError, WikiResearchError) as exc:
        print(exc, file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
