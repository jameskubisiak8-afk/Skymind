// Speech produces editable text only. A session ID prevents a late result
// from inserting words into the next dialog after cancellation.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
let listening = null
let reading = null
let voiceSequence = 0
function idleVoice() {
  const session = listening
  if (!session) return
  listening = null
  clearTimeout(session.timeout)
  session.button.textContent = 'Dictate'
  session.button.setAttribute('aria-pressed','false')
  session.field.readOnly = false
  $('save').disabled = false
  session.field.oninput?.()
  return session
}
function cancelVoice() {
  const session = idleVoice()
  if (!session) return
  if (native) send({type:'cancelVoice',id:session.id})
  else session.recognition?.abort()
}
window.skyTranscript = (id,text,error,final=true)=>{
  if (listening?.id !== id) return
  const {field,previous} = listening
  if (text?.trim()) field.value = [previous,text.trim()].filter(Boolean).join(' ')
  if (!final) {field.oninput?.();return}
  idleVoice()
  $('error').textContent = error || ''
}
function dictate(button,field) {
  if (listening) {
    if (listening.field!==field) return
    if(native)send({type:'stopVoice',id:listening.id})
    else listening.recognition.stop()
    return
  }
  stopReading()
  $('error').textContent=''
  const id = ++voiceSequence
  const session = {id,button,field,previous:field.value.trim()}
  listening=session
  button.textContent='Stop listening'
  button.setAttribute('aria-pressed','true')
  field.readOnly=true
  $('save').disabled=true
  field.oninput?.()
  session.timeout=setTimeout(()=>{
    if (listening?.id!==id) return
    cancelVoice()
    $('error').textContent='Listening ended. Review your text or try again.'
  },60000)
  if (native) {send({type:'listen',id});return}
  try {
    const recognizer=session.recognition=new Recognition()
    recognizer.lang=navigator.language || 'en-US'
    recognizer.interimResults=true
    recognizer.onresult=e=>{
      const text=Array.from(e.results,r=>r[0].transcript).join(' ')
      window.skyTranscript(id,text,'',e.results[e.results.length-1].isFinal)
    }
    recognizer.onerror=e=>window.skyTranscript(id,'',e.error==='not-allowed'?
      'Microphone access was denied. Allow it in your browser settings or type instead.':
      'Speech was unavailable. Try again or use keyboard dictation.')
    recognizer.onend=()=>window.skyTranscript(id,'','')
    recognizer.start()
  } catch {window.skyTranscript(id,'','Speech is unavailable. Try keyboard dictation.')}
}
function addVoice(field) {
  if(!native && !Recognition) {
    el($('body'),'p','To dictate, use the microphone on your keyboard.').className='voiceNote'
    return
  }
  const button=el($('body'),'button','Dictate',()=>dictate(button,field))
  button.className='dictate'
  button.setAttribute('aria-pressed','false')
  el($('body'),'p','Speech may be processed by your device’s speech service. Review the text before continuing.').className='voiceNote'
  return button
}
function finishReading(id,error) {
  if (!reading || reading.id!==id) return
  clearTimeout(reading.timeout)
  reading=null
  $('read').textContent='Read aloud'
  $('read').setAttribute('aria-pressed','false')
  if(error)notify('Speech playback unavailable. Check your device’s voice settings.')
}
window.skyReadEnd = finishReading
function stopReading() {
  if (!reading) return
  finishReading(reading.id,false)
  if(native)send({type:'stopReading'})
  else window.speechSynthesis.cancel()
}
$('read').hidden=!native && !window.speechSynthesis
$('read').onclick=()=>{
  if(reading){stopReading();return}
  const id=++voiceSequence
  const text=Array.from(document.querySelectorAll('article'),card=>
    Array.from(card.querySelectorAll('.label,h3,p'),node=>node.textContent).join('. ')
  ).join('. Next. ')
  reading={id,timeout:setTimeout(stopReading,300000)}
  $('read').textContent='Stop reading'
  $('read').setAttribute('aria-pressed','true')
  if(native){send({type:'read',id,message:text,rate:window.skyRate||1});return}
  const utterance=new SpeechSynthesisUtterance(text)
  utterance.rate=window.skyRate||1
  utterance.onend=()=>finishReading(id,false)
  utterance.onerror=()=>finishReading(id,true)
  window.speechSynthesis.speak(utterance)
}
modal.addEventListener('close',()=>{if (!modal.open) cancelVoice()})
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return
  stopReading()
  // Android's external recognizer temporarily backgrounds SkyMind.
  if (!window.SkyMindAndroid) cancelVoice()
})
