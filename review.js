for (const time of document.querySelectorAll('time')) {
  time.textContent = new Date(time.textContent).toLocaleString(undefined,{
    month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
  })
}
const draft = document.querySelector('#message')
if (draft) {
  const share = document.querySelector('#share')
  const copy = document.querySelector('#copy')
  share.hidden = !navigator.share
  copy.hidden = !navigator.clipboard
  share.onclick = async () => {
    try { await navigator.share({text:draft.textContent}) }
    catch (err) { if (err.name !== 'AbortError') share.textContent = 'Select text to share manually' }
  }
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(draft.textContent); copy.textContent = 'Copied' }
    catch { copy.textContent = 'Select text to copy manually' }
  }
}
