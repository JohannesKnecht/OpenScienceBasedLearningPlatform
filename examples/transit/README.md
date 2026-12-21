# Introduction to Computer Science · Campus transit lab

A first-year programming and reasoning assignment. Use Python 3, lists, dictionaries, functions and loops. Work through [the Python modules](../../docs/programming-basics.md) as needed. Submit your implementation, tests, a short proof and a cost analysis. The lab combines two separate queries. It does not compute earliest arrival across timed connections.

## 1. Encode stops and validate requests · 4 points

Assign A through F unsigned identifiers starting at zero. Find the minimum fixed bit width and list every unused pattern. A request is accepted when the identifier is assigned AND either a student pass or a guest ticket is valid. Write a rejection rule and prove it with an eight-row truth table over the three Boolean inputs. Include a counterexample to rejecting only when all three inputs are false.

## 2. Locate a departure · 6 points

Write `first_departure(times, target)` without library search or slicing. Times are integer minutes after midnight in nondecreasing order. Return the first zero-based index with time at least the target. Return the length if no departure qualifies. Use [480, 490, 490, 515] and requests 470, 490, 495 and 520. Test the empty schedule too.

Keep two bounds and state what is known on either side. Prove initialization, preservation and correctness on exit. Give a decreasing quantity and derive a worst-case comparison bound. Compare to a linear scan on all sorted inputs of length 0 through 6 drawn with repetition from {0, 1, 2, 3} for targets −1 through 4.

## 3. Plan rides · 6 points

Directed connections are A → B, A → C, B → D, C → D, C → A and D → E. F is isolated. Write `rides(graph, source)` returning a dictionary of reachable stops and minimum ride counts. Show the queue after each removal starting from A. Process neighbors alphabetically. Explain why the two routes to D do not produce duplicate work. Test every source and give time and auxiliary space bounds with adjacency lists and a constant-time queue.

Now assign A → B and B → D one minute each and A → C and C → D ten minutes each. Add a direct A → D taking 15 minutes. Explain why the answer for fewest rides can be wrong for shortest travel time.

## 4. Defend a correction · 4 points

Deliberately change the equality case of your search to skip equal entries. Find the smallest failing test. Record expected and actual output, restore correctness and keep the regression test with the fix in one focused local Git commit. Explain which proof step failed.

## Marking

Award two points per criterion, one for partial evidence and zero for missing or incorrect work. Section 1 covers encoding and logic. Section 2 covers implementation, proof with cost and differential tests. Section 3 covers traversal, correctness with cost and the weighted counterexample. Section 4 covers reproduction and regression protection. Aim for 16/20 with working implementations and both correctness arguments.

<details><summary>Reference checks after submission</summary>

Three bits leave 110 and 111 unused. Reject an unassigned code OR the absence of both credentials. An unassigned code with a valid pass still fails.

Expected indices are 0, 1, 3, 4 and 0 for the empty case. All indices before lo fail and all at or above hi qualify. Equality moves hi to the midpoint. The gap decreases to zero in at most ⌈log₂(n+1)⌉ comparisons. A singleton matching its target exposes the faulty update.

Queue after each removal and expansion from A is [B,C], [C,D], [D], [E], []. Marking on insertion prevents rediscovery. Earlier layers leave first, giving distances 0, 1, 1, 2, 3 for A through E. F remains absent. Worst-case time is Θ(V + E) with O(V) extra storage. The new direct ride loses to two minutes via B.

Run `python -m unittest discover -s examples -p test_transit.py` from the repository root for independent reference checks. These tests compare Python's library search against a scan and queue traversal against repeated edge relaxation. Substitute your functions to check your own work.

</details>

## Research trail

Original assignment. Wikipedia starting points for [representation](https://en.wikipedia.org/?oldid=1392135860), [logic](https://en.wikipedia.org/?oldid=1389425379), [invariants](https://en.wikipedia.org/?oldid=1374771716), [cost](https://en.wikipedia.org/?oldid=1387512544), [search](https://en.wikipedia.org/?oldid=1392063363), [queues](https://en.wikipedia.org/?oldid=1370002097) and [traversal](https://en.wikipedia.org/?oldid=1385241584). See the [lesson bank](../../content/computer-science.json) for references. The insertion-point convention matches [Python bisect_left](https://docs.python.org/3/library/bisect.html#bisect.bisect_left). This introductory pilot awaits independent review.
