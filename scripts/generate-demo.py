"""Generate the original public demo curriculum (no private or third-party course content)."""

import json
import argparse
import json
from pathlib import Path
# id, title, prerequisite ids, Wikipedia background, lesson, worked example + solution,
# then three independent multiple-choice items (lesson check, review, diagnostic).
ROWS = [
    ("rotation", "Rotation and an axis", [], "Rotation",
     "Rotation is a turn about an axis, an imaginary line through or fixed relative to an object. To solve a motion question, look for a change in which way the object faces, not a change in where its centre is.",
     ("A stool turns while its base stays in the same place. What moves?", "The seat rotates about the vertical line through its centre."),
     ("A skating top spins without moving across the ice. Which motion does it show?", "Rotation", "An orbit around the rink", "Straight-line motion"),
     ("A wheel turns on a stand. What represents its axis?", "The line through the axle", "The outer rim", "A spoke on the wheel"),
     ("A chair swivels at a desk. What establishes there is rotation?", "It faces a new direction", "It gained mass", "Its centre moved to a different desk")),
    ("orbit", "Orbits", [], "Orbit",
     "An orbit is a path one object follows around another, usually because gravity bends its motion. To solve a comparison, track the moving object's centre relative to the other body.",
     ("A satellite circles Earth while adjusting its antenna. Which part is orbital motion?", "The satellite's centre follows a path around Earth; the antenna's adjustment is separate."),
     ("A moon travels around its planet while one face stays pointed toward it. What describes the trip around the planet?", "An orbit", "Only rotation about the Moon's axis", "A straight-line fall"),
     ("Which motion identifies an orbit?", "A probe's centre repeatedly travels around a planet", "A probe turns around its own axis", "A probe opens a panel"),
     ("Which feature distinguishes an orbit from spinning in place?", "The centre travels around another body", "The object changes colour", "The object has an axis")),
    ("reflected-light", "Seeing reflected light", [], "Diffuse_reflection",
     "A luminous body emits light. A surface can instead redirect incoming light toward you. To solve a light-path question, trace light from its source to the reflecting surface and then to the observer.",
     ("A lamp lights a wall and you can see the wall. Trace the light.", "It travels from the lamp to the wall and then to your eyes."),
     ("You see a white ball that is lit by a lamp. What path accounts for that?", "Lamp → ball → eyes", "Ball → lamp → eyes", "Eyes → ball → lamp"),
     ("An unpowered reflector shines when headlights point at it. What supplies that light?", "The headlights", "The reflector's battery", "The road surface"),
     ("Where does visible moonlight mostly originate?", "The Sun", "Inside the Moon", "Earth's shadow")),
    ("moon-phases", "Phases of the Moon", ["orbit", "reflected-light"], "Lunar_phase",
     "The Sun lights about half the Moon. The phase is how much of that lit half we see as the Moon orbits. To solve a phase question, compare the Moon's sunlit side with the side facing Earth.",
     ("The sunlit half faces mostly away from Earth. What does an observer see?", "Mostly the dark side. Near that geometry, at most a small sunlit sliver is visible."),
     ("The Moon's sunlit half mostly faces Earth. What should the observer see?", "A mostly bright disk", "A disk that is necessarily all dark", "A disk lit only by Earth"),
     ("Why does the visible bright fraction change over the month?", "The viewing angle changes along the Moon's orbit", "The Sun repeatedly turns off", "Earth's shadow always covers the Moon"),
     ("What drives an ordinary crescent phase?", "A limited view of the Moon's sunlit half", "A crater cutting into the Moon", "Moonlight produced only at the rim")),
    ("eclipses", "Eclipse alignments", ["moon-phases"], "Eclipse",
     "An eclipse occurs when one body blocks light from reaching another. To solve an eclipse question, put the Sun first and identify the middle body, which casts the shadow.",
     ("The order is Sun, Moon, Earth. The bodies are aligned. Which surface receives the shadow?", "A small part of Earth receives the Moon's shadow: a solar eclipse there."),
     ("The order is Sun, Earth, Moon, in an exact line. What happens?", "A lunar eclipse", "A solar eclipse on Earth", "No shadow can reach the Moon"),
     ("During a solar eclipse observed from Earth, which object casts the shadow?", "The Moon", "Earth", "The observer"),
     ("Why is there not a solar eclipse every new moon?", "The Moon often passes above or below the needed alignment", "The Moon normally emits its own light", "The Sun ceases to illuminate Earth at new moon")),
    ("spin-orbit", "Rotation that stays in step with an orbit", ["rotation", "orbit"], "Tidal_locking",
     "A synchronously rotating moon turns once about its own axis in the time it orbits once in the same direction. To solve a facing question, follow its marked side for a whole circuit.",
     ("A toy ball walks around a marker while its painted dot always points at the marker. How far did the ball rotate?", "One full turn; the dot had to face a new direction as the ball went around."),
     ("How many times must a synchronous moon turn in three complete orbits?", "Three times", "Zero times", "One time"),
     ("A locked moon shows the same face to its planet. What is true about its rotation?", "It rotates once per orbit", "It never rotates", "It rotates twice per orbit"),
     ("What must stay in step for one face to keep pointing toward the planet?", "The period of the spin and the period of the orbit", "The moon's mass and radius", "The planet's temperature and brightness")),
    ("day-night", "Day and night", ["rotation"], "Daytime",
     "Earth's rotation turns a location into sunlight and later away again. To solve a day/night question, check whether the point faces the Sun at that moment.",
     ("A dot on a globe faces a lamp representing the Sun. What will happen after about half a turn?", "It will face away from the lamp, representing night."),
     ("A town turns into the sunlit half of Earth. Which transition is occurring?", "Sunrise", "Sunset", "A change of season"),
     ("Which motion gives a town repeated days and nights?", "Earth rotates", "The Moon changes phase", "Clouds change shape"),
     ("A point on the unlit side of a model Earth is experiencing what?", "Night", "Noon", "A solar eclipse by definition")),
    ("seasons", "Why seasons change", ["orbit"], "Season",
     "Earth's tilted axis changes how much sunlight each hemisphere receives as Earth goes around the Sun. To solve a season question, locate the hemisphere tilted toward the Sun: it normally has longer days and a higher midday Sun.",
     ("The Southern Hemisphere is tilted toward the Sun. Which hemisphere normally has summer?", "The Southern Hemisphere. It receives longer and more direct daylight."),
     ("In June, the Northern Hemisphere tilts toward the Sun. What typically happens to daylight there?", "Days are longer than in winter", "Days are shorter than in winter", "All locations have exactly twelve hours of daylight"),
     ("The Northern Hemisphere has summer. Which season does the Southern Hemisphere have?", "Winter", "Summer", "The same season only at night"),
     ("Which explains opposite seasons in the two hemispheres?", "Earth's tilted axis changes sunlight in opposite ways", "One hemisphere is always closer to the Sun", "The Moon alternates which hemisphere receives sunlight")),
    ("evaporation", "Evaporation", [], "Evaporation",
     "Evaporation happens when molecules leave the surface of a liquid and enter the air as vapour. It can happen below the boiling point. To solve a drying example, check if liquid is leaving a surface as gas.",
     ("A puddle shrinks on a mild afternoon without boiling. What happened?", "Some liquid water at the surface entered the air as vapour."),
     ("Wet clothes dry on a clothesline in cool weather. Which process removes the water?", "Evaporation", "Freezing", "Condensation"),
     ("What state is the water in after it evaporates?", "Gas", "Liquid", "Solid"),
     ("Can a cup of water evaporate without boiling?", "Yes, molecules can leave its surface", "No, water must bubble", "Only if it first freezes")),
    ("condensation", "Condensation", ["evaporation"], "Condensation",
     "Condensation is the change from gas to liquid. Air containing water vapour can cool enough for droplets to form. To solve a droplet question, locate the vapour and the surface or region that cools it.",
     ("Droplets show up on the outside of a cold glass. Where did the water come from?", "Water vapour in the surrounding air cooled and condensed."),
     ("Droplets form on a cold window from moist indoor air. Which change occurred?", "Water vapour became liquid", "Liquid evaporated into the window", "The glass melted"),
     ("What precedes condensation on a chilled bottle?", "Air near its surface cools", "Water inside always leaks through", "The bottle heats the room"),
     ("What state does water vapour enter when it condenses into dew?", "Liquid", "Gas", "Solid")),
    ("clouds", "Clouds and precipitation", ["condensation"], "Cloud",
     "As moist air rises it can expand and cool. Condensation can form tiny droplets; sufficiently cold clouds also contain ice. To solve a cloud-versus-rain question, ask whether the droplets or crystals grew enough to fall.",
     ("Tiny droplets form high above the ground but stay suspended. What has formed?", "A cloud. Those droplets have not yet produced rain at the ground."),
     ("Small cloud droplets join to form larger drops that reach the ground. What is that?", "Precipitation", "Evaporation at the ground", "Rotation of Earth"),
     ("What can rising, cooling moist air produce before rain falls?", "Suspended cloud droplets", "Only invisible dry air", "A surface stream"),
     ("How does a suspended cloud droplet differ from a raindrop reaching the ground?", "The raindrop has grown enough to fall through the air", "Only the cloud droplet contains water", "The raindrop is necessarily frozen")),
    ("water-cycle", "Putting the water cycle together", ["clouds"], "Water_cycle",
     "Water can move from a surface into the air by evaporation, condense into cloud droplets, then fall as precipitation. It may flow downhill and collect in rivers or lakes. To solve a path question, track each location and each change of state in order.",
     ("Trace water from a lake into the atmosphere, then downhill from a hill.", "It evaporates from the lake, condenses aloft, falls on the hill, and can flow downhill as runoff."),
     ("Which path could take lake water to a cloud and then back onto land?", "Evaporation → condensation → precipitation", "Condensation → freezing → evaporation", "Precipitation → condensation → evaporation"),
     ("Rain lands on a slope and flows into a stream without changing state. What is that part called?", "Runoff", "Condensation", "Evaporation"),
     ("Which step brings atmospheric water back to the ground as rain?", "Precipitation", "Evaporation", "Infiltration")),
]

