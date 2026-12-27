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

Browser tests use temporary profiles and a loopback server. They cover German and English in Chromium and WebKit at 360 × 640 and 1440 × 900. With no status URL configured they also exercise the unavailable state. Once installed, the local checks need no external service.

## Delivery

GitHub Pages serves the production build after the checks on the main branch. Review changes in private before sharing a branch. Check the dependency lock, graphic identities and bundled software notices against the reviewed versions. Never change a recorded identity just to make a check pass. Verify the deployed language links, scripts, operator information and notices after release.
