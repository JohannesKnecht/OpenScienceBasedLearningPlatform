"""Independent finite searches and exact checks for the two AI model banks."""
from collections import deque
from fractions import Fraction
from itertools import product
import json
from pathlib import Path
import re
import unittest


CONTENT = Path(__file__).resolve().parents[1] / "content"


def numbers(text):
    tokens = re.findall(r"-?\d+(?:\.\d+)?(?:/\d+(?:\.\d+)?)?", text)
    return [Fraction(a) / Fraction(b or 1) for a, _, b in (t.partition("/") for t in tokens)]


def domains(text):
    return [set(numbers(s)) for s in re.findall(r"\{([\d, ]+)\}", text)]


def models(atoms, rules, facts=""):
    """Truth table semantics, independent of rule application order."""
    for truth in product((False, True), repeat=len(atoms)):
        true = {a for a, yes in zip(atoms, truth) if yes}
        if true.issuperset(facts) and all(
            not true.issuperset(body) or head in true for body, head in rules
        ):
            yield true


def reachable(initial, actions):
    """Minimum action counts for every reachable set of true atoms."""
    start = frozenset(initial)
    distance = {start: 0}
    queue = deque([start])
    while queue:
        state = queue.popleft()
        for requires, removes, adds in actions:
            if not state.issuperset(requires):
                continue
            successor = state.difference(removes).union(adds)
            if successor not in distance:
                queue.append(successor)
                distance[successor] = distance[state] + 1
    return distance


def shortest(initial, actions, goals):
    costs = reachable(initial, actions)
    return min((d for s, d in costs.items() if s.issuperset(goals)), default=None)


def mean(p, left, right):
    return p * left + (1 - p) * right


def retry(p, success, failure, discount):
    """Sum the geometric series of rewards conditional on still playing."""
    return mean(p, success, failure) / (1 - discount * (1 - p))


class AIModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def read(name):
            return json.loads((CONTENT / name).read_text(encoding="utf-8"))

        cls.items = read("application.json")
        cls.rows = {l["id"]: l for topic in ("symbolic", "rl")
                    for l in read(f"intro/{topic}.json")}
        tasks = read("challenges.json")["artificial-intelligence"]["challenges"]
        cls.tasks = {c["title"]: c for c in tasks}

    def prompt(self, name):
        return self.items["ai-" + name]["prompt"]

    def check_answer(self, name, expected):
        self.assertIn("ai-" + name, self.rows)
        words = {"two": 2, "three": 3, "four": 4, "five": 5, "twelve": 12}
        answers = self.items["ai-" + name]["acceptedAnswers"]
        self.assertEqual({Fraction(words.get(a, a)) for a in answers}, {expected}, name)

    def worked(self, name):
        example = self.rows["ai-" + name]["example"]
        return numbers(example["prompt"]), [step["result"].strip("$") for step in example["trace"]]

    def test_assignment_counts(self):
        palette = numbers(self.prompt("domains"))
        valid = [(a, b, c) for a, b, c in product(palette, repeat=3) if a != b != c]
        self.check_answer("domains", len(valid))
        slots = numbers(self.prompt("backtrack"))
        valid = [(x, y, z) for x, y, z in product(slots, repeat=3) if x < y and y != z and x == z]
        self.check_answer("backtrack", len(valid))

    def test_local_pruning_and_value_order(self):
        first, last, total = map(int, numbers(self.prompt("support")))
        domain = range(first, last + 1)
        # On this chain every supported pair can be extended at its free end.
        feasible = {x for x, y, z in product(domain, repeat=3) if x < y and y + z == total}
        self.check_answer("support", len(feasible))
        prompt = self.prompt("order")
        choices, neighbours = numbers(prompt.split(".")[0]), domains(prompt)
        scores = {x: sum(x in n for n in neighbours) for x in choices}
        winners = [x for x in choices if scores[x] == min(scores.values())]
        self.assertEqual(len(winners), 1)
        self.check_answer("order", winners[0])

    def test_truth_tables_and_least_model(self):
        implications = re.findall(r"([A-Z])\\to ([A-Z])", self.prompt("rules"))
        self.assertEqual(len(implications), 2)
        self.check_answer("rules", sum(1 for _ in models("ABC", implications)))
        rules = []
        for expression in re.findall(r"\$(.*?)\$", self.prompt("closure")):
            body, head = expression.split(r"\to ")
            rules.append((re.findall("[A-Z]", body), head))
        self.assertEqual(len(rules), 5)
        possible = list(models("ABCDEFG", rules, "AB"))
        least = set.intersection(*possible)
        self.assertIn(least, possible)
        self.check_answer("closure", len(least))

    def test_effect_lists_and_shortest_plan(self):
        initial, first, second, _ = self.prompt("effects").split(". ")
        state = set(re.findall(r"\b[A-Z]\b", initial))
        for step in (first, second):
            pre, removed, added = [set(re.findall(r"\b[A-Z]\b", s))
                                   for s in re.split(r"delete |add ", step)]
            self.assertTrue(pre <= state)
            self.assertFalse(added & removed)
            state = (state - removed) | added
        self.check_answer("effects", len(state))
        actions = [("A", "A", "B"), ("B", "B", "C"), ("C", "", "A")]
        self.check_answer("plan-search", shortest("A", actions, "BC"))

    def test_studio_conflict_hidden_by_local_support(self):
        question = self.tasks["Scheduling a shared studio"]
        choices, pairs = domains(question["task"])
        options = [choices, pairs, pairs, pairs]
        edges = [(0, 1), (0, 2), (0, 3), (1, 2), (2, 3)]
        for a, b in edges:
            for i, j in [(a, b), (b, a)]:
                self.assertTrue(all(options[j] - {x} for x in options[i]))
        valid = {row for row in product(*options) if all(row[a] != row[b] for a, b in edges)}
        shown = {tuple(numbers(group)) for group in
                 re.findall(r"\(([\d, ]+)\)", " ".join(question["checks"]))}
        self.assertEqual(shown, valid)
        self.assertTrue(all(row[0] != 1 for row in valid))

    def test_ticket_action_and_relaxation(self):
        sheet = self.tasks["One ticket, two exhibition stamps"]
        desks = [("T", "T", "R"), ("T", "T", "S"), ("S", "", "P")]
        window = ("R", "", "T")
        self.assertEqual(shortest("T", desks + [window], "RS"), 3)
        self.assertIn("depth three", sheet["checks"][2])
        self.assertIsNone(shortest("T", desks, "RS"))
        for table in (desks, desks + [window]):
            rules = [(r, a) for r, _, a in table]
            self.assertEqual(set.intersection(*models("TRSP", rules, "T")), set("TRSP"))
            self.assertIn(set("SP"), list(models("TRSP", rules, "S")))

    def test_conditional_and_mixed_probabilities(self):
        visits, attempts, exits = numbers(self.prompt("rl-transition"))
        self.assertLess(exits, attempts)
        self.assertLess(attempts, visits)
        self.check_answer("rl-transition", (attempts - exits) / attempts)
        p, a, b = [v / 100 for v in numbers(self.prompt("rl-policy"))]
        self.check_answer("rl-policy", mean(p, a, b))

    def test_finite_returns_and_state_values(self):
        *rewards, gamma = numbers(self.prompt("rl-return"))
        self.check_answer("rl-return", sum(r * gamma**t for t, r in enumerate(rewards)))
        p, state, first_value = numbers(self.prompt("rl-value"))
        self.check_answer("rl-value", (state - p * first_value) / (1 - p))
        data, trace = self.worked("rl-value")
        policy, gain, chance, loss, local, later, gamma = data
        express = mean(chance, gain, -loss)
        regular = local + gamma * later
        self.assertEqual(list(map(Fraction, trace)),
                         [express, regular, mean(policy, express, regular)])

    def test_recursive_values_and_policy_change(self):
        success, p, failure, gamma = numbers(self.prompt("rl-backup"))
        self.check_answer("rl-backup", retry(p, success, failure, gamma))
        stop, step, gamma = numbers(self.prompt("rl-improve"))
        improved = step + gamma * stop
        self.assertGreater(improved, stop)
        self.check_answer("rl-improve", step / (1 - gamma))
        data, trace = self.worked("rl-backup")
        p, gain, cost, gamma = data
        self.assertEqual(Fraction(trace[-2]), mean(p, gain, cost))
        self.assertEqual(Fraction(trace[-1]), retry(p, gain, cost, gamma))

    def test_learning_and_exploration(self):
        old, reward, a, b, gamma, alpha, repeated = numbers(self.prompt("rl-qlearning"))
        self.assertEqual(old, repeated)
        target = reward + gamma * max(a, b)
        self.check_answer("rl-qlearning", mean(alpha, target, old))
        prompt = self.prompt("rl-explore")
        self.assertIn("four legal actions", prompt)
        self.check_answer("rl-explore", 4 * numbers(prompt)[0])
        data, trace = self.worked("rl-qlearning")
        old, reward, a, b, logged, gamma, alpha, terminal = data
        self.assertLess(logged, max(a, b))
        target = reward + gamma * max(a, b)
        self.assertEqual(list(map(Fraction, trace)),
                         [max(a, b), target, mean(alpha, target, old), mean(alpha, terminal, old)])

    def test_last_collection_optimal_continuation(self):
        sheet = self.tasks["The last collection before closing"]
        dispatch, fee, p, stop, clear, blocked, gamma, total, sent, open_count, mix = numbers(sheet["task"])
        self.assertEqual(p, open_count / (total - sent))
        future = max(mean(p, x, y) for x, y in product([stop, clear], [stop, blocked]))
        inspect = gamma * future - fee
        self.assertGreater(inspect, dispatch)
        self.assertEqual(numbers(sheet["checks"][2])[-1], dispatch)
        self.assertIn(inspect, numbers(sheet["checks"][2]))
        self.assertIn(mean(mix, inspect, dispatch), numbers(sheet["checks"][3]))
        self.assertIn((dispatch + fee) / future, numbers(sheet["checks"][4]))

    def test_retry_model_and_one_sample(self):
        sheet = self.tasks["Calibrate a retry controller"]
        cancel, p, gain, gamma, q_cancel, q_retry, alpha, epsilon = numbers(sheet["task"])
        initial = mean(p, gain, gamma * cancel)
        self.assertGreater(initial, cancel)
        self.assertIn(initial, numbers(sheet["checks"][0]))
        exact = retry(p, gain, 0, gamma)
        self.assertEqual(exact, max(cancel, mean(p, gain, gamma * exact)))
        self.assertIn(exact, numbers(sheet["checks"][1]))
        update = mean(alpha, gamma * max(q_cancel, q_retry), q_retry)
        self.assertGreater(update, q_cancel)
        self.assertIn(update, numbers(sheet["checks"][2]))
        self.assertIn(epsilon / 2, numbers(sheet["checks"][3]))


if __name__ == "__main__":
    unittest.main()
