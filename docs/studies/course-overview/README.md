# One reader for a whole course

The [last readers](../last-readers/README.md) of a course get four lessons at a time. Nobody follows the course from its first lesson to its last. So a step that no lesson taught, a condition that a later lesson breaks or one thing under two names can stay.

## Method

Two finished small courses, economics and optics, went to three readers as a whole. One reader got the prompt of the last readers. Two others got a [prompt](overview.md) that asks for faults between lessons. A separate run then checked each finding against the text. The confirmed findings of all readers together are the known faults, 17 in economics and 11 in optics.

## Result

| Reader | Findings, economics | Of them known faults | Cost | Findings, optics | Cost |
| --- | --- | --- | --- | --- | --- |
| Old prompt, medium model | 7 | 3 of 17 | 0.34 | 10 | 0.43 |
| New prompt, medium model | 12 | 8 of 17 | 0.38 | 13 | 0.42 |
| New prompt, large model | 20 | **11 of 17** | 0.78 | 19 | 0.74 |

The cost is in US dollars.

## Decision

The new prompt with the large model finds the most. It is not part of the factory yet. Courses now move to [small lessons](../small-lessons/README.md), where one run plans the whole way and another one reads this plan from start to end. If faults between lessons still show up there, this prompt is the next thing to try.

## Limits

Two small courses, and no reader found everything. We counted the known faults for economics only. The check of the findings comes from a language model of the same provider.
