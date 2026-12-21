# Curriculum workflow

1. Edit the original demo rows in [the generator](../scripts/generate-demo.py).
2. Keep the lesson, example and check aligned with the same skill. Link only prerequisites the learner actually needs. Write fresh examples and distractors. Use independent review and diagnostic items. Add a background source for each skill.
3. Run `npm run content:generate` and then `npm run check` in `frontend/`. Commit the generated [curriculum JSON](../frontend/src/content/curriculum.json) together with the generator change.
4. Open a pull request against `main`. GitHub Actions checks the generated content, frontend and standalone Python package.

Only original public demo material belongs here; private lessons and learner data remain separate.
