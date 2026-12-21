// Consume the fragment before the hash router initializes.
export const incoming = location.hash.startsWith('#transfer=') ? location.hash.slice(10) : ''
if (incoming) history.replaceState(null, '', location.pathname + '#/learn')
