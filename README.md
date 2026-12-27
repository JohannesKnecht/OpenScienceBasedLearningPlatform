# Open Science Based Learning Platform

[Deutsch](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=de) · [English](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=en)

A bilingual, browser-based workspace. The app uses Vue, TypeScript and system fonts. Progress stays in your browser profile. Save a backup before clearing site data.

## Wie du hier lernst

[Die vier Lernmethoden in der App ansehen](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=de#/how)

Heute ist eine Erklärung noch frisch. Kannst du den Gedanken in vier Wochen selbst formulieren? OSBLP verbindet kurze Lernschritte mit späteren Gelegenheiten, dich zu erinnern.

- **Wissensgraph**. Die Karte zeigt, welche Lektionen aufeinander aufbauen. Beim Öffnen prüft die App die hinterlegten Voraussetzungen anhand deines Lernstands. Ein bestandener Kurztest ist ein Anhaltspunkt für deinen nächsten Schritt.
- **Aktives Abrufen (Active Recall)**. Erst versuchst du selbst zu antworten. Danach siehst du die Erklärung oder vergleichst deine Antwort mit der Rückseite einer Karte. So kannst du erkennen, was du schon ohne Hilfe weißt.
- **Verteiltes Wiederholen (Spaced Repetition)**. Die App plant Fragen an späteren Tagen ein. Wie eine Wiederholung läuft, beeinflusst die nächsten Abstände. Diese Pausen können helfen, Gelerntes länger zu behalten.
- **Abwechselndes Üben (Interleaving)**. Wenn mehrere Themen fällig sind, können sich ihre Karten abwechseln. Gerade bei ähnlichen Aufgaben kann der Wechsel helfen, Unterschiede zu erkennen. Derzeit bestimmt die Fälligkeit die Auswahl. Die App sucht keine ähnlichen Paare heraus.

Die Methoden orientieren sich an der Lernforschung. Ihre Wirkung hängt unter anderem von der Aufgabe und dem Vorwissen ab. Wie gut OSBLP selbst wirkt, wurde bisher nicht in einer Studie mit Lernenden geprüft.

## How you learn here

[Explore the four methods in the app](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/?language=en#/how)

An explanation is still fresh today. Could you put it in your own words four weeks from now? OSBLP pairs short lessons with later opportunities to recall what you learned.

- **Knowledge graph**. A map shows which lessons build on others. The app checks recorded progress against the prerequisites for a new lesson. Passing a quick check helps guide the next step.
- **Active recall**. Try answering first. Then read the explanation or compare your answer with the back of a card. You can see what you can recall without help.
- **Spaced repetition**. The app schedules questions for later days. Review results influence future intervals. Gaps between attempts can help knowledge last longer.
- **Interleaving**. When several topics are due, the app can alternate their cards. Switching between similar tasks can help you notice which approach fits. Cards are currently grouped by due date without matching for similarity.

Learning research informs these choices. Outcomes depend on factors such as the task and what you already know. No study with learners has yet tested the effectiveness of OSBLP itself.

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
