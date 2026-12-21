"""Cross-check the transit lab with linear search and repeated relaxation."""
from bisect import bisect_left
from collections import deque
from itertools import combinations_with_replacement
import unittest


def rides(graph, source):
    distance = {source: 0}
    pending = deque([source])
    while pending:
        u = pending.popleft()
        for v in graph[u]:
            if v not in distance:
                distance[v] = distance[u] + 1
                pending.append(v)
    return distance


class TransitTest(unittest.TestCase):
    def test_departures(self):
        for size in range(7):
            for times in combinations_with_replacement(range(4), size):
                for target in range(-1, 5):
                    first = next((i for i, t in enumerate(times) if t >= target), size)
                    self.assertEqual(bisect_left(times, target), first)
        self.assertEqual(bisect_left([480, 490, 490, 515], 490), 1)

    def test_directed_routes(self):
        graph = dict(A="BC", B="D", C="DA", D="E", E="", F="")
        self.assertEqual(rides(graph, "A"), dict(A=0, B=1, C=1, D=2, E=3))
        for source in graph:
            best = {source: 0}
            for _ in range(len(graph)-1):
                for u, distance in list(best.items()):
                    for v in graph[u]:
                        best[v] = min(best.get(v, len(graph)), distance + 1)
            self.assertEqual(rides(graph, source), best)
