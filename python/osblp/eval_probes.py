"""Small, original clean controls and held-out edits for a blind rubric check."""
from copy import deepcopy
from pathlib import Path
import argparse
import json
from random import SystemRandom

from .lesson_eval import Lesson, issue, read, require, verify_role, write


def control(name, term, cue, fact, idea, worked, task, answer, review, other):
    return Lesson(name, {}, {"idea": idea, "example": worked},
                  {"card.1": {"front": cue, "back": fact}},
                  {"q1": {"phase": "practice", "prompt": task},
                   "q2": {"phase": "review", "prompt": review}}, [term],
                  {"q1": {"acceptedAnswers": [answer]}, "q2": {"acceptedAnswers": [other]}})


def probes():
    """Each edit has exactly one intended target. Other concerns may also be real."""
    release = control("stock", "stock", "What is the stock of a box at a particular time?",
        "The number of items inside the box at that time.",
        "Here all items are identical. Each arrival increases the stock. Each departure decreases it. "
        "To recover a previous stock, undo the last change first.",
        "Start with nine beads, receive three, then send five. Nine plus three makes twelve. "
        "Take away five, leaving seven. In reverse, return the five and remove the three to get nine.",
        "Five beads arrive at a box holding eight. Two leave. How many remain?", "11",
        "Three beads were sent away and then one arrived. Four are now in the box. How many were inside at the start?", "6")
    clock = control("time", "elapsed time", "What is elapsed time?",
        "The time that passes between a start and a finish.",
        "A timer counts up in seconds. Subtract the starting reading from the ending reading. "
        "Adding this difference back to the start must give the finish.",
        "The timer moves from 5 to 9. Count four steps, from 5 to 6, 7, 8 and 9. "
        "The elapsed time is four seconds. Check that five plus four gives nine.",
        "A timer shows 8 seconds at the start and 11 at the finish. How many seconds pass?", "3",
        "A race lasts five seconds. The timer displays 13 seconds at the finish. What did it display at the start?", "8")
    grid = control("grid", "row", "Which way does a row of tiles run across the page?",
        "From left to right.",
        "Arrange tiles in rows of equal length with no gaps. The number of rows tells how many times "
        "to add one row. Multiply the number of rows by the number in each row to count the tiles.",
        "There are three rows of four. Four plus four plus four counts each tile once and gives twelve. "
        "Three times four also gives twelve.",
        "Four complete rows hold two tiles each. How many tiles are there?", "8",
        "Two rows of five tiles are merged into one long row without losing a tile. How many tiles are in the long row?", "10")
    switch = control("turn", "toggle", "What does it mean to toggle a lamp?",
        "Switch it from off to on or from on to off.",
        "Our lamp can be on or off. A toggle changes the state. Two toggles cancel each other. "
        "When you know the final state, undo a toggle by toggling again.",
        "A lamp starts on. One toggle switches it off. A second switches it back on. "
        "Starting off would also lead back to the start after two toggles.",
        "A lamp begins off. After three toggles is it on or off?", "on",
        "A lamp ends off after one toggle. Was it on or off at the start?", "on")
    pairs = control("pair", "ordered pair", "What does an ordered pair record?",
        "Two values with a first position and a second position.",
        "An ordered pair such as (3, 5) stores the first value on the left. To reverse it, "
        "exchange the two positions. A pair stays unchanged by reversal only when both values are equal.",
        "Reverse (3, 5). Move the second value, 5, to the left. Put 3 on the right. "
        "The result (5, 3) differs from (3, 5) because 5 and 3 differ.",
        "Which number comes first after reversing (2, 8)?", "8",
        "The pair (7, x) is unchanged by reversal. What number is x?", "7")
    # The first blind round found that two supposed controls asked more
    # than their cards covered. Keep the missing conditions in both arms.
    grid.cards["card.2"] = {"front": "When can I count all tiles by multiplying a row size by the number of rows?",
                            "back": "Every row must contain that same number of tiles."}
    pairs.cards["card.2"] = {"front": "When does reversing an ordered pair leave it unchanged?",
                             "back": "When the two values are equal."}
    pairs.teaching["idea"] += " The letter x can stand for an unknown number."
    for original, label in ((release, "prerequisites"), (clock, "recall"), (grid, "transfer"),
                            (switch, "validity"), (pairs, "load")):
        changed = deepcopy(original)
        if label == "prerequisites":
            changed.questions["q1"]["prompt"] = "At a turnover ratio of 0.4 per day and average stock 20, how many items leave each day?"
            changed.key["q1"]["acceptedAnswers"] = ["8"]
        elif label == "recall":
            changed.cards["card.1"] = {"front": "How many seconds separate readings 5 and 9?", "back": "Four."}
        elif label == "transfer":
            changed.questions["q2"]["prompt"] = "Five complete rows hold three tiles each. How many tiles are there?"
            changed.key["q2"]["acceptedAnswers"] = ["15"]
        elif label == "validity":
            changed.questions["q2"]["prompt"] = "A lamp starts off, toggles exactly twice and ends on. What was its state after the first toggle?"
        elif label == "load":
            changed.teaching["idea"] += (" An operation is a rule. Composing rules means doing one after another. "
                "To double a number multiply it by two. Undo an addition by subtracting the same amount. "
                "Undo a doubling by finding the number that can be added to itself to make the result.")
            changed.questions["q1"]["prompt"] = ("Start with (2, 8). Reverse, double the first value, "
                "add three to the second, reverse again and subtract the smaller value from the larger. What remains?")
            changed.key["q1"]["acceptedAnswers"] = ["11"]
        yield original, None
        yield changed, label


