"""Recompute token and attention exercises from public inputs, without model code."""
from fractions import Fraction
import json
from math import exp, log, sqrt
from pathlib import Path
import re
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"


def pairs(text):
    return [tuple(map(int, row)) for row in re.findall(r"\((-?\d+),(-?\d+)\)", text)]


def merge(tokens, a, b):
    """Apply one ordered merge rule, consuming positions without overlap."""
    result = []
    i = 0
    while i < len(tokens):
        if tokens[i:i+2] == [a, b]:
            result.append(a + b)
            i += 2
        else:
            result.append(tokens[i])
            i += 1
    return result


def weights(scores):
    """Normalize on a nonempty set of visible scores only."""
    shifted = [exp(x - max(scores)) for x in scores]
    return [v / sum(shifted) for v in shifted]


def mix(row, values):
    return sum(weight * v for weight, v in zip(row, values, strict=True))


class AttentionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def read(name):
            return json.loads((CONTENT / name).read_text(encoding="utf-8"))

        cls.lessons = {x["id"]: x for x in read("intro/attention.json")}
        cls.applications = read("application.json")
        cls.tasks = read("challenges.json")["machine-learning"]["challenges"]

    def example(self, name):
        return self.lessons["ml-" + name]["example"]

    def prompt(self, name):
        return self.applications["ml-" + name]["prompt"]

    def check_answer(self, name, actual):
        answers = self.applications["ml-" + name]["acceptedAnswers"]
        self.assertTrue(answers)
        for answer in answers:
            self.assertAlmostEqual(float(answer), actual, places=10, msg=name)

    def test_ordered_merges_and_round_trip(self):
        text = self.prompt("token")
        word, first, second = re.findall(r"\b[A-Z]{2,}\b", text)[:3]
        tokens = merge(list(word), *first)
        reduced = merge(tokens, second, second)
        self.assertEqual("".join(reduced), word)
        self.check_answer("token", len(reduced))

        worked = self.example("token")
        word, *vocabulary = re.findall(r"\b[A-Z]+\b", worked["prompt"].split("First merge")[0])
        ids = list(map(int, re.findall(r"\d+", worked["prompt"])))
        code = dict(zip(vocabulary, ids, strict=True))
        tokens = merge(merge(list(word), "A", "N"), "AN", "A")
        published = list(map(int, re.findall(r"\d+", worked["trace"][-1]["result"])))
        self.assertEqual([code[x] for x in tokens], published)

    def test_shared_embedding_update_and_position_pairing(self):
        text = self.prompt("embedding")
        start, first, second = pairs(text)
        rate = float(re.search(r"step size ([0-9.]+),", text)[1])
        self.check_answer("embedding", start[0] - rate * (first[0] + second[0]))

        text = self.prompt("position")
        coordinate, _, _, left, right = map(int, re.findall(r"-?\d+", text))
        self.check_answer("position", (coordinate + left)**2 + (coordinate + right)**2)

    def test_example_positions_count_from_zero_through_tokenization_and_lookup(self):
        token = self.example("token")
        word = re.search(r"input ([A-Z]+)", token["prompt"])[1]
        positions = [int(x) for x in re.findall(r"\d+", token["steps"][0])]
        self.assertEqual(positions, list(range(len(word))))
        self.assertEqual(["".join(word[i] for i in positions[j:j+2]) for j in (1, 3)], ["AN", "AN"])

        embedding = self.example("embedding")
        sequence = embedding["prompt"].split("The IDs are ")[1].split(".")[0]
        ids = [int(x) for x in sequence.split(", ")]
        target = int(re.search(r"updated row (\d+)", embedding["prompt"])[1])
        contributors = embedding["steps"][1].split(".")[0]
        self.assertEqual([int(x) for x in re.findall(r"\d+", contributors)],
                         [i for i, index in enumerate(ids) if index == target])

    def test_query_key_role_order(self):
        (a, b), key = pairs(self.prompt("qkv"))
        self.check_answer("qkv", mix((a + b, b), key))
        example = self.example("qkv")
        left, right = pairs(example["prompt"])

        def score(reader, source):
            x, y = source
            return mix(reader, (x, 2*y - x))

        forward, backward = (int(s["result"]) for s in example["trace"][1:3])
        self.assertEqual(forward, score(left, right))
        self.assertEqual(backward, score(right, left))
        self.assertNotEqual(forward, backward)

    def test_softmax_shift_and_attention_scale(self):
        text = self.prompt("softmax")
        terms = re.findall(r"(\d+)\+\\ln (\d+)", text)
        row = weights([int(offset) + log(int(n)) for offset, n in terms])
        self.assertAlmostEqual(sum(row), 1)
        self.check_answer("softmax", row[1])
        unshifted = weights([log(int(n)) for _, n in terms])
        for a, b in zip(row, unshifted, strict=True):
            self.assertAlmostEqual(a, b)

        width, first, factor, n, x, y = map(int, re.findall(r"\d+", self.prompt("attention")))
        raw = [first, factor * log(n)]
        self.check_answer("attention", mix(weights([s / sqrt(width) for s in raw]), [x, y]))

    def test_causal_mask_uses_only_visible_denominator(self):
        text = self.prompt("mask")
        reader, a, b, c, x, y, z, start = map(int, re.findall(r"\d+", text))
        visible = reader - start + 1
        scores = [log(a), b, log(c)]
        values = [x, y, z]
        output = mix(weights(scores[:visible]), values[:visible])
        self.check_answer("mask", output)
        self.assertNotAlmostEqual(output, mix(weights(scores)[:visible], values[:visible]))
        example = self.example("mask")
        i, s, t, u, _, _, _, x, y, z, _ = map(int, re.findall(r"\d+", example["prompt"]))
        probs = weights([s, log(t), log(u)])
        wrong = mix(probs[:i+1], [x, y])
        self.assertAlmostEqual(wrong, float(Fraction(example["trace"][-1]["result"].strip("$"))))

    def test_merged_tokens_and_position_table_transfer(self):
        task = next(t for t in self.tasks if "ml-qkv" in t["targets"])
        word = re.search(r"starts from ([A-Z]+),", task["task"])[1]
        tokens = merge(merge(list(word), "A", "B"), "B", "X")
        ids = [("A", "B", "AB", "X", "BX").index(p) for p in tokens]
        self.assertIn(", ".join(map(str, ids)), task["checks"][0])
        first, second, p0, p1, p2, g0, g1, g2 = pairs(task["task"])
        table = {2: first, 3: second}
        for index, sequence in enumerate((ids, ids[::-1]), 1):
            rows = [(table[k][0] + p[0], table[k][1] + p[1])
                    for k, p in zip(sequence, (p0, p1, p2), strict=True)]
            self.assertEqual(pairs(task["checks"][index]), rows + [tuple(map(sum, zip(*rows)))])
        summed = tuple(map(sum, zip(*(g for k, g in zip(ids, [g0, g1, g2], strict=True) if k == 2))))
        self.assertIn(summed, pairs(task["checks"][-1]))

    def test_future_column_cannot_change_visible_context(self):
        task = next(t for t in self.tasks if "ml-mask" in t["targets"])
        text = task["task"]
        width = int(re.search(r"Key width is (\d+)", text)[1])
        base = int(re.search(r"dot products are \$(\d+)", text)[1])
        second, future, changed = [int(a) + int(b)*log(int(c))
                                    for a, b, c in re.findall(r"(\d+)\+(\d+)\\ln (\d+)", text)]
        values = pairs(text)
        self.assertEqual(len(values), 3)
        for step, final in enumerate((future, changed), 2):
            scaled = [score / sqrt(width) for score in (base, second, final)]
            for index, row in ((1, weights(scaled[:2])), (step, weights(scaled)[:2])):
                actual = [mix(row, v) for v in zip(*values[:2])]
                x, y = re.search(r"\(([\d.]+),([\d.]+)\)", task["checks"][index]).groups()
                self.assertAlmostEqual(actual[0], float(x))
                self.assertAlmostEqual(actual[1], float(y))
