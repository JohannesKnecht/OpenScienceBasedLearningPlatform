const WIDTHS: [RegExp, number][] = [
  // Signs from the font for symbols are wider than letters. The bold ones need the most room.
  [/[◆◇▲△▶◀★☆♥W]/, 1.1],
  [/[●○■□◎✕→←]/, 1],
  [/[\sijlI|!'’]/, 0.28],
  [/[rft1J.,:;()[\]·"/-]/, 0.42],
  [/[mwMOQGC@%…↑]/, 0.88],
  [/[A-ZÄÖÜbdgopq48+=]/, 0.7],
  [/./, 0.6],
]

export const textWidth = (text: string, size = 13) =>
  [...text].reduce((sum, char) => sum + WIDTHS.find(([kind]) => kind.test(char))![1], 0) * size

export const show = (value: number) => {
  const text = String(Number(value.toFixed(6))).replace('-', '−')
  return globalThis.document?.documentElement.lang === 'de' ? text.replace('.', ',') : text
}
