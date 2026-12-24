/// <reference types="vite/client" />

declare module 'virtual:osblp-content' {
  export const index: unknown
  export const chunks: { file: string; owners: string[]; size: number }[]
}
