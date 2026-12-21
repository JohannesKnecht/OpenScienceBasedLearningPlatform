"""Recompute Transformer examples and independent responses from the published prompts."""
from fractions import Fraction
from itertools import product
import json
from math import exp, log, sqrt
from pathlib import Path
import re
from statistics import mean, pvariance
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"
WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split()
NUMBER = re.compile(r"-?\d+(?:/\d+|\.\d+)?|\b(?:" + "|".join(WORDS) + r")\b", re.I)


def numbers(text):
    return [Fraction(WORDS.index(v) if v in WORDS else v) for v in NUMBER.findall(text.lower())]


def vectors(text):
    return [numbers(row) for row in re.findall(r"\(([-\d, /]+)\)", text)]


def dot(x, y):
    return sum(a * b for a, b in zip(x, y, strict=True))


def add(x, y):
    return [a + b for a, b in zip(x, y, strict=True)]


def layer_norm(row, epsilon):
    scale = sqrt(pvariance(row) + epsilon)
    return [(v - mean(row)) / scale for v in row]


def cache_size(layers, heads, width, length):
    """Enumerate saved scalar slots separately for keys and values."""
    return sum(1 for _ in product(range(layers), range(heads), ("K", "V"),
                                  range(length), range(width)))


class TransformerAnswers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rows = json.loads((CONTENT / "intro/transformer.json").read_text(encoding="utf-8"))
        cls.bank = {r["id"][3:]: r for r in rows}
        cls.written = json.loads((CONTENT / "application.json").read_text(encoding="utf-8"))

    def prompt(self, name):
        return self.written["ml-" + name]["prompt"]

    def check_answer(self, name, actual):
        answers = self.written["ml-" + name]["acceptedAnswers"]
        self.assertTrue(answers)
        for text in answers:
            expected, = numbers(text)
            self.assertAlmostEqual(float(actual), float(expected), msg=f"{name}: {text}")

    def example(self, name):
        ex = self.bank[name]["example"]
        return ex["prompt"], [t["result"] for t in ex["trace"]]

    def test_head_weights_then_ordered_concatenation(self):
        first, second, projection = vectors(self.prompt("multihead"))
        self.check_answer("multihead", dot(first + second, projection))
        self.assertNotEqual(dot(first + second, projection), dot(second + first, projection))
        prompt, trace = self.example("multihead")
        a_weights, b_weights = vectors(prompt)
        a_values, b_values = map(numbers, re.findall(r"on values \$(.*?)\$", prompt))
        a, b = dot(a_weights, a_values), dot(b_weights, b_values)
        self.assertEqual(numbers(trace[0]), [a])
        self.assertEqual(numbers(trace[1]), [a, b])
        self.assertIn("(a+2b,a-b)", prompt)
        self.assertEqual(numbers(trace[2]), [a + 2*b, a - b])
        review = self.bank["multihead"]["review"]
        heads, width, out = map(int, numbers(review["prompt"]))
        slots = list(product(range(heads), range(width), range(out)))
        self.assertEqual(numbers(review["choices"][0]), [len(slots)])

    def test_shared_mlp_and_residual_branches(self):
        in_width, hidden, out_width, bias = map(int, numbers(self.prompt("feedforward")))
        slots = [(layer, src, dest)
                 for layer, (a, b) in enumerate(((in_width, hidden), (hidden, out_width)))
                 for src in range(a + bias) for dest in range(b)]
        self.check_answer("feedforward", len(slots))
        prompt, trace = self.example("feedforward")
        for (x, y), answer in zip(vectors(prompt), trace[1:], strict=True):
            # Two complementary ReLUs yield absolute and signed coordinate gaps.
            self.assertEqual(numbers(answer), [abs(x-y), x-y])
        count, *branches = map(int, numbers(self.prompt("transformer").split(". Each branch")[0]))
        self.check_answer("transformer", sum(sum(branches) for _ in range(count)))
        prompt, trace = self.example("transformer")
        x, branch = vectors(prompt)
        residual = add(x, branch)
        identity = layer_norm(residual, 1e-5)
        self.assertEqual([numbers(s) for s in trace], [residual, identity, add(residual, identity)])
        self.assertNotEqual(residual, identity, "A shortcut through the normalized row must fail")

    def test_layer_normalization_uses_all_coordinates_and_protects_constant_rows(self):
        prompt = self.prompt("normalize")
        row, = vectors(prompt)
        epsilon, gain, shift = numbers(prompt.split(r"\epsilon=")[1])
        self.check_answer("normalize", gain * layer_norm(row, epsilon)[1] + shift)
        prompt, trace = self.example("normalize")
        row, branch, gains, shifts = vectors(prompt)
        epsilon = numbers(prompt.split(r"\epsilon=")[1])[0]
        u = add(row, branch)
        self.assertEqual(numbers(trace[0]), [v - mean(u) for v in u])
        self.assertEqual(numbers(trace[1]), [sqrt(pvariance(u) + epsilon)])
        z = layer_norm(u, epsilon)
        self.assertEqual(numbers(trace[2]), add([v*g for v, g in zip(z, gains, strict=True)], shifts))
        self.assertEqual(layer_norm([v+7 for v in u], epsilon), z)
        item = self.bank["normalize"]["practice"][2]
        row, = vectors(item["prompt"])
        self.assertEqual(layer_norm(row, 1e-5), numbers(item["choices"][0]))

    def test_next_token_targets_stop_at_a_record_boundary(self):
        _, first, second = map(int, numbers(self.prompt("next-token").split(". How")[0]))
        pairs = [(token, token + 1) for size in (first, second) for token in range(size - 1)]
        self.check_answer("next-token", len(pairs))
        prompt, trace = self.example("next-token")
        tokens = re.search(r"START, .*?, STOP", prompt).group().split(", ")
        probabilities = numbers(prompt.split("$")[1])
        self.assertEqual(len(probabilities), len(tokens[1:]))
        self.assertEqual(numbers(trace[0]), [len(tokens) - 1])
        losses = [-log(p) for p in probabilities]
        for actual, answer in zip((sum(losses), mean(losses)), trace[1:], strict=True):
            coefficient, base = numbers(answer)
            self.assertAlmostEqual(actual, coefficient * log(base))
        review = self.bank["next-token"]["review"]
        _, n, m, loss_a, loss_b = numbers(review["prompt"])
        pooled = [loss_a] * int(n) + [loss_b] * int(m)
        self.assertEqual(numbers(review["choices"][0]), [mean(pooled)])

    def test_temperature_and_sample_boundaries(self):
        _, base, other, temp = numbers(self.prompt("decode"))
        weights = [exp(score / temp) for score in (log(base), other)]
        self.check_answer("decode", weights[0] / sum(weights))
        prompt, trace = self.example("decode")
        base, other, temp, draw = numbers(prompt)
        weights = [exp(score / temp) for score in (log(base), other)]
        for actual, expected in zip(weights, numbers(trace[0]), strict=True):
            self.assertAlmostEqual(actual, float(expected))
        p = weights[0] / sum(weights)
        self.assertAlmostEqual(p, float(numbers(trace[1])[0]))
        self.assertEqual(trace[2], "A" if draw < p else "B")
        boundary = self.bank["decode"]["practice"][2]
        p, q, _, draw = numbers(boundary["prompt"])
        self.assertEqual(draw, p)
        self.assertLess(draw, p+q)
        self.assertEqual(boundary["choices"][0], "The second")

    def test_cached_attention_only_needs_one_new_query_per_head(self):
        self.check_answer("context-cost", cache_size(*map(int, numbers(self.prompt("context-cost")))))
        prompt, trace = self.example("context-cost")
        layers, heads, width, stored, length = map(int, numbers(prompt))
        self.assertEqual(length, stored + 1)
        self.assertEqual(numbers(trace[0]), [cache_size(layers, heads, width, stored)])
        pairs = list(product(range(layers), range(heads), range(length), range(length)))
        self.assertEqual(numbers(trace[1]), [sum(q == stored for _, _, q, k in pairs)])
        self.assertEqual(numbers(trace[2]), [len(pairs)])
        item = self.bank["context-cost"]["practice"][1]
        n, = map(int, numbers(item["prompt"]))
        self.assertEqual(numbers(item["choices"][0]), [sum(k <= q for q, k in product(range(n), repeat=2))])

    def challenge(self, target):
        tasks = json.loads((CONTENT / "challenges.json").read_text(encoding="utf-8"))
        task, = [r for r in tasks["machine-learning"]["challenges"] if target in r["targets"]]
        return task["task"], task["checks"]

    def test_head_averaging_erases_a_contrast_in_the_transfer_task(self):
        prompt, checks = self.challenge("ml-transformer")
        x, weights_a, weights_b = vectors(prompt)
        values = numbers(re.search(r"scalar values \$(.*?)\$", prompt).group(1))
        epsilon = numbers(prompt.split(r"\epsilon=")[1])[0]
        a, b = [dot(weights, values) for weights in (weights_a, weights_b)]

        def block(first, second):
            u = add(x, [first-second, second-first])
            return add(u, [max(0, v) for v in layer_norm(u, epsilon)])

        original = block(a, b)
        averaged = block(mean((a, b)), mean((a, b)))
        self.assertNotEqual(original, averaged)
        self.assertEqual(original, vectors(checks[1])[-1])
        self.assertEqual(averaged, vectors(checks[2])[-1])

    def test_shifted_forecast_and_cache_growth_in_the_transfer_task(self):
        prompt, checks = self.challenge("ml-context-cost")
        probs = numbers(prompt.split("$")[1])
        base, denominator = map(int, re.search(r"\\ln\((\d+)\)/(\d+)", checks[0]).groups())
        self.assertAlmostEqual(mean(-log(p) for p in probs), log(base)/denominator)
        length, layers, heads, width = map(int, numbers(prompt.split("a server stores")[1]))
        for n, check in zip((length, 2*length), checks[2:], strict=True):
            count = cache_size(layers, heads, width, n)
            comparisons = sum(1 for _ in product(range(layers), range(heads), range(n+1)))
            self.assertIn(f"{count}$", check)
            self.assertIn(f"{comparisons}$", check)
