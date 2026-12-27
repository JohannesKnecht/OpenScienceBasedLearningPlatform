export const MARKED =
  /`([^`\n]+)`|(?<![\\$])\$\$((?:\\[\s\S]|[^\\`$])+)\$\$(?!\$)|(?<![\\$])\$(?!\s)((?:\\[^\n]|[^\\`$\n])+)(?<!\s)\$(?![\d$])/g

export const tex = (value: string) => value
