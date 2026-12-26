# Can I pick a course on my first visit?

The first lesson is a suggestion. A new learner should be able to start it immediately or see how to pick a different course. Someone looking for a title should be able to search, and someone exploring should be able to browse.

[Patall, Cooper and Robinson (2008)](https://pubmed.ncbi.nlm.nih.gov/18298272/) found an average benefit of choice for motivation in 41 studies, with differences across settings and kinds of choice. That gives a reason to offer a choice here. It cannot tell us which layout works. [W3C guidance on multiple ways to find pages](https://www.w3.org/WAI/WCAG22/Understanding/multiple-ways.html) describes search and navigation through categories. We tried making both visible before committing to a learning path.

## Test

For each language, open a fresh Chromium profile at 360 × 640 CSS pixels, default zoom, on the production build. Start at `#/learn` without progress. Measure the course link, follow it, and measure the course search field without scrolling. Wait for the text and fonts to load. Compare the top and bottom positions from `9d195f4` against a start card with a second action, search above the study programs and a collapsible set of programs. Round positions to the nearest pixel.

| Language | Course link before | Course link after | Search before | Search after |
| --- | ---: | ---: | ---: | ---: |
| English | 575–618 | 462–516 | 903–947 | 193–237 |
| German | 575–618 | 462–516 | 925–969 | 193–237 |

The old link fit near the bottom of the screen. The search field required scrolling in both languages. In the revised layout the link is 54 pixels high and both actions and the search fit on their respective screens. Keep the primary Start button and offer Choose a course immediately below it. A search puts results first. Clearing it restores the programs at the top.

The production browser tests cover reaching search, expanding the programs, selecting courses, reloading the plan and starting the selected subject. This measures layout and functionality. We still need to observe whether new learners find their intended course faster and whether they return to it.