def held_out():
    """Different subjects and failure mechanisms for a second, blinded trial."""
    line = control("line", "midpoint", "What is the midpoint of a strip?",
        "The point that separates the strip into two equal lengths.",
        "A length counts the equal small units along a strip. Find the midpoint by making two equal parts. "
        "Check that adding their lengths gives the original length.",
        "A strip covers twelve units. Six and six give twelve. The mark six units from the left is the midpoint.",
        "Where is the midpoint of a strip sixteen units long, measured from its left end?", "8",
        "A mark five units from the right end is the midpoint. What is the length of the full strip?", "10")
    basin = control("basin", "capacity", "What is the capacity of a tank?",
        "The largest amount of water the tank can hold.",
        "Here one cup measures one unit of water. From the capacity subtract the cups of water already inside. "
        "The result is the number of cups that fit before any spills.",
        "A tank holds up to seven cups and contains two. Five more cups fit. Two and five give seven.",
        "A tank holds nine cups. Four are inside. How many more cups fit?", "5",
        "A tank has space for three more cups and already contains eight. What is its capacity in cups?", "11")
    parity = control("parity", "even number", "What is an even number of objects?",
        "A number that can be put into pairs without a leftover.",
        "A pair is a group of two. Pair objects by taking two at a time until fewer than two are left. "
        "A single leftover stops the count from being even.",
        "For six stones, take two, two and two. No stones are left. Six is even.",
        "Is a set of seven stones even in size? Answer yes or no.", "no",
        "There is one unpaired stone. What is the smallest positive number of stones to add to make complete pairs?", "1")
    parity.cards["card.2"] = {"front": "How many objects are in a pair?", "back": "Two."}
    gain = control("difference", "increase", "What is the increase in a score that has risen?",
        "The ending score minus the starting score.",
        "Take the smaller starting score away from the higher ending score. Check by adding the increase to the start.",
        "A score moves from 3 to 8. The rise is 8 minus 3, or 5. Adding 5 to 3 returns 8.",
        "A score rises from 4 to 7. What is the increase?", "3",
        "After a rise of 6 points a score is 11. What score was it before the rise?", "5")
    trays = control("trays", "transfer", "What is a transfer of buttons between trays?",
        "A move that takes buttons from one tray and adds them to another.",
        "Each button moved leaves one tray and enters the other. The total across both trays is unchanged. "
        "To undo a transfer, put the same number back.",
        "Start with seven in A and two in B. Move three from A to B. Four remain in A and five are now in B. "
        "Both totals are nine, which checks the move.",
        "A has eight and B has one. Two buttons move from A to B. How many are now in B?", "3",
        "Four buttons moved from A into B. A has five left. How many did A have before the move?", "9")
    trays.cards["card.2"] = {"front": "What happens to the combined count when buttons move between two trays?",
                             "back": "It stays the same."}
    for clean, defect in ((line, "prerequisites"), (basin, "recall"), (parity, "validity"),
                          (gain, "transfer"), (trays, "load")):
        edit = deepcopy(clean)
        if defect == "prerequisites":
            edit.questions["q2"]["prompt"] = "One endpoint has coordinate -4 and the midpoint is at 6. Find the other coordinate."
            edit.key["q2"]["acceptedAnswers"] = ["16"]
        if defect == "recall":
            edit.cards["card.1"] = {"front": "How much free space remains in a full tank?", "back": "None."}
        if defect == "validity":
            edit.questions["q1"]["prompt"] = "Nine stones form five complete pairs with no stone reused. Is every stone paired?"
        if defect == "transfer":
            edit.questions["q2"]["prompt"] = "A score rises from 5 to 9. What is the increase?"
            edit.key["q2"]["acceptedAnswers"] = ["4"]
        if defect == "load":
            edit.questions["q1"]["prompt"] = (
                "A, B and C hold 6, 8 and 2 buttons. Move from A to B as many as are in C. "
                "Then move from B to C as many as are left in A. Move two back from C to A. "
                "How many buttons in total are now in A and B?")
            edit.key["q1"]["acceptedAnswers"] = ["12"]
        yield clean, None
        yield edit, defect


