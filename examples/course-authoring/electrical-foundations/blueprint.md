# Electrical Engineering Foundations: from a closed loop to a sensor input

**Original pilot blueprint, not a published course.** Audience: beginner who understands arithmetic, ratios, and one unknown in a simple equation. No coding, hardware, calculus, or previous electronics. A five-module, approximately 9–13 hour entry course about ideal low-voltage DC and one-capacitor transients. Not a complete EE degree module: no mains wiring, transistor design, electromagnetics, inductors, or AC analysis. All labs use a simulator, not hardware.

## Work a learner can show

1. Read a schematic as connections, choose a reference node and arrows, distinguish potential difference from signed charge flow, and select the correct meter connection.
2. Predict DC current, node voltage, resistor dissipation, and what changes when a load is attached. Check outcomes with branch and loop reasoning.
3. Predict the initial state, final state and time scale of a one-capacitor circuit. Explain why the different quantities change the way they do.
4. Choose parts for a simulator-only sensor interface, derive expected values, check the trace, and explain one failed design.

Use a short start-of-course baseline only to offer a starting point. Each concept has a real worked sequence, then neutral mobile-sized application checks without the explanation open. Separate later recall from same-day work. The module output is an original calculation, annotated trace or investigation; the project earns completion by evidence, not by reading or clicking through. The workload and acceptance contract are the level benchmark, not a claim of equivalence or accreditation. [Harvard CS50P](https://cs50.harvard.edu/python/) supplied the structural reference for problem sets culminating in a project; [MIT 6.002](https://www.ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/) supplied the engineering reference for mixing analysis, design and labs.

## Direct prerequisite graph

Here “requires” means the next activity needs that specific prior outcome and cannot be solved solely with its own local introduction. Named lesson nodes appear once. Modules and any future specialist course are views over these nodes. Introductory power is an independent branch after voltage/current; module numbering is not a prerequisite chain.

| Node | Requires directly | Why |
| --- | --- | --- |
| N1 Closed paths and ideal schematic nodes | — | Establish connectivity first. A drawing's shape is not the circuit. |
| N2 Charge transfer and signed current | N1 | “Flow across here” refers to a path and an arrow rather than current “at a point.” |
| N3 Voltage as a difference from a reference | N1 | Decide between which two nodes a potential difference is taken. |
| N4 Measure current vs. voltage | N2, N3 | The meter must lie in the current path or span the voltage endpoints, respectively. |
| N5 Ohm's law for an ideal resistor | N2, N3 | Relate the signed current and voltage defined at that resistor. |
| N6 Balance branch currents (KCL) | N2 | Apply conservation to signed transfers at a node; no resistor model or voltage calculation is needed yet. |
| N7 Balance voltages around a loop (KVL) | N3 | Record the change while traversing each pair of nodes; no current calculation is needed yet. |
| N8 Series equivalent and division of voltage | N5, N6, N7 | Show one series current, add the drops, derive the ratio. |
| N9 Parallel equivalent and branch-current split | N5, N6 | Branches with identical endpoints share a voltage; total current is the sum. The loop-sum procedure isn't needed for this derivation. |
| N10 Power drawn or dissipated | N2, N3 | Relate charge per time to energy per charge. General P = VI does not require Ohm's law. |
| N11 Loaded divider and output tolerance | N8, N9 | The load shunts the lower resistor before the two-arm voltage calculation. |
| N12 Capacitor voltage continuity | N2, N3 | Use q = Cv and signed finite charge transfer to distinguish a voltage that cannot jump from current that can. |
| N13 Resistance seen by one capacitor in this network | N8, N9, N12 | Remove the capacitor, identify its terminals, and replace the independent ideal source with its zero-volt equivalent. Reduce that resistor network. No general source-deactivation rule is asserted for dependent sources. |
| N14 First-order step: initial, final, τ | N11, N13 | The DC network gives the final level; Rseen and C give the time scale; capacitance continuity is already upstream. |
| N15 Verify a loaded, filtered sensor input | N4, N10, N14 | Read actual simulated values and output trace; validate dissipation/current and the response envelope. |

Kirchhoff reasoning here is explicitly within the lumped, ideal low-frequency circuit model. The official Caltech chapter and MIT outline are concept/scope sources, not exercise templates. [Caltech: Feynman, Ch. 22](https://www.feynmanlectures.caltech.edu/II_22.html) · [MIT 6.002 readings](https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/pages/readings/).

## Original sets and lab evidence

| Module | Original problem set | Simulation lab and evidence |
| --- | --- | --- |
| 1. Observe (N1–4) | Mark identical nodes on three drawings of one circuit; place the meters; give an answer that changes sign when the arrow reverses, and say whether the physical circuit changed. | Show an open circuit with zero branch current but nonzero voltage across the break. Close it and show both readings. Submit a sketch and two pairs of readings with endpoints and units. |
| 2. Predict DC (N5–9) | Solve a one-loop case, a branch split, and one mixed network. In a separate pass, explain one wrong “same current everywhere” answer without recomputing the full circuit. | Predict, then observe, two branch currents and total source current. Deliberately swap the coordinates of two symbols without changing any wire connection and show invariance. Submit predicted/observed table plus one KCL and one KVL residual. |
| 3. Check loads and budgets (N10–11) | Compute power from V and I, then compare unloaded/loaded divider outputs for two input resistances. Decide which case can meet a stated power or voltage budget. | Sweep three input resistances in a simulation; record output vs. prediction. Identify which resistance causes the largest droop and explain why without assuming current is constant. |
| 4. Predict changes over time (N12–14) | For a new RC step, predict initial and final values before any calculation. Determine τ and interpret a time trace. Change only R or C in a matched comparison. | Simulate a step and export or read V(0+), V(τ), V(2τ), and the final voltage. Change one parameter and compare the estimated τ with the equivalent-resistance model. Report one checkpoint and one sign/trend check separately. |
| 5. Design and test (N15) | Submit two candidate designs, one known failing test per candidate or a short explanation of margins, plus a separate peer-style diagnostic question. | Build a qualifying sensor-input interface, then change the load in the simulator to test the limits of the derivative model. Prediction/measurement table, trace, and two-sentence tradeoff. |

The introductory DC lab can use [PhET Circuit Construction Kit: DC](https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc) if meter controls are available on the device; use a transient-capable simulator or an original OSBLP widget for the RC lab. This blueprint does not assume the PhET DC tool supports RC. Lab pedagogical benchmarks: [MIT 8.02T Ohm + RC lab description](https://ocw.mit.edu/courses/8-02t-electricity-and-magnetism-spring-2005/resources/exp04/) and [ETSU introductory RC lab](https://faculty.etsu.edu/lutter/courses/phys2021/ELEC_5_RC_Circuit.pdf).

## Original project: stabilize a simulated sensor input

A switch changes an ideal source from 0 to 5.0 V at t = 0. Put one resistor above the output node and one below it. A modeled input load of 30 kΩ and one capacitor are both in parallel with the lower resistor. The capacitor starts uncharged. From inventory {4.7, 6.8, 8.2, 10, 15, 22, 33} kΩ and {100, 220, 470} µF, design for:

- Steady output 2.95–3.05 V with the input attached.
- Time constant between 0.80 and 0.95 s.
- Steady source current at most 0.35 mA.
- After learning the exponential response, verify that the output has passed 90% of its final value by 2.2 s. This does **not** mean it reaches 90% of the 5 V supply.

Deliver a marked circuit, prediction table for the three limits, measured simulated timestamps, short comparison with the unloaded circuit, and explanation of a failed candidate. Evaluate (i) topology and assumptions, (ii) DC predictions, (iii) transient prediction and actual trace, (iv) reasoned test/failure. Give tools and a small set of checks, not a pre-completed simulator file.

**Author verification, kept out of the student brief:** Rtop = 6.8 kΩ; Rbottom = 15 kΩ; C = 220 µF. The loaded lower arm is 10 kΩ, giving 2.97619 V and 0.29762 mA at DC. The resistance seen by C is (6.8 kΩ ∥ 15 kΩ ∥ 30 kΩ) = 4.04762 kΩ. τ = 0.89048 s and t90 = τ ln(10) = 2.05040 s. At exactly τ, the output is about 1.88131 V. Without the load, the same divider gives about 3.44037 V. These numeric values are independently calculated; the simulation has not been run.

## Original worked + retrieval sample: loaded divider (N11)

**Teach.** Think of an attached input as another current path when the model gives it a finite resistance. If its terminals are output and reference, it shares both nodes with the lower resistor. It goes in parallel with that resistor, not in series between the output and reference.

**Worked example.** An ideal source supplies 8 V. A 6 kΩ top resistor and a 6 kΩ bottom resistor form a divider. An instrument modeled by 6 kΩ is connected from output to reference. Find the new output voltage and the source current.

1. Both lower branches have the same endpoints. Their equivalent is 3 kΩ, because two equal resistances in parallel halve.
2. The source now sees 6 + 3 = 9 kΩ. The source current is 8/9 mA.
3. The lower arm receives the fraction 3/9 of the supply. Thus the output is 8/3 V, about 2.67 V. Each equal lower branch carries 4/9 mA, which balances the current at the node.
4. Without the instrument the lower arm would be 6 kΩ and the output 4 V. Finite input resistance changed the value we wanted to observe.

**Independent later review, present only prompt and choices initially.** An ideal 12 V supply feeds 3 kΩ above an output node and 6 kΩ from the node to reference. A 6 kΩ load is added from that node to reference. What voltage does the output settle to? A) 8 V · B) 6 V · C) 9.6 V.

