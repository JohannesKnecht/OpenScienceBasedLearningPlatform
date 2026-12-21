import math
import unittest

from engineering.verify import designs, operating_point, response


class SensorTest(unittest.TestCase):
    def test_design_and_step(self):
        self.assertEqual(list(designs()), [(6800, 15000, 30000, 220e-6)])
        for load in (15000, 30000, 60000):
            parts = 6800, 15000, load, 220e-6
            v, i, tau, gain = operating_point(*parts)
            self.assertAlmostEqual(i, v/15000 + v/load)
            self.assertEqual(2.95 <= v <= 3.05, load == 30000)
            self.assertLess(gain, .06)
            for t in (0, tau, 2.2):
                self.assertAlmostEqual(response(*parts, t), -v*math.expm1(-t/tau), places=6)
