export const MARKED =
  /`([^`\n]+)`|(?<![\\$])\$\$((?:\\[\s\S]|[^\\`$])+)\$\$(?!\$)|(?<![\\$])\$(?!\s)((?:\\[^\n]|[^\\`$\n])+)(?<!\s)\$(?![\d$])/g

// A math tile contains a single token, without the inline markers.
export const tex = (value: string) => {
  const token = value.trim()
  if (/^[A-Za-z]{2,}$/.test(token)) return value
  return token && !/[`$\n]/.test(token) ? '$' + token + '$' : value
}
