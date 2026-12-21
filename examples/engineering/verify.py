"""Independent branch-current integration for the virtual sensor lab (SI units)."""
import math
from itertools import product


def response(top, bottom, load, capacitance, t, dt=0.001):
    """Advance the charge balance by the midpoint method, starting uncharged."""
    def rate(v):
        return ((5 - v) / top - v / bottom - v / load) / capacitance

    steps = max(1, math.ceil(t / dt))
    h = t / steps
    v = 0.0
    for _ in range(steps):
        v += h * rate(v + h * rate(v) / 2)
    return v


def operating_point(top, bottom, load, capacitance):
    # Solve the node equation with source amplitude one for the ripple test.
    g = 1/top + 1/bottom + 1/load
    voltage = 5/top/g
    current = (5-voltage)/top
    tau = capacitance/g
    gain = abs((1/top)/(g + 4j*math.pi*capacitance))
    return voltage, current, tau, gain


def designs():
    parts = (4700, 6800, 8200, 10000, 15000, 22000, 33000)
    for a, b, c in product(parts, parts, (100e-6, 220e-6, 470e-6)):
        args = a, b, 30000, c
        v, i, tau, gain = operating_point(*args)
        if (2.95 <= v <= 3.05 and i <= .00035 and .8 <= tau <= .95
                and gain <= .06 and response(*args, 2.2) >= .9*v):
            yield args


if __name__ == "__main__":
    for design in designs():
        print("Top, bottom, load, C (SI)", design)
        for load in (15000, 30000, 60000):
            args = design[0], design[1], load, design[3]
            v, i, tau, gain = operating_point(*args)
            print(f"{load} Ω  {v:.5f} V  {i*1000:.5f} mA  τ={tau:.5f} s  "
                  f"gain={gain:.5f}  v(2.2)={response(*args, 2.2):.5f} V")