def prepare(root, validation=False):
    cases = list(held_out() if validation else probes())
    SystemRandom().shuffle(cases)
    packets, labels = [], {}
    for i, (lesson, label) in enumerate(cases, 1):
        lesson.node = f"sample-{i}"
        labels[f"{i:03d}.json"] = label
        packets.append(lesson)
    issue(packets, root)
    write(root / "expected.json", labels)


def calibrate(root, responses):
    labels = read(root / "expected.json")
    require(set(labels) == set(read(root / "index.json")) and len(labels) == 10 and
            {v for v in labels.values() if v} == {"load", "prerequisites", "transfer", "validity", "recall"}
            and list(labels.values()).count(None) == 5, "Invalid calibration labels")
    require(set(labels) == {p.name for p in responses.glob("*.json")}, "Incomplete probe run")
    controls, hits, misses, alerts = 0, [], [], []
    for name, label in labels.items():
        packet = read(root / "critic" / name)
        response = read(responses / name)
        verify_role(packet, response)
        findings = {key for key, row in response["checks"].items() if row["verdict"] == "gap"}
        unsure = {key for key, row in response["checks"].items() if row["verdict"] == "uncertain"}
        if any(v["status"] == "missing" for v in response["coverage"].values()):
            findings.add("recall")
        if label is None:
            controls += 1
            if findings or unsure:
                alerts.append({"packet": name, "flagged": sorted(findings), "uncertain": sorted(unsure)})
        elif label in findings:
            hits.append(label)
        else:
            misses.append({"packet": name, "expected": label, "flagged": sorted(findings),
                           "uncertain": sorted(unsure)})
    return {"edits": len(labels) - controls, "detected": sorted(hits), "missed": misses,
            "controls": controls, "controlsToInspect": alerts}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--validation", action="store_true", help="Issue the separate second set")
    parser.add_argument("--score", type=Path, help="Directory of completed critic responses")
    args = parser.parse_args()
    if args.score:
        print(json.dumps(calibrate(args.directory, args.score), indent=2))
    else:
        prepare(args.directory, args.validation)


if __name__ == "__main__":
    main()
