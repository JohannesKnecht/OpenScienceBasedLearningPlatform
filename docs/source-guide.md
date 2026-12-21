# Sources for school and university subjects

Use Wikipedia for technical vocabulary, relationships and leads to original references. An article link alone does not establish a teaching sequence, expected prior knowledge or a right to republish text. Check the [Wikimedia terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) before reusing material. Check every media file separately.

Design an original course around a final task. Use published standards to check for missing competencies after drafting. A public URL alone does not grant permission to copy a syllabus. Keep programming tools and small projects inside subject modules.

| Purpose | Reference | Reuse notes |
| --- | --- | --- |
| School progression | England's [computing](https://www.gov.uk/government/publications/national-curriculum-in-england-computing-programmes-of-study/national-curriculum-in-england-computing-programmes-of-study), [mathematics](https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study) and [science](https://www.gov.uk/government/publications/national-curriculum-in-england-science-programmes-of-study/national-curriculum-in-england-science-programmes-of-study) programmes | Open Government Licence v3.0 unless otherwise stated. Check exclusions and acknowledge the source. |
| Undergraduate CS coverage | [ACM/IEEE-CS/AAAI CS2023](https://csed.acm.org/final-report/) | Reference for scope. No reuse grant assumed. |
| Data structures | Pat Morin, [Open Data Structures](https://opendatastructures.org/) | The publisher allows commercial adaptation with attribution. Check the edition and its licence. |
| Algorithms | Jeff Erickson, [Algorithms](https://jeffe.cs.illinois.edu/teaching/algorithms/) | CC BY 4.0 for the book. Separate lecture notes carry stricter terms. |
| Electrical engineering | [Lessons in Electric Circuits](https://www.ibiblio.org/kuphaldt/electricCircuits/) | The [DC](https://www.ibiblio.org/kuphaldt/electricCircuits/DC/DC_A3.html) and [AC](https://www.ibiblio.org/kuphaldt/electricCircuits/AC/AC_A3.html) online appendices specify CC BY 4.0. Check the exact edition and third-party figures. |

Write original lessons, exercises and graphics. For any specifically authorized reuse, record author, work, edition, permalink, exact licence, exclusions and changes. Preserve required notices alongside the material. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) allows adaptation and commercial use subject to its conditions. Code licensing does not replace content licensing. Check [MIT OCW terms](https://ocw.mit.edu/pages/privacy-and-terms-of-use/) and [OpenStax University Physics II](https://openstax.org/books/university-physics-volume-2/pages/preface) carefully. Their noncommercial and share-alike terms limit redistribution options.

For broad reuse with minimal copyright conditions, [Wikidata's structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) is offered under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Use labels, identifiers and relationships as leads. Check the cited evidence and write original explanations. The waiver does not cover linked articles, arbitrary images, trademarks or personal rights.

## Optional offline wording check

Keep any permitted reference text outside the repository. From the project root, with the Python tools installed, compare one UTF-8 plain-text file against the course banks.

```sh
python -m osblp.course_overlap content --reference /outside/text.txt --min-words 8
```

The check compares each JSON string separately, normalizes Unicode and case, and treats punctuation as word boundaries. Eight consecutive matching words trigger a match by default. Overlapping matches on the same alignment appear as one longer passage.

The command runs locally in memory. It prints counts, relative bank names, JSON pointers and one-based word positions in each field and the reference. It omits the matching words and the reference path. Keep file names and JSON field names free of sensitive information. A completed check exits successfully even if matches need attention.

Inspect flagged passages manually. Common definitions can coincide, while paraphrases, rearrangements, short phrases, diagrams and copied teaching sequences can escape detection. A clean report cannot establish originality, grant reuse rights or replace a human review of sources and licences.
