# Repository instructions

- Open pull requests against `main`. GitHub Actions checks every push; only a checked push to `main` publishes the demo.
- Keep the demo browser-only. Do not copy private course content or personal progress into this repository.
- The public authoring banks are in `content/` and compile with `scripts/generate-demo.py`. Follow `docs/curriculum-workflow.md`: one focused Knowledge Point, definitions before use, worked reasoning, multiple application variants and independent review and diagnostic items. Do not copy private course content.
- Keep `frontend/src/content/curriculum.json` in sync with the generator. Run `npm run check` in `frontend/` and `python -m unittest discover -s python` after installing the Python package.
- Keep the Python tooling separately usable. Do not introduce any backend or cloud deployment for the public demo.
