// Remove the private fragment before the hash router initializes.
const prefix = '#transfer='
let incoming = location.hash.startsWith(prefix) ? location.hash.slice(prefix.length) : undefined
if (incoming !== undefined) history.replaceState(null, '', location.pathname + '#/backup')

// Going back to the Backup tab after cancelling must not reopen an old preview.
export function takeIncoming() {
  const data = incoming
  incoming = undefined
  return data
}
