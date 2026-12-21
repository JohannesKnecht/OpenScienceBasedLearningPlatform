# Engineering bridge · problem sheets

Start with school algebra, trigonometry and SI prefixes. Study Engineering Mathematics, Physics I (mechanics), Physics II (fields) and Electrical Engineering I in [Learn](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/learn). For a shorter route select Electrical Engineering I as your goal. The graph includes only prerequisites for that goal. These are selected first-year topics. Full experimental physics, laboratory safety, device physics and accredited assessment are outside the pilot.

Work on paper before opening each check. For each sheet award one point each for a stated model, derivation, result with units and an independent check. Revisit the named skill for any missing point. A correct number alone earns at most one point.

## 1 · Reconstruct a signal

A probe records y(t) = A + B exp(−t/τ) in volts, with t in seconds. You read 1 V at zero, 4 V after settling and 2.5 V at 0.6 s. Recover all parameters. Predict the initial slope and the integral of the remaining gap to the settled value over all positive time. How would a constant +0.2 V calibration error affect τ?

<details><summary>Check · exponential relaxation and signed accumulation</summary>

A = 4 V and B = −3 V. Half the gap remains at 0.6 s, hence τ = 0.6/ln 2 ≈ 0.866 s. The slope starts at 3/τ ≈ 3.47 V/s. Integrating 3 exp(−t/τ) gives 3τ ≈ 2.60 V·s. The offset cancels in both gaps. Only A changes. At 1.2 s the gap should be 0.75 V.

</details>

## 2 · Diagnose a moving sensor mount

A 0.5 kg carriage on a horizontal spring of stiffness 18 N/m starts 0.04 m from equilibrium at rest. Drag is −b times velocity, with b = 3 N·s/m. Derive the equation of motion and initial acceleration. Decide whether the carriage crosses equilibrium. Find the smallest b that avoids oscillations and prove total mechanical energy cannot increase.

<details><summary>Check · force balance and damping</summary>

0.5x″ + 3x′ + 18x = 0 gives x″(0) = −1.44 m/s². The roots are −3 ± j√27 per second, so it crosses. A repeated root requires b = 2√(mk) = 6 N·s/m. Multiply the equation by x′ to obtain d(mv²/2 + kx²/2)/dt = −bv². The initial 0.0144 J is an upper bound.

</details>

## 3 · Follow the energy

A 200-turn open coil sees flux per turn grow linearly from 1 to 4 mWb over 30 ms. Define the positive winding direction by the right-hand rule about the positive flux normal. Find the signed induced emf. Separately, a 100 µF capacitor initially at zero receives 2 mA for that same interval. Find the final voltage and verify the energy by integrating power. Explain why the coil measurement alone cannot predict charging current.

<details><summary>Check · induction, current and stored energy</summary>

−NΔΦ/Δt gives −20 V. The injected 60 µC produces 0.6 V. Voltage rises linearly, so the mean power is 0.3 V × 2 mA. Over 30 ms this gives 18 µJ, also CV²/2. An open circuit has no closed conduction path. Connecting a load changes the circuit and requires an impedance model.

</details>

## 4 · Design review

Use an ideal 5 V step feeding R₁ in series with a node. R₂, a 30 kΩ input and an initially uncharged capacitor connect from that node to ground. Choose each resistor independently from 4.7, 6.8, 8.2, 10, 15, 22 and 33 kΩ. Choose 100, 220 or 470 µF. Use nominal components.

1. Write the node current equation. Derive steady voltage, DC supply current and the step response. Explain why the resistance seen by C differs from the series resistance seen by the source.
2. Require 2.95–3.05 V, at most 0.35 mA at DC, τ between 0.80 and 0.95 s and 90% of final voltage within 2.20 s. Derive the extra condition for a 2 Hz sinusoidal supply disturbance to produce at most 0.06 V/V at the node.
3. Propose parts and predict the reading at 2.2 s. Test in the [sensor lab](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/lab/electrical-engineering). Repeat at 15 and 60 kΩ without retuning. Explain which constraints fail and propose a change to isolate the load.
4. Submit a circuit sketch, calculations, a table comparing predictions to simulation and a recommendation. Score two points each for the model, DC design, transient, frequency response and load analysis. Give one point for a sound method with a calculation error. Require 8/10 and a nominal design meeting every limit.

<details><summary>Reference design and independent numerical check</summary>

C dv/dt = (u−v)/R₁ − v/R₂ − v/RL. Let G = 1/R₁ + 1/R₂ + 1/RL. Then V∞ = 5/(R₁G), τ = C/G and v(t) = V∞(1−exp(−t/τ)). Suppressing the ideal voltage source shorts it, placing all three resistors in parallel. For sinusoidal steady state the gain magnitude is 1/(R₁√(G² + (2πfC)²)).

6.8 kΩ, 15 kΩ and 220 µF give 2.976 V, 0.298 mA, τ = 0.890 s, t90 = τ ln 10 ≈ 2.05 s and gain 0.0530. Expect 2.725 V at 2.2 s. At 15 kΩ the voltage and τ fall below range. At 60 kΩ both exceed range. A high-input-impedance buffer can isolate the load but requires redesigning the divider for its new load and budgeting buffer power.

Run `python examples/engineering/verify.py` from the repository root. It enumerates 147 combinations and integrates the branch currents by the midpoint method. This cross-check assumes ideal components and does not establish hardware performance.

</details>

## Evidence and scope

Each [lesson bank](../../content/engineering) records a direct reference. Wikipedia discovery leads are pinned below for provenance. The tasks, diagrams and explanations were authored for this project. The [earlier design brief](../course-authoring/electrical-foundations/blueprint.md) informed the sensor challenge.

| Factual scope | Discovery revisions | Check or limit |
|---|---|---|
| Rates and complex signals | [Derivative](https://en.wikipedia.org/?oldid=1382704127), [Phasor](https://en.wikipedia.org/?oldid=1372322140) | Differentiate the reconstructed trace. Phasors require a common frequency. |
| Mechanics | [Newton](https://en.wikipedia.org/?oldid=1392215980), [Oscillator](https://en.wikipedia.org/?oldid=1392134155) | Check energy loss for linear drag in an inertial frame. |
| Field models | [Induction](https://en.wikipedia.org/?oldid=1391465383) | Check winding orientation against [BU](https://physics.bu.edu/~duffy/py106/Electricgenerators.html) and energy against [University Physics](https://pressbooks.online.ucf.edu/osuniversityphysics2/chapter/energy-stored-in-a-capacitor/). |
| Lumped networks | [RC](https://en.wikipedia.org/?oldid=1383276735), [RLC](https://en.wikipedia.org/?oldid=1371945755), [Impedance](https://en.wikipedia.org/?oldid=1392056385) | Compare time integration and steady sinusoidal admittance. |

The pilot awaits independent subject review and delayed learner testing. Quiz agreement cannot establish transfer.
