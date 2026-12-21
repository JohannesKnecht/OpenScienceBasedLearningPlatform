# Repository instructions

- Open pull requests against `main`. GitHub Actions checks every push; only a checked push to `main` publishes the demo.
- Keep the demo browser-only. Do not copy private course content or personal progress into this repository.
- The demo generator is `scripts/generate-demo.py`. Use original explanations and questions; cite background sources. Keep each lesson focused on one skill with prerequisites, one worked example, and one multiple-choice lesson check with an explanation. Use independent questions for diagnostic and review.
- Keep `frontend/src/content/curriculum.json` in sync with the generator. Run `npm run content:validate` in `frontend/` and `python -m unittest discover -s python` after installing the Python package.
- Keep the Python tooling separately usable. Do not introduce any backend or cloud deployment for the public demo.
