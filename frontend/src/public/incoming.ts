// Remove the private fragment before the hash router initializes.
const prefix = '#transfer='
const arrived = () => location.hash.startsWith(prefix)
let incoming = arrived() ? location.hash.slice(prefix.length) : undefined
if (incoming !== undefined) history.replaceState(null, '', location.pathname + '#/backup')
// Somebody can also paste the link into a tab where the app is open. Then only the fragment changes.
window.addEventListener('popstate', () => arrived() && location.reload())

// Going back to the Backup tab after cancelling must not reopen an old preview.
export function takeIncoming() {
  const data = incoming
  incoming = undefined
  return data
}
