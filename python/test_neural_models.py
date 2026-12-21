"""Recompute the neural network and CNN answers from the published exercises."""
from fractions import Fraction
from itertools import product
import json
from math import exp, log, log1p
from pathlib import Path
import re
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"
WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen".split()
NUMBER = re.compile(r"-?\d+(?:/\d+|\.\d+)?|\b(?:" + "|".join(WORDS) + r")\b", re.I)


def numbers(text):
    """Read both written counts and small signed quantities in an exercise."""
    return [Fraction(WORDS.index(v) if v in WORDS else v) for v in NUMBER.findall(text.lower())]


def vectors(text):
    return [numbers(row) for row in re.findall(r"\[([\d., -]+)\]", text)]


def derivative(fn, x):
    # Independent check of the authored chain rule via central differences.
    h = Fraction(1, 100000)
    return (fn(x + h) - fn(x - h)) / (2 * h)


def loss(z, label):
    return log1p(exp(z)) - label * z


def windows(row, width, stride=1):
    for i in range(0, len(row) - int(width) + 1, int(stride)):
        yield row[i:i + int(width)]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b, strict=True))


def stopping(losses, patience):
    best = None
    for epoch, value in enumerate(losses, 1):
        if best is None or value < best:
            best, saved = value, epoch
        if epoch - saved == patience:
            return epoch, saved
    raise AssertionError("Training sequence ended before the requested stop")


