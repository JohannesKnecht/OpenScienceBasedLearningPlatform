# Open Science Based Learning Platform

[Deutsch](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=de) · [English](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=en)

A bilingual, browser-based workspace. The app uses Vue, TypeScript and system fonts. Progress stays in your browser profile. Save a backup before clearing site data.

## Development

Use Node.js 24 and run the following from the repository root.

```sh
npm ci --ignore-scripts
npm run check
./node_modules/.bin/playwright-core install chromium webkit
npm run browsers
```

The browser checks use disposable profiles and a loopback server. They also work without a network connection after installation. GitHub Pages serves the verified production build. Use `npm run dev` for local development.

Read [AGENTS.md](AGENTS.md) before sharing changes. The release includes the applicable third-party software notices.