**Author feedback:** B. The two lower 6 kΩ branches combine to 3 kΩ. The two effective arms are therefore equal, and the output is half of 12 V. A ignores loading; C treats the added load as if it were in series with the lower resistor.

## Source and release record

- Followed [Wikipedia Kirchhoff](https://en.wikipedia.org/wiki/Kirchhoff%27s_circuit_laws) reference to the Caltech subsection. Its direct old subsection URL failed in the lookup tool; the official [full chapter](https://www.feynmanlectures.caltech.edu/II_22.html) loaded. No material copied.
- Followed [Wikipedia RC circuit](https://en.wikipedia.org/wiki/RC_circuit) reference to the [ETSU faculty RC PDF](https://faculty.etsu.edu/lutter/courses/phys2021/ELEC_5_RC_Circuit.pdf). Its text and RC content were available. No prompts, wording, visuals, or parts chosen from the handout.
- Independently retrieved the [MIT 6.002 course overview](https://www.ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/), [notes index](https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/pages/lecture-notes/), [reading index](https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/pages/readings/), [MIT 8.02T lab resource description](https://ocw.mit.edu/courses/8-02t-electricity-and-magnetism-spring-2005/resources/exp04/), [CS50P index](https://cs50.harvard.edu/python/), and [PhET DC landing page](https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc). Did not inspect every linked PDF/video, reproduce copyrighted wording, or run the simulator.
- This is a blueprint, not learner-tested or ready to publish. Next gate: build two original labs, run and record all checkpoints on mobile and desktop, write independent exercise variants for each node, review edge necessity, and test that the course ends in an actual project submission separate from progress clicks.

The live API run pinned the [Kirchhoff page revision](https://en.wikipedia.org/w/index.php?oldid=1386068490)
and the [RC page revision](https://en.wikipedia.org/w/index.php?oldid=1383276735).
Both listed the corresponding university citations above. The same run visited
[Electrical network](https://en.wikipedia.org/w/index.php?oldid=1383734905) via an internal
article link; that connection was not used as a learning prerequisite.
