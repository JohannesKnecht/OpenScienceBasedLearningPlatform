/// <reference types="vite/client" />

declare module 'virtual:osblp-content' {
  type TextFile = { file: string; owners: string[]; size: number }
  export const index: unknown
  export const chunks: TextFile[]
  /** The same files with German texts. `english` names the courses that are mostly untranslated. */
  export const german: { index: TextFile; chunks: TextFile[]; english: string[] }
}