class NeuralModels(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lessons = {row["id"]: row for name in ("neural", "cnn")
                       for row in json.loads((CONTENT / "intro" / (name + ".json")).read_text())}
        cls.questions = json.loads((CONTENT / "application.json").read_text())

    def prompt(self, name):
        return self.questions["ml-" + name]["prompt"]

    def check_answer(self, name, actual):
        for accepted in self.questions["ml-" + name]["acceptedAnswers"]:
            value = accepted.replace("−", "-")
            if value.startswith("negative "):
                expected = -numbers(value)[0]
            elif value.startswith("."):
                expected = Fraction(value)
            else:
                expected, = numbers(value)
            self.assertAlmostEqual(float(actual), float(expected), places=7, msg=f"{name}: {accepted}")

    def result(self, name, step=-1):
        return self.lessons["ml-" + name]["example"]["trace"][step]["result"]

    def test_odds_and_sigmoid(self):
        wins, total, multiplier = numbers(self.prompt("odds"))
        self.check_answer("odds", wins * multiplier / (wins * multiplier + total - wins))
        factor, start, probability, end = numbers(self.prompt("sigmoid"))
        score = log(probability / (1 - probability)) + (end - start) * log(factor)
        self.check_answer("sigmoid", 1 / (1 + exp(-score)))
        example = self.lessons["ml-sigmoid"]["example"]["prompt"]
        base, gain, target = numbers(example)
        marks = next(k for k in range(100) if gain**k / (base + gain**k) >= target)
        self.assertEqual(numbers(self.result("sigmoid")), [marks])

    def test_binary_loss_and_gradient_step(self):
        label, first, second, base = numbers(self.prompt("log-loss"))
        self.assertEqual(label, 0)
        mean = -(log(1 - first) + log(1 - second)) / 2
        self.check_answer("log-loss", mean / log(base))
        w, b, x, y, _, rate = numbers(self.prompt("log-step"))
        grad = derivative(lambda weight: loss(b + weight*x, y), w)
        self.check_answer("log-step", w - rate * grad)

        sample = self.lessons["ml-log-step"]["example"]["prompt"]
        x, y, w, b, _, rate = numbers(sample)
        dw = derivative(lambda weight: loss(b + weight*x, y), w)
        db = derivative(lambda bias: loss(bias + w*x, y), b)
        for expected, actual in zip(numbers(self.result("log-step")), (w-rate*dw, b-rate*db), strict=True):
            self.assertAlmostEqual(float(expected), actual)

    def test_hidden_and_backpropagated_gradients(self):
        # Remove subscripts before reading the coefficients of the two ReLUs.
        prompt = re.sub(r"h_\d+", "h", self.prompt("hidden"))
        a, b, c, scale, offset, x = numbers(prompt)
        self.check_answer("hidden", max(0, a*x + b) + scale * max(0, x + c) + offset)
        a, v, p, y = numbers(self.prompt("backprop"))
        b = log(p / (1 - p)) - v * max(0, a)
        change = derivative(lambda dc: loss(v * max(0, a + dc) + b, y), 0)
        self.check_answer("backprop", change)
        x, a, v, p, y = numbers(self.lessons["ml-backprop"]["review"]["prompt"])
        b = log(p / (1 - p)) - v * max(0, a)
        change = derivative(lambda dw: loss(v * max(0, a + dw*x) + b, y), 0)
        answer, = numbers(self.lessons["ml-backprop"]["review"]["choices"][0])
        self.assertAlmostEqual(change, float(answer))

    def test_minibatch_and_strict_stopping(self):
        _, n, first, m, second, w, _, w_rate = numbers(self.prompt("minibatch"))
        per_case = [first] * int(n) + [second] * int(m)
        self.check_answer("minibatch", w - w_rate * sum(per_case) / len(per_case))
        patience, *losses = numbers(self.prompt("early-stop"))
        self.check_answer("early-stop", stopping(losses, patience)[0])
        sample = self.lessons["ml-early-stop"]["example"]["prompt"]
        *losses, patience = numbers(sample)
        self.assertEqual(numbers(self.result("early-stop")), list(stopping(losses, patience)))

    def test_grid_axis_order_and_channelwise_products(self):
        total, batch, rows, channels, _ = numbers(self.prompt("image-grid"))
        width, = [w for w in range(1, int(total)+1) if batch * rows * w * channels == total]
        self.check_answer("image-grid", width)
        kernel, image = vectors(self.prompt("local-filter"))
        bias = numbers(self.prompt("local-filter").split("bias of")[1])[0]
        scores = [dot(kernel, view) + bias for view in windows(image, len(kernel))]
        self.check_answer("local-filter", sum(max(0, score) for score in scores))
        example = self.lessons["ml-local-filter"]["example"]["prompt"]
        left, right, u, v = vectors(example)
        bias, = numbers(example.split("Bias is")[1])
        self.assertEqual(numbers(self.result("local-filter")), [dot(left, u) + dot(right, v) + bias])

    def test_enumerate_sites_and_shared_parameters(self):
        h, w, kh, kw, step, _ = numbers(self.prompt("stride"))
        sites = list(product(windows(range(int(h)), kh, step), windows(range(int(w)), kw, step)))
        self.check_answer("stride", len(sites))
        ci, co, h, w, _ = map(int, numbers(self.prompt("sharing")))
        self.check_answer("sharing", sum(1 for _ in product(range(ci), range(co), range(h), range(w))))
        example = self.lessons["ml-sharing"]["example"]["prompt"]
        h, w, ci, co, kh, kw, step, _ = map(int, numbers(example))
        used = [(out, channel, i, j) for _ in windows(range(h), kh, step)
                for _ in windows(range(w), kw, step)
                for out, channel, i, j in product(range(co), range(ci), range(kh), range(kw))]
        self.assertEqual(numbers(self.result("sharing", 1)), [len(set(used)) + co])
        self.assertEqual(numbers(self.result("sharing")), [len(used)])

    def test_pooling_and_receptive_field_by_site_union(self):
        prompt = self.prompt("pooling")
        image, = vectors(prompt)
        width, stride = numbers(prompt)[:2]
        before, after = [sum(max(part) for part in windows(row, width, stride))
                         for row in (image, [0] + image[:-1])]
        self.check_answer("pooling", before - after)
        a, s, b, t, c = numbers(self.prompt("receptive"))
        # Trace the actual positions, without the textbook span recurrence.
        starts = [{i} for i in range(100)]
        for width, stride in [(a, s), (b, t), (c, 1)]:
            starts = [set.union(*part) for part in windows(starts, width, stride)]
        field = starts[0]
        self.check_answer("receptive", max(field) - min(field) + 1)

    def test_worked_pooling_stride_uses_the_right_coordinate_system(self):
        example = self.lessons["ml-receptive"]["example"]
        kernel, stride, pool, step, final, _ = map(int, numbers(example["prompt"]))
        # Reconstruct the filter sites used for one final output. Compare the
        # explanation in both coordinate systems, even when the span is right.
        filter_windows = list(windows(range(100), kernel, stride))
        groups = list(windows(range(len(filter_windows)), pool, step))[:final]
        filter_starts = [group[0] for group in groups]
        pixel_starts = [filter_windows[i][0] for i in filter_starts]
        explanation = example["steps"][1].split("The pool starts at")[1]
        self.assertEqual(numbers(explanation), filter_starts + pixel_starts)
        coverage = {site for group in groups for i in group for site in filter_windows[i]}
        self.assertEqual(numbers(self.result("receptive")), [max(coverage) - min(coverage) + 1])

    def test_shared_weight_and_skip_gradients(self):
        image, upstream = vectors(self.prompt("filter-gradient"))
        def downstream(weight):
            return dot(upstream, [dot([1, weight], view) for view in windows(image, 2)])
        self.check_answer("filter-gradient", derivative(downstream, 0))
        slope, upstream = numbers(self.prompt("residual"))
        self.check_answer("residual", derivative(lambda x: upstream*(x + slope*x), 0))

        kernel, image, upstream = vectors(self.lessons["ml-filter-gradient"]["example"]["prompt"])
        def total(u, bias, middle):
            row = [image[0], middle, image[-1]]
            return dot(upstream, [dot([u, kernel[1]], view) + bias for view in windows(row, 2)])
        args = [kernel[0], 0, image[1]]
        for i, value in enumerate(args):
            slope = derivative(lambda x: total(*args[:i], x, *args[i+1:]), value)
            self.assertEqual(numbers(self.result("filter-gradient", i)), [slope])
