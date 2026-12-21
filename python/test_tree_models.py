"""Recompute the tree and validation exercises from their public inputs."""
from fractions import Fraction
from itertools import product
import json
from pathlib import Path
import re
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"
WORDS = dict(zip(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen "
    "fourteen fifteen sixteen seventeen eighteen".split(), range(19), strict=True,
))
WORDS.update({"no": 0, "none": 0, "twenty-five": 25, "thirty-six": 36, "thirty": 30, "fifty": 50})


def number(word):
    return Fraction(WORDS.get(word.lower(), word))


def numbers(text):
    tokens = re.findall(r"[a-z]+|[0-9]+", text.lower())
    return [int(number(t)) for t in tokens if t.isdigit() or t in WORDS]


def impurity(positives, negatives):
    """Count disagreeing ordered pairs of row labels, with replacement."""
    labels = [1] * positives + [0] * negatives
    return Fraction(sum(a != b for a, b in product(labels, repeat=2)), len(labels)**2)


def exact_probability(a, b):
    """Enumerate both tails. Ties must not be counted twice."""
    m = a + b
    outcomes = product((-1, 1), repeat=m)
    return Fraction(sum(abs(sum(seq)) >= abs(a - b) for seq in outcomes), 2**m)


class TreeModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.apps = json.loads((CONTENT / "application.json").read_text(encoding="utf-8"))
        bank = json.loads((CONTENT / "challenges.json").read_text(encoding="utf-8"))
        cls.tasks = {t["title"]: t for t in bank["machine-learning"]["challenges"]}

    def check_answers(self, key, expected):
        self.assertEqual({number(s) for s in self.apps[key]["acceptedAnswers"]}, {expected})

    def test_error_gap_uses_distinct_denominators(self):
        fit_errors, fit_size, test_errors, test_size = numbers(self.apps["ml-majority"]["prompt"])
        gap = Fraction(test_errors, test_size) - Fraction(fit_errors, fit_size)
        self.check_answers("ml-majority", 100 * gap)

    def test_leaf_predictions_and_gini(self):
        pairs = re.findall(r"\((\d+),(\d+)\)", self.apps["ml-tree"]["prompt"])
        self.assertEqual(len(pairs), 3)
        self.check_answers("ml-tree", sum(min(int(a), int(b)) for a, b in pairs))
        pos, neg, left_pos, left_neg = numbers(self.apps["ml-gini"]["prompt"])
        left = (left_pos, left_neg)
        right = (pos - left_pos, neg - left_neg)
        weighted = sum(impurity(*child) * sum(child) for child in (left, right)) / (pos + neg)
        self.check_answers("ml-gini", impurity(pos, neg) - weighted)

    def test_both_pruning_scores_tie(self):
        full, errors, n, small, more = numbers(self.apps["ml-pruning"]["prompt"])
        self.assertGreater(full, small)
        self.assertGreater(more, errors)
        alpha = Fraction(more - errors, n * (full - small))
        self.check_answers("ml-pruning", alpha)
        self.assertEqual(Fraction(errors, n) + full * alpha, Fraction(more, n) + small * alpha)

    def test_cross_validation_and_delayed_group_labels(self):
        settings, folds, winners = numbers(self.apps["ml-folds"]["prompt"])
        self.check_answers("ml-folds", settings * folds + winners)
        sites, daily, first, held, delay, cutoff = numbers(self.apps["ml-group-time"]["prompt"])
        rows = product(range(sites), range(first, cutoff + 1), range(daily))
        train = [(site, day) for site, day, _ in rows if site >= held and day + delay <= cutoff]
        self.assertEqual(max(day for _, day in train), cutoff - delay)
        self.check_answers("ml-group-time", len(train))

    def test_only_omitting_trees_can_vote(self):
        prompt = self.apps["ml-bagging"]["prompt"]
        draws = [list(map(int, row.split(","))) for row in re.findall(r"\(([\d,]+)\)", prompt)]
        votes = re.findall(r"\b(?:yes|no)\b", prompt.partition("How many")[0])
        target = number(re.search(r"for row (\w+)", prompt)[1])
        self.assertEqual(len(draws), int(number(prompt.split()[0])))
        count = sum(target not in sample and vote == "yes"
                    for sample, vote in zip(draws, votes, strict=True))
        self.assertLess(count, votes.count("yes"))
        self.check_answers("ml-bagging", count)

    def test_two_sided_sweep_and_ties(self):
        a, b = numbers(self.apps["ml-uncertainty"]["prompt"].partition("Enter")[0])
        self.check_answers("ml-uncertainty", exact_probability(a, b))
        self.assertEqual(exact_probability(3, 3), 1)
        self.assertEqual(exact_probability(0, 0), 1)

    def test_new_depots_reverse_the_preferred_setting(self):
        item = self.tasks["Which tree should travel to a new depot?"]
        text, evaluation = item["task"].split("\n\n")
        n, late, children, size, a, b, small, large, large_late = numbers(text.partition("Compute")[0])
        parent = impurity(late, n - late)
        self.assertEqual(a + b, late)
        self.assertEqual(children, 2)
        self.assertEqual(size * children, n)
        distance = parent - (impurity(a, size - a) + impurity(b, size - b)) / 2
        self.assertEqual(small + large, n)
        self.assertEqual(small + large_late, late)
        parcel_size = parent - impurity(large_late, large - large_late) * large / n
        self.assertGreater(distance, parcel_size)
        for gain in (distance, parcel_size):
            self.assertIn(f"{gain}$", item["checks"][0])
        leaves, mistakes, grown = numbers(text.partition("The resulting")[2].partition("Compare")[0])
        alpha = Fraction(re.search(r"penalty of \$([\d.]+)\$", text)[1])
        self.assertLess(Fraction(mistakes, n) + leaves * alpha, grown * alpha)
        sizes = numbers(evaluation.partition("The first fold has")[2].partition("With no penalty")[0])
        errors = [numbers(s) for s in re.findall(r"make[s]? (\w+ and \w+) errors", evaluation)]
        self.assertEqual(len(errors), 2)
        pooled = [Fraction(sum(es), sum(sizes)) for es in errors]
        per_site = [sum(Fraction(e, n) for e, n in zip(es, sizes, strict=True))/len(sizes)
                    for es in errors]
        self.assertGreater(pooled[0], pooled[1])
        self.assertLess(per_site[0], per_site[1])
        self.assertIn(str(per_site[0]), item["checks"][2])
        self.assertIn(str(per_site[1]), item["checks"][2])

    def test_disagreements_are_paired_not_independent_model_totals(self):
        item = self.tasks["Do the extra trees earn their place?"]
        test = item["task"].split("\n\n")[1].partition("Find each")[0]
        n, models, both_right, both_wrong, b, a = numbers(test)
        self.assertEqual(models, 2)
        self.assertEqual(n, both_right + both_wrong + a + b)
        for errors in (both_wrong + a, both_wrong + b):
            self.assertIn(f"{errors}/{n}", item["checks"][1])
        probability = exact_probability(a, b)
        cutoff = Fraction(re.search(r"cutoff of \$([\d.]+)\$", item["task"])[1])
        self.assertGreater(probability, cutoff)
        self.assertIn(f"{float(probability):.4f}", item["checks"][2])
        # Pretending the duplicated observations are independent changes the decision.
        self.assertLess(exact_probability(2 * a, 2 * b), cutoff)