COURSES = [
    ("astronomy", "Astronomy", "How Earth, the Moon, and the Sun move and line up."),
    ("earth-sky", "Earth & Sky", "Use the same learning loop to explain daylight, seasons, and water."),
]


def build():
    result = {
        "schemaVersion": "1.0", "metadata": {
            "projectName": "Open Science Based Learning Platform",
            "defaultLocale": "en", "contributionModel": "github",
        },
        "tracks": [{"id": "science-demo", "title": "Science Demo", "tagline": "Explore two sample courses",
                    "description": "Original introductory examples; not a full science curriculum.",
                    "courseIds": [c[0] for c in COURSES], "tags": ["demo", "science"]}],
        "courses": [], "modules": [], "lessons": [], "skills": [], "assessments": [], "reviews": [],
        "xp": {"events": {"diagnosticComplete": 10, "lessonComplete": 10, "skillMastery": 5, "reviewSuccess": 4}},
    }

    def item(key, kind, options, index):
        prompt, answer, wrong_a, wrong_b = options
        choices = [answer, wrong_a, wrong_b]
        offset = index % len(choices)
        return {"id": f"{key}-{kind}-item", "skillId": key, "type": "multiple-choice",
                "prompt": prompt, "options": choices[offset:] + choices[:offset],
                "correctAnswer": answer, "explanation": f"{answer}. {lessons_by_key[key][4].split(' To solve')[0]}"}

    def assessment(key, kind, title, items, lesson_id=None):
        value = {"id": key, "type": kind, "title": title, "description": "Use what you can recall.",
                 "skillIds": [i["skillId"] for i in items], "items": items,
                 "passRule": {"minCorrect": len(items) if kind != "diagnostic" else 1},
                 "metadata": {"difficulty": 1, "calculatorAllowed": False}}
        if lesson_id:
            value["lessonId"] = lesson_id
        return value

    lessons_by_key = {row[0]: row for row in ROWS}
    diagnostic = []
    for group, (course_id, course_title, description) in enumerate(COURSES):
        module_id = f"{course_id}-basics"
        rows = ROWS[group * 6: group * 6 + 6]
        keys = [row[0] for row in rows]
        result["courses"].append({
            "id": course_id, "trackId": "science-demo", "title": course_title, "tagline": description,
            "description": description, "moduleIds": [module_id],
            "entryAssessmentId": "demo-diagnostic", "dailyXpGoal": 20, "weeklyStudyDays": 5,
        })
        result["modules"].append({"id": module_id, "courseId": course_id, "badge": f"0{group + 1}",
                                  "title": course_title, "summary": description,
                                  "lessonIds": keys, "skillIds": keys})
        for i, (key, title, prereqs, source, body, example, check, review, diag) in enumerate(rows):
            check_id, review_id, review_ass = f"{key}-check", f"{key}-review", f"{key}-review-check"
            result["skills"].append({"id": key, "title": title, "description": body.split(" To solve")[0],
                "prerequisiteSkillIds": prereqs, "lessonIds": [key], "masteryAssessmentIds": [check_id],
                "reviewIds": [review_id], "metadata": {"domain": course_id, "difficulty": 1, "tags": ["demo"]}})
            result["lessons"].append({"id": key, "moduleId": module_id, "title": title,
                "summary": body.split(" To solve")[0], "objective": title, "estimatedMinutes": 4,
                "skillIds": [key], "prerequisiteSkillIds": prereqs,
                "sections": [{"id": f"{key}-lesson", "title": "Lesson", "body": [body]}],
                "workedExamples": [{"id": f"{key}-example", "prompt": example[0], "steps": [example[1]]}],
                "assessmentId": check_id, "metadata": {"author": "OSBLP", "status": "demo",
                  "source": {"label": "Wikipedia background", "url": f"https://en.wikipedia.org/wiki/{source}"}}})
            result["assessments"].extend([
                assessment(check_id, "lesson-check", title, [item(key, "check", check, i)], key),
                assessment(review_ass, "review", f"Review: {title}", [item(key, "review", review, i + 1)]),
            ])
            result["reviews"].append({"id": review_id, "skillId": key, "title": title,
                                      "assessmentId": review_ass, "initialIntervalDays": 2})
            diagnostic.append(item(key, "diagnostic", diag, i + 2))
    result["assessments"].insert(0, assessment("demo-diagnostic", "diagnostic", "Optional science placement", diagnostic))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate the public demo curriculum.")
    parser.add_argument("--check", action="store_true", help="Check JSON without writing files.")
    args = parser.parse_args()
    path = Path(__file__).resolve().parents[1] / "frontend/src/content/curriculum.json"
    expected = (json.dumps(build(), indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        if not path.is_file() or path.read_bytes() != expected:
            parser.exit(1, "Demo curriculum is stale. Run npm run content:generate in frontend/.\n")
    else:
        path.write_bytes(expected)
