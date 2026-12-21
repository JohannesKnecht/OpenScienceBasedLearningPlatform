import re
import unittest
from types import SimpleNamespace as Record
from osblp import audit, cards, graph


class CoreTest(unittest.TestCase):
    def test_graph(self):
        plan = {"first": {"cards": ["c", "a", "b"]}}
        deps = {"a": [], "b": ["a"], "c": ["b"]}
        prior = graph.sequence(plan, deps)
        self.assertEqual(list(prior), ["a", "b", "c"])
        self.assertEqual(prior["c"], {"a", "b"})
        for invalid in [["c"], ["missing"], ["b", "b"]]:
            with self.assertRaises(ValueError):
                graph.sequence(plan, dict(deps, a=invalid))

    def test_symbols(self):
        rule = [{"prefix": "f/", "commands": {"sin": "sine"}}]
        text = {"f/x": r"$\sin(x)$"}
        with self.assertRaises(ValueError):
            graph.check_notation(text, {"sine": set(), "f/x": set()}, rule)
        graph.check_notation(text, {"sine": set(), "f/x": {"sine"}}, rule)

    def test_audit(self):
        block = Record(node_id="b", field="body", raw="alpha", preview=False,
                       known_at=lambda offset: set())
        backend = Record(vocabulary=lambda doc: {}, patterns=lambda register: [],
                         blocks=lambda *args, **kwargs: [block],
                         matches=lambda *args: [(0, 5, {"a"})], visible=str,
                         case_sensitive_alias=lambda term: False, LINK=re.compile("(?!)"))
        doc = {"nodes": {"a": {"type": "definition"}, "b": {"prerequisites": []}}}
        model = Record(pipe=lambda texts, batch_size: ([] for _ in texts))
        def status():
            return audit.analyze(doc, model, backend=backend)["b"]["candidates"][0]["status"]
        self.assertEqual(status(), "unresolved")
        block.known_at = lambda offset: {"a"}
        self.assertEqual(status(), "provided")

    def test_prompt(self):
        cards.validate_prompt("definition", "What is a set?")
        with self.assertRaises(ValueError):
            cards.validate_prompt("exercise", "Calculate x")
