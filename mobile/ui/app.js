const $ = id=>document.getElementById(id)
const modal = document.querySelector('dialog')
const native = !!(window.SkyMindAndroid || window.webkit?.messageHandlers?.sky)
const standalone = navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
const iPhone = /iPhone|iPod|iPad/.test(navigator.userAgent)
const names = {
  sms:['Text','Open messages','#a1dfcf','M21 11a9 9 0 0 1-9 9H3l1.8-4A9 9 0 1 1 21 11ZM8 10h8M8 14h5'],
  maps:['Directions','Open maps','#9ccaff','M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  calendar:['Event','Open calendar','#c7abff','M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4M16 3v4M8 15h3'],
  call:['Call','Open dialer','#ffaabc','M6 3h2l3 5-3 3q1 3 5 5l3-3 5 3v3q0 3-4 2Q5 18 3 7q-1-4 3-4Z'],
  email:['Email','Open email','#f4c289','M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 7l9 6 9-6'],
  share:['Share','Share text','#91deee','M12 15V2M7 7l5-5 5 5M6 11H4v10h16V11h-2']
}
const labels = {title:'Event name',start:'Starts · local time',end:'Ends · local time',message:'Message',destination:'Destination',phone:'Phone number',email:'To',subject:'Subject'}
let actions = [], timer
const historyStack=[]
function revise(next) {
  const checked=next.length?validate(next):[]
  historyStack.push(actions)
  if(historyStack.length>15)historyStack.shift()
  actions=checked
  render()
}
$('undo').onclick=()=>{
  if(!historyStack.length)return
  actions=historyStack.pop()
  render()
  notify('Last change undone')
}
function notify(text) {
  $('status').textContent=text
  $('status').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('status').hidden=true,4000)
}
function send(action) {
  if(window.SkyMindAndroid) window.SkyMindAndroid.perform(JSON.stringify(action))
  else window.webkit.messageHandlers.sky.postMessage(action)
}
function el(parent,tag,text,click) {
  const node = document.createElement(tag)
  node.textContent=text
  if(click){node.type='button';node.onclick=click}
  parent.append(node)
  return node
}
function icon(node,type) {
  const [, ,color,path]=names[type]
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:color,width:19,height:19,'stroke-linecap':'round','stroke-linejoin':'round','stroke-width':1.8,'aria-hidden':true})) svg.setAttribute(key,value)
  const shape=document.createElementNS(svg.namespaceURI,'path')
  shape.setAttribute('d',path)
  svg.append(shape)
  node.prepend(svg)
}
function localTime(s){
  const d=new Date(s)
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function show(title,button,save) {
  stopReading()
  cancelVoice()
  $('heading').textContent=title
  $('body').replaceChildren()
  $('error').textContent=''
  $('save').textContent=button
  $('save').hidden=!button
  $('editor').onsubmit=async e=>{
    e.preventDefault()
    try {await save();modal.close()} catch(err){$('error').textContent=err.message}
  }
  if(!modal.open)modal.showModal()
}
function input(label,type,value='',required=true) {
  const element=el(el($('body'),'label',label),type==='textarea'?'textarea':'input','')
  if(type!=='textarea')element.type=type
  element.required=required
  element.value=value
  return element
}
function edit(type,index=-1) {
  const previous=actions[index]||{}
  const controls={}
  show(names[type][0],index<0?'Add to plan':'Save changes',()=>{
    const next={type}
    for(const [key,node] of Object.entries(controls)) {
      if(node.type==='datetime-local'){
        const date=new Date(node.value)
        if(localTime(date)!==node.value) throw Error('Choose an existing local time.')
        next[key]=date.toISOString()
      } else next[key]=node.value
    }
    const list=actions.slice()
    list[index<0?list.length:index]=next
    revise(list)
  })
  for(const key of fields[type]){
    const kind=({phone:'tel',email:'email',message:'textarea',start:'datetime-local',end:'datetime-local'})[key]||'text'
    const opt=optional[type]?.includes(key)
    controls[key]=input(labels[key]+(opt?' (optional)':''),kind,previous[key]&&kind==='datetime-local'?localTime(previous[key]):previous[key],!opt)
  }
  const field=controls.message || controls.title || controls.destination
  if(field)addVoice(field)
}
async function copy(text){
  if(native)send({type:'copy',message:text})
  else await navigator.clipboard.writeText(text)
  notify('Copied to clipboard')
}
function run(item) {
  stopReading()
  const a=checkAction(item)
  if(native) {
    send(a.start?{...a,from:Date.parse(a.start),to:Date.parse(a.end)}:a)
    return
  }
  const enc=encodeURIComponent
  const phone=(a.phone||'').replace(/[ ()-]/g,'')
  const stamp=s=>new Date(s).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'
  const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)
  switch(a.type) {
    case 'maps': location.href=(apple?'https://maps.apple.com/?daddr=':'https://www.google.com/maps/dir/?api=1&destination=')+enc(a.destination);break
    case 'calendar':location.href='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:a.title,dates:stamp(a.start)+'/'+stamp(a.end),location:a.destination||''});break
    case 'sms':location.href='sms:'+phone+(apple?'&':'?')+'body='+enc(a.message);break
    case 'call':location.href='tel:'+phone;break
    case 'email':location.href='mailto:'+a.email+'?subject='+enc(a.subject||'')+'&body='+enc(a.message);break
    case 'share':
      if(navigator.share)navigator.share({text:a.message}).catch(e=>{if(e.name!=='AbortError')notify('Try copying the message instead.')})
      else copy(a.message).catch(()=>notify('Select and copy the text manually.'))
  }
}
function render(){
  endTour()
  stopReading()
  $('undo').disabled=!historyStack.length
  $('intro').hidden=actions.length>0
  $('review').hidden=!actions.length
  $('openApp').hidden=native || standalone || iPhone
  $('notice').hidden=native
  if (standalone || iPhone) $('notice').textContent='Keep your link private. It contains your task details.'
  $('summary').textContent='Review each step. You decide what to send or save.'
  $('cards').replaceChildren()
  for (const [index,a] of actions.entries()){
    const card=el($('cards'),'article','')
    const [name,button,color]=names[a.type]
    const top=el(card,'div','')
    top.className='row'
    const label=el(top,'div',name)
    if(actions.length>1){
      const moves=el(top,'div','')
      moves.className='moves'
      for(const [offset,caption] of [[-1,'Up'],[1,'Down']]){
        const btn=el(moves,'button',caption,()=>{
          const list=actions.slice()
          list.splice(index+offset,0,list.splice(index,1)[0])
          revise(list)
          $('cards').children[index+offset].scrollIntoView({block:'nearest'})
        })
        btn.setAttribute('aria-label','Move step '+(index+1)+' '+caption.toLowerCase())
        btn.disabled=!actions[index+offset]
      }
    }
    label.className='label'
    label.style.color=color
    icon(label,a.type)
    el(card,'h3',a.title||a.email||a.phone||a.destination||a.message)
    if(a.start)el(card,'p',new Date(a.start).toLocaleString()+' – '+new Date(a.end).toLocaleString()+(a.destination?'\n'+a.destination:''))
    if(a.subject)el(card,'p',a.subject)
    if(a.message&&(a.email||a.phone))el(card,'p',a.message)
    const buttons=el(card,'div','')
    buttons.className='buttons'
    el(buttons,'button',button,()=>run(a))
    el(buttons,'button','Edit',()=>edit(a.type,index))
    if(a.message)el(buttons,'button','Copy',()=>copy(a.message).catch(()=>notify('Select and copy the text manually.')))
    el(buttons,'button','Remove',()=>{revise(actions.filter((_,i)=>i!==index))})
  }
}
function receive(code) {
  const incoming=decodePlan(code)
  if (modal.open){cancelVoice();modal.close()}
  const apply=()=>{revise(incoming);window.scrollTo(0,0)}
  if(actions.length)show('Replace your plan?','Replace',apply)
  else apply()
}
window.skyReceive=code=>{try{receive(code)}catch{notify('Invalid SkyMind plan. Check the link and try again.')}}
for(const type of Object.keys(names)){
  const tile=el($('grid'),'button',names[type][0],()=>{endTour();edit(type)})
  tile.id='tile-'+type
  icon(tile,type)
}
$('close').onclick=()=>modal.close()
$('clear').onclick=()=>show('Clear all actions?','Clear plan',()=>{revise([])})
$('openApp').onclick=()=>{location.href='skymind://plan/'+encodePlan(actions)}
$('install').hidden = native || !iPhone || standalone
$('install').onclick=()=>{
  show('Add to Home Screen','',null)
  const steps=el($('body'),'ol','')
  el(steps,'li','Open this page in Safari and sign in if prompted.')
  el(steps,'li','Tap Share. If you see a menu button first, tap it and choose Share.')
  el(steps,'li','Choose Add to Home Screen. If it’s missing, check Edit Actions.')
  el(steps,'li','Keep Open as Web App on if shown, then tap Add.')
  el($('body'),'p','Open the SkyMind icon to start a new plan. To bring in a plan from ChatGPT, copy its review link and choose Paste a SkyMind plan.')
}
$('help').onclick=()=>{
  show('Using SkyMind','',null)
  el($('body'),'p','Drag the six dots to move the assistant. Tap them to minimize or reopen. Use Alt + Space to type, Alt + D to speak and Escape to stop.')
  el($('body'),'p','Try “Directions to downtown then text I am nearby”, “Lunch tomorrow at 1 pm for 30 minutes” or “Move step 2 to 1”.')
  el($('body'),'p','Ask ChatGPT to use SkyMind to prepare a plan. Open the review link on your phone. You can also paste the link here or create your own actions.')
  el($('body'),'p','Review each step before opening the corresponding app. Sending and saving happen there. Opening maps or a calendar shares those details with the selected service.')
  el($('body'),'p','Plans stay in memory until you close the app. Links contain task details. Keep them private.')
}
$('import').onclick=()=>{
  show('Paste a plan or guide','Review',()=>{
    const value=node.value.trim()
    if(value.includes('#guide=')){openStudio(decodePlan(value.split('#guide=').pop(),checkGuide));return}
    const plan=value.startsWith('[')?validate(JSON.parse(value)):decodePlan(value.split('#plan=').pop())
    revise(plan)
  })
  const node=input('SkyMind link or JSON list','textarea')
}
/*VOICE*/
render()
if(location.hash.startsWith('#guide=')){
  const code=location.hash.slice(7)
  history.replaceState(null,'',location.pathname)
  try{openStudio(decodePlan(code,checkGuide))}catch{notify('Invalid guide. Ask ChatGPT for a new link.')}
}else if(location.hash.startsWith('#plan=')){
  const code=location.hash.slice(6)
  history.replaceState(null,'',location.pathname)
  window.skyReceive(code)
}
