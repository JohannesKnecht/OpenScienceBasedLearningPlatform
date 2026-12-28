# Technical details

[Project overview](../README.md) · [Engineering rules](../AGENTS.md)

The workspace uses Vue and TypeScript, system fonts and a hash router. It reads data on demand from the same origin. The public app requires no account. A language query such as `?language=de#/learn` selects the interface language. Progress stays in this browser profile. Download a backup before clearing site data.

## Local development

Use Node.js 24 and run the following from the repository root.

```sh
npm ci --ignore-scripts
npm run dev
```

The interface and local tools remain accessible if the remote directory is unavailable.

## Verification

```sh
npm run check
./node_modules/.bin/playwright-core install chromium webkit
npm run browsers
```

The browser checks require network access to the published catalogue. A loopback server serves the local build and relays anonymous requests for the catalogue, graph and selected materials. The response bytes stay in memory for one run. The checks use temporary profiles in Chromium and WebKit in German and English at 360 × 640 and 1440 × 900. The graph also runs at 1418 × 745. The journey also looks for the notice about AI on the start page, in the catalogue, in a course and before the first step of a lesson. Test output is limited to pass or fail.

## Delivery

GitHub Pages serves the production build after the checks on the main branch. Review changes in private before sharing a branch. Check the dependency lock, graphic identities and bundled software notices against the reviewed versions. Never change a recorded identity just to make a check pass. After publication the workflow compares the deployed entry page to the checked build, verifies the scripts and notices, and opens the public site directly in fresh Chromium profiles. Run `node tools/live.mjs` to repeat the checks against the currently published site. The release digest comparison is mandatory in CI.
