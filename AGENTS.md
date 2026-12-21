# Repository instructions

- Open pull requests against `main`. GitHub Actions checks every push; only a checked push to `main` publishes the platform.
- The public browser app stores progress locally. Do not copy private course content or personal progress into this repository.
- The public authoring banks are in `content/` and compile with `scripts/build-curriculum.py`. Follow `docs/curriculum-workflow.md`: one focused Knowledge Point, definitions before use, worked reasoning, multiple application variants and independent review and diagnostic items. Do not copy private course content.
- Keep `frontend/src/content/curriculum.json` in sync with the generator. Run `npm run check` in `frontend/` and `python -m unittest discover -s python` after installing the Python package.
- Keep the Python tooling separately usable. Private integrations own authentication and synchronization; never copy their data or credentials into this repo.
- For new courses, follow `docs/topic-to-course.md`: the user supplies a broad field, Wikipedia leads to references for factual checks, and the research determines the scope. Do not use any existing course or syllabus as a template. Write the graph, lessons, examples, illustrations, and assessments independently.
- For a topic request, use `python -m osblp.course_studio brief` with the shared workspace. Follow the reusable authoring loop in `docs/topic-to-course.md`. Include a transfer task, rubric and scope limits. Run the strict audit and issue a blind packet. Never represent author agreement or automated tests as independent subject review.
- Organize the public catalog around school or university subjects. Put tools, programming fundamentals and projects inside subject modules. See `docs/source-guide.md` for reference and licensing notes.
