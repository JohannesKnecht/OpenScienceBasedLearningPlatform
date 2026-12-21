"""Recompute the introductory field problem sheets from their public inputs."""
from fractions import Fraction
from itertools import combinations, combinations_with_replacement
import json
import math
from pathlib import Path
import re
import unittest


BANK = Path(__file__).resolve().parents[1] / "content/challenges.json"


def numbers(text, cast=Fraction):
    """Keep decimal values exact. Ignore powers on units and thousands separators."""
    text = text.replace("−", "-").replace("{,}", "")
    text = re.sub(r"\\mathrm\{[^}]+\}|(?<=\d),(?=\d{3}\b)", "", text)
    return [cast(s) for s in re.findall(r"-?\d+(?:\.\d+)?", text)]


def decimal(value):
    return f"{float(value):g}"


class FieldChallenges(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bank = json.loads(BANK.read_text(encoding="utf-8"))

    def sheet(self, course):
        return self.bank[course]["challenges"]

    def final(self, course):
        task = self.sheet(course)[-1]
        self.assertEqual(len(task["parts"]), 4)
        prompts, answers = zip(*[(p["prompt"], p["solution"]) for p in task["parts"]])
        return task["task"], prompts, answers

    def test_grade_on_resized_plan(self):
        item = self.sheet("civil-engineering")[0]
        unit, scale, bar_m, bar_cm, path, start, end, limit = numbers(item["task"])
        original = path * scale / unit / 100
        actual = path * bar_m / bar_cm
        for distance, check in zip((original, actual), item["checks"][:2]):
            grade = 100 * (end - start) / distance
            self.assertIn(rf"${decimal(grade)}\%$", check)
        self.assertLessEqual(abs(100 * (end-start) / original), limit)
        self.assertGreater(abs(100 * (end-start) / actual), limit)
        cm = math.ceil(10000 * abs(end-start) / limit)
        self.assertIn(rf"${cm/100:.2f}\,\mathrm m$", item["checks"][-1])

    def test_rain_tank_in_both_orders(self):
        item = self.sheet("civil-engineering")[1]
        area, percent, capacity, high, low, request, start = numbers(item["task"])
        large, small = [area * percent * mm / 100000 for mm in (high, low)]
        inputs, wet, dry, bounds = item["checks"]
        for amount in (large, small):
            self.assertIn(rf"={decimal(amount)}\,\mathrm{{m^3}}", inputs)
        for first, last, check in ((large, small, wet), (small, large, dry)):
            available = min(capacity, start + first)
            taken = min(request, available)
            final = min(capacity, available - taken + last)
            spill = start + first + last - taken - final
            if spill:
                self.assertIn(rf"spills ${decimal(spill)}\,", check)
            if taken < request:
                self.assertIn(rf"lacks ${decimal(request-taken)}\,", check)
            self.assertIn(rf"{decimal(final)}\,\mathrm{{m^3}}$", check)
        # Bounds from the first storm alone already contradict each other.
        self.assertLess(capacity - large, request - small)
        self.assertIn(rf"x\le{decimal(capacity-large)}", bounds)
        self.assertIn(rf"x\ge{decimal(request-small)}", bounds)

    def test_trench_by_enumerating_depths(self):
        task, prompts, answers = self.final("civil-engineering")
        x, y, unit, scale, percent, length, base, swell = numbers(task)
        area = x * y * (scale / unit / 100)**2
        rain, = numbers(prompts[0])
        total = rain * area / 1000
        for v in (total, total * percent / 100):
            self.assertIn(rf"={decimal(v)}\,\mathrm{{m^3}}", answers[0])
        start, run, rim, clearance, proposed = numbers(prompts[1])
        minimum = 100 * (rim + clearance - start) / run
        self.assertIn(rf"{decimal(minimum)}\%\le g<0", answers[1])
        self.assertEqual(start + run * proposed / 100, rim)

        def volume(d):
            # One rectangular prism and two triangular side prisms.
            return length * (base*d + 2*d*d/2)

        trial, inflow, initial = numbers(prompts[2])
        self.assertLessEqual(inflow, volume(trial))
        spill = initial + inflow - volume(trial)
        self.assertGreater(spill, 0)
        self.assertIn(rf"={decimal(spill)}\,\mathrm{{m^3}}", answers[2])
        worst, step, load = numbers(prompts[3])
        self.assertIn("three trips", prompts[3])
        required = worst * area * percent / 100000
        # The central prism alone must fit the trucks, so the search is finite.
        upper = int(3 * load / (base * length * step))
        depths = (i * step for i in range(1, upper + 1))
        feasible = [d for d in depths if volume(d) >= required
                    and volume(d) * (1 + swell/100) <= 3 * load]
        depth, = feasible
        self.assertIn(rf"Only ${decimal(depth)}\,\mathrm m$", answers[3])
        loose = volume(depth) * (1 + swell/100)
        self.assertIn(rf"${decimal(loose)}\,\mathrm{{m^3}}", answers[3])

    def test_map_counts_and_conditioning_rates(self):
        maps, chimes, _ = self.sheet("psychology")
        a, n, b, m = numbers(maps["task"])
        self.assertGreater(a, b)
        self.assertLess(a/n, b/m)
        for count, size in ((a, n), (b, m)):
            self.assertIn(rf"{count}/{size}={100*count/size}\%", maps["checks"][0])
        a, n, b, m, c, k, d, j = numbers(chimes["task"])
        gap = 100 * (a/n - b/m)
        self.assertIn(f"{gap} percentage points", chimes["checks"][1])
        rates = [100*a/n, 100*c/k, 100*d/j]
        self.assertEqual(rates, numbers(chimes["checks"][2]))
        self.assertLess(c/k, d/j)

    def test_memory_contrasts_and_baselines(self):
        task, prompts, answers = self.final("psychology")
        n, m, x, y, a, na, b, nb, c, nc, d, nd = numbers(task)
        self.assertEqual((na+nb, nc+nd), (n, m))
        self.assertIn(f"{100*(x/n-y/m)} percentage points", answers[1])
        for gap in (a/na-b/nb, c/nc-d/nd):
            self.assertIn(f"={float(gap):.2f}$", answers[1])
        match, change = 100*(a+c)/(na+nc), 100*(b+d)/(nb+nd)
        for percent in (match, change):
            self.assertIn(rf"={percent}\%", answers[1])
        self.assertEqual([match, change], numbers(prompts[3]))
        self.assertIn(f"{match-change} percentage points", answers[1])
        # Each proposed baseline attributes the entire gap to a different cue.
        lower, gain, upper, loss = numbers(answers[3])
        self.assertEqual((lower, lower+gain), (change, match))
        self.assertEqual((upper-loss, upper), (change, match))

    def test_photographer_travel_threshold(self):
        item = self.sheet("economics")[0]
        permit, revenue, travel, first, second, teaching = numbers(item["task"], int)
        alternatives = [first + second, teaching]
        cost = max(alternatives)
        self.assertIn(f"worth ${cost}$", item["checks"][0])
        self.assertIn(f"={revenue-travel-cost}$", item["checks"][1])
        # Include the sunk permit in every plan and compare net earnings directly.
        affordable = [t for t in range(revenue + 1)
                      if all(revenue-t-permit >= value-permit for value in alternatives)]
        self.assertIn(rf"t\le{max(affordable)}", item["checks"][-1])

    def test_seed_exchange_by_reconstructing_value_counts(self):
        item = self.sheet("economics")[1]
        a, b, c, x, y, z, *rest = numbers(item["task"], int)
        self.assertEqual(rest[:3], [a, b, c])
        prices = (a, b, c)
        # Each buyer above the highest price can be represented by value c+1.
        distributions = [values for values in combinations_with_replacement(range(a, c+2), x)
                         if [sum(v >= p for v in values) for p in prices] == [x, y, z]]
        first, = {values.count(a) for values in distributions}
        second, = {values.count(b) for values in distributions}
        highest = {values.count(c) for values in distributions}
        self.assertEqual(highest, set(range(z+1)))
        self.assertIn(f"${first}$ buyers have value ${a}$", item["checks"][0])
        self.assertIn(f"={second}$ buyers with value ${b}$", item["checks"][0])
        self.assertEqual((min(highest), max(highest)), (0, 4))
        self.assertIn("zero to four", item["checks"][1])
        self.assertIn(f"at ${c}$, or all at ${c+1}$", item["checks"][1])
        sales = [min(d, s) for d, s in zip((x, y, z), rest[3:], strict=True)]
        self.assertEqual(sales, numbers(item["checks"][-1])[:3])

    def test_harbor_allocations_and_fee_frontier(self):
        task, prompts, answers = self.final("economics")
        values, costs = [numbers(s, int) for s in re.findall(r"\$[\d,]+\$", task)]
        price, = numbers(prompts[1])
        buyers = sum(max(v-price, 0) for v in values)
        sellers = sum(max(price-c, 0) for c in costs)
        self.assertIn(f"={buyers}$", answers[1])
        self.assertIn(f"={sellers}$", answers[1])

        def surpluses(bids, asks, count):
            return [sum(b)-sum(s) for b in combinations(bids, count)
                    for s in combinations(asks, count)]

        best = [max(surpluses(values, costs, n)) for n in range(len(values)+1)]
        self.assertEqual(buyers + sellers, max(best))
        self.assertIn(f"total is ${max(best)}$", answers[1])
        fixed, = numbers(prompts[2])
        eligible = [v for v in values if v >= fixed]
        willing = [c for c in costs if c <= fixed]
        gains = surpluses(eligible, willing, min(len(eligible), len(willing)))
        self.assertIn(f"between ${min(gains)}$ and ${max(gains)}$", answers[2])

        # All bids and asks are integers. Check boundaries and open intervals
        # on the buyer and seller price axes, including equality on either side.
        grid = [Fraction(i, 2) for i in range(2*max(values)+2)]
        demand = {q: sum(v >= q for v in values) for q in grid}
        supply = {p: sum(c <= p for c in costs) for p in grid}
        low, high = map(int, re.search(r"(\d+)\\le p\\le(\d+)", answers[0]).groups())
        self.assertEqual([p for p in grid if demand[p] == supply[p]],
                         [p for p in grid if low <= p <= high])
        self.assertIn("three trips", prompts[3])
        fee = best[3] - best[2]
        self.assertIn(rf"0\le f\le{fee}", answers[3])
        self.assertIn(rf"{low}\le p\le{high}-f", answers[3])
        for p, q in combinations_with_replacement(grid, 2):
            clears_three = supply[p] == demand[q] == 3
            self.assertEqual(clears_three, q-p <= fee and low <= p and q <= high)
        self.assertIn(f"-{fee}=0$", answers[3])

    def test_bicycle_visits_by_person(self):
        item = self.sheet("data-science")[0]
        rows = re.findall(r"\((\w+), (yes|no|unknown)\)", item["task"])
        known = [r for _, r in rows if r != "unknown"]
        self.assertIn(f"{100*known.count('yes')/len(known):g}%", item["checks"][0])
        people = {name for name, _ in rows}
        counts = set()
        for fill in ("no", "yes"):
            riders = {name for name, r in rows if (fill if r == "unknown" else r) == "yes"}
            counts.add(len(riders))
        self.assertEqual(set(re.findall(r"\$(\d+/\d+)\$", item["checks"][1])),
                         {f"{count}/{len(people)}" for count in counts})

    def test_cover_crops_and_missing_farms(self):
        item = self.sheet("data-science")[1]
        total, small, large, enrolled_s, enrolled_l, a, b = numbers(item["task"])
        self.assertEqual((small+large, enrolled_l), (total, large))
        weighted = (small*a/enrolled_s + large*b/enrolled_l) / total
        self.assertIn(f"={decimal(weighted)}$", item["checks"][0])
        self.assertIn(str(small-enrolled_s), item["checks"][1])
        minimum = (a+b)/total
        self.assertLess(minimum, weighted)
        self.assertIn(rf"={100*minimum}\%", item["checks"][1])

    def test_bus_rankings_over_every_completion(self):
        task, prompts, answers = self.final("data-science")
        size, ac, nc, ao, no, bc, mc, bo, mo, center, outer = numbers(task)
        self.assertEqual((nc+no, mc+mo, center+outer), (size, size, 100))
        self.assertIn(f"{size} distinct departures", answers[0])
        self.assertIn("Eight of B", task)
        self.assertIn("six percentage points", prompts[3])
        unknown, target = 8, Fraction(6, 100)
        completions = range(unknown+1)
        raw = [bc + bo + k for k in completions]
        self.assertLess(max(raw), ac+ao)
        for total in (ac+ao, min(raw), max(raw)):
            self.assertIn(f"={total}$", answers[1])
        fixed = (center*ac/nc + outer*ao/no)/100
        mixed = [(center*bc/mc + outer*(bo+k)/mo)/100 for k in completions]
        self.assertGreater(min(mixed), fixed)
        for rate in (fixed, min(mixed), max(mixed)):
            self.assertIn(f"{float(rate):.2f}", answers[2])
        boundary = Fraction(re.search(r"w\\le([\d.]+)\$", answers[3])[1])
        self.assertIn("No mix guarantees", answers[3])
        for w in [Fraction(i, 100) for i in range(101)] + [boundary]:
            gains = [w*(bc/mc-ac/nc) + (1-w)*((bo+k)/mo-ao/no) for k in completions]
            self.assertLess(min(gains), target)
            self.assertEqual(max(gains) >= target, w <= boundary)
            if w == boundary:
                self.assertEqual([k for k, g in enumerate(gains) if g >= target], [unknown])
                self.assertEqual(max(gains), target)

    def test_filter_volumes_and_alternative_composition(self):
        item = self.sheet("materials-science")[0]
        volume, mass, light, heavy, num, den = numbers(item["task"])
        components, pores, alternative, _ = item["checks"]
        heavy_volume = mass*num/den/heavy
        light_volume = mass*(den-num)/den/light
        self.assertEqual(heavy_volume, light_volume)
        self.assertIn(rf"${decimal(heavy_volume)}\,\mathrm{{cm^3}}", components)
        solid = heavy_volume + light_volume
        self.assertIn(rf"${decimal(volume-solid)}\,\mathrm{{cm^3}}", pores)
        self.assertIn(rf"${decimal(100*(volume-solid)/volume)}\%", pores)
        self.assertIn(rf"={decimal(mass/solid)}\,", pores)
        # Reconstruct the claimed pore-free mixture and test its measured mass fraction.
        fraction = Fraction(re.search(r"f=(\d+/\d+)", alternative)[1])
        dense_mass = volume*fraction*heavy
        self.assertTrue(0 < fraction < 1)
        self.assertEqual(dense_mass + volume*(1-fraction)*light, mass)
        self.assertNotEqual(dense_mass/mass, num/den)

    def test_strip_unloading_slopes(self):
        item = self.sheet("materials-science")[1]
        force, *readings = numbers(item["task"])
        residual, stresses, slopes, _ = item["checks"]
        strains = []
        for area, start, loaded, final in (readings[:4], readings[4:]):
            strains.append((final-start)/start)
            stress = force / area
            recovery = (loaded-final) / start
            self.assertIn(rf"={stress}\,\mathrm{{MPa}}", stresses)
            self.assertIn(f"${decimal(recovery)}$", slopes)
            self.assertIn(round(stress/recovery), numbers(slopes))
        self.assertEqual(strains[0], strains[1])
        self.assertIn(f"${decimal(strains[0])}$", residual)

    def test_stock_ties_at_every_load_breakpoint(self):
        task, prompts, answers = self.final("materials-science")
        length, force, extension, dense, light, ea, sa, rho_b, eb, sb, *stock = numbers(task)
        self.assertIn("A quarter", task)
        rho_a = (dense + 3*light)/4
        self.assertIn(f"={decimal(rho_a)}$", answers[0])
        proposal, = numbers(prompts[2])
        self.assertLessEqual(force/proposal, sa)
        stretch = force*length/(ea*proposal)
        self.assertGreater(stretch, extension)
        self.assertIn(rf"={decimal(stretch)}\,\mathrm{{mm}}", answers[2])

        def catalog(density, modulus, stress_limit):
            # For each stock size, compute its mass and both limiting loads.
            rates = (stress_limit, extension*modulus/length)
            self.assertLess(rates[1], rates[0])
            continuous_mass = density*length*force/(1000*min(rates))
            self.assertIn(f"${decimal(continuous_mass)}", answers[1])
            return [(density*a*length/1000, min(a*r for r in rates)) for a in stock]

        a, b = catalog(rho_a, ea, sa), catalog(rho_b, eb, sb)

        def lightest(options, load):
            return min((mass for mass, limit in options if load <= limit), default=math.inf)

        for options in (a, b):
            self.assertIn(rf"{decimal(lightest(options, force))}\,\mathrm g", answers[2])
        self.assertLess(lightest(b, force), lightest(a, force))
        start, = numbers(prompts[3])
        low, high = map(int, re.search(r"(\d+)<F\\le(\d+)", answers[3]).groups())
        self.assertEqual(start, low)
        # Feasibility is constant between consecutive limiting loads.
        edges = sorted({limit for _, limit in a+b} | {start, low, high})
        probes = edges + [(u+v)/2 for u, v in zip(edges, edges[1:])] + [edges[-1]+1]
        for load in probes:
            if load >= start:
                self.assertEqual(lightest(a, load) < lightest(b, load), low < load <= high)

    def test_written_answer_keys(self):
        applications = json.loads(BANK.with_name("application.json").read_text(encoding="utf-8"))

        def check(skill, solve):
            with self.subTest(skill=skill):
                item = applications[skill]
                result = solve(*numbers(item["prompt"]))
                self.assertIn(decimal(result), item["acceptedAnswers"])
                # Also check signed, unit-bearing and spelled-out alternatives.
                for alias in item["acceptedAnswers"]:
                    digits = numbers(alias)
                    if digits:
                        self.assertEqual(digits, [result], alias)
                    else:
                        self.assertEqual({"three": 3, "four": 4}[alias], result, alias)

        def tank_spills(limit, initial, rain, draw, second):
            after_draw = max(0, min(limit, initial+rain)-draw)
            return max(0, initial+rain-limit) + max(0, after_draw+second-limit)

        check("ce1-site", lambda unit, scale, a, b: a*b*(scale/unit/100)**2)
        check("ce1-grade", lambda start, fall, run: start-fall*run/100)
        check("ce1-section", lambda width, d, x, y: d*(width+d*x/y))
        check("ce1-quantity", lambda load, swell: 5*load/swell)
        check("ce1-rain", lambda volume, mm, fraction: 1000*volume/(mm*fraction))
        check("ce1-balance", tank_spills)

        check("psy1-claims", lambda n, paused: n-paused)
        check("psy1-measures", lambda *times: sum(t < 4 for t in times))
        check("psy1-control", lambda quiet, sound: sound-quiet)
        check("psy1-perception", lambda travel, cooking: travel-cooking)
        check("psy1-learning", lambda response, n, control, m: response-control)
        check("psy1-memory", lambda n, correct: n-correct)

        check("ec1-tradeoffs", lambda rent, cleaning, storage: max(rent-cleaning, storage))
        check("ec1-margin", lambda a, b, c, fee: max(0, a-fee, b-2*fee, c-3*fee))
        check("ec1-demand", lambda accepts, declines: max(range(int(accepts), int(declines))))
        check("ec1-supply", lambda *costs: sorted(costs)[3])
        check("ec1-equilibrium", lambda offers, excess, extra: min(offers, offers-excess+extra))
        check("ec1-surplus", lambda gain, paid, cost: gain+paid-cost)

        log = applications["ds1-unit"]["prompt"].split("codes ")[1].split(".")[0]
        check("ds1-unit", lambda: len(set(log.split(", "))))
        check("ds1-frame", lambda entries: 200/entries)
        check("ds1-missing", lambda n, yes, no: 100*(n-no)/n)
        check("ds1-bias", lambda n, total, yes, rest: 100*(yes/n-yes/total))
        check("ds1-strata", lambda n, m, a, b: (n*a+m*b)/(n+m))
        check("ds1-compare", lambda a, b, x, y: (a*x+b*y)/100)

        def least_mass(length, minimum, *sizes_and_density):
            *sizes, density = sizes_and_density
            return min(length*area*density/1000 for area in sizes if area >= minimum)

        self.assertIn("mixing speed", applications["mat1-structure"]["prompt"])
        self.assertEqual(applications["mat1-structure"]["acceptedAnswers"], ["processing"])
        self.assertIn("one quarter", applications["mat1-density"]["prompt"])
        check("mat1-density", lambda solid: solid*4/3)
        check("mat1-fractions", lambda mean, low, high: 100*(mean-low)/(high-low))
        check("mat1-stress", lambda width, thickness, limit: width*thickness*limit)
        check("mat1-strain", lambda length, stress, modulus: length*stress/modulus)
        check("mat1-selection", least_mass)
