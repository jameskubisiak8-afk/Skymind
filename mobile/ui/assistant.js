const dock=$('dock')
const grip=$('grip')
let prefs={}
try{prefs=JSON.parse(localStorage.getItem('skymind.preferences')||'{}')||{}}catch{}
let drag=null, tour=[], page=0, position=null
function place(x,y){
  const margin=10
  const top=Math.max(margin,parseFloat(getComputedStyle(document.querySelector('main')).paddingTop)||0)
  const left=Math.min(innerWidth-dock.offsetWidth-margin,Math.max(margin,x))
  const upper=Math.max(top,Math.min(innerHeight-dock.offsetHeight-32,Math.max(top,y)))
  Object.assign(dock.style,{left:left+'px',top:upper+'px',bottom:'auto',transform:'none'})
  position=[left,upper]
}
function resetPosition(){
  dock.removeAttribute('style')
  position=null
}
function minimize(){
  const rect=dock.getBoundingClientRect()
  const mini=dock.classList.toggle('mini')
  grip.setAttribute('aria-expanded',String(!mini))
  grip.querySelector('span').textContent=mini?'✦':'⠿'
  if(position)place(rect.left,rect.bottom-dock.offsetHeight)
}
grip.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  const r=dock.getBoundingClientRect()
  drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false}
  grip.setPointerCapture(e.pointerId)
}
grip.onpointermove=e=>{
  if(!drag||!e.isPrimary)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved && Math.hypot(dx,dy)<5)return
  drag.moved=true
  place(drag.left+dx,drag.top+dy)
}
grip.onpointerup=e=>{
  if(!drag||!e.isPrimary)return
  if(!drag.moved)minimize()
  drag=null
}
grip.onlostpointercapture=()=>{drag=null}
grip.onclick=e=>{if(e.detail===0)minimize()}
grip.onkeydown=e=>{
  const moves={ArrowLeft:[-25,0],ArrowRight:[25,0],ArrowUp:[0,-25],ArrowDown:[0,25]}
  if(!moves[e.key])return
  e.preventDefault()
  const r=dock.getBoundingClientRect()
  const [x,y]=moves[e.key]
  place(r.left+x,r.top+y)
}
window.addEventListener('resize',()=>{if(position)place(...position)})
function endTour(){
  document.querySelector('.focusStep')?.classList.remove('focusStep')
  $('hint').hidden=true
  tour=[]
  if(position)place(...position)
}
function highlight(){
  document.querySelector('.focusStep')?.classList.remove('focusStep')
  const [node,label]=tour[page]
  $('coach').textContent=(page+1)+' / '+tour.length+' · '+label
  $('next').textContent=page===tour.length-1?'Finish':'Next'
  node.classList.add('focusStep')
  node.scrollIntoView({block:'center',behavior:prefs.pace==='fast'||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
function startTour(steps){
  if(!steps.length)return
  endTour()
  if(dock.classList.contains('mini'))minimize()
  resetPosition()
  tour=steps
  page=0
  $('hint').hidden=false
  highlight()
}
$('stop').onclick=endTour
$('next').onclick=()=>{if(++page>=tour.length)endTour();else highlight()}
$('tour').onclick=()=>startTour([
  [$('grid'),'Tap a tile to create a step.'],
  [$('screen'),'Mark up a screenshot or follow a ChatGPT guide.'],
  [$('import'),'Paste a link from ChatGPT here.'],
  [$('ask'),'Type here or tap the microphone. Drag the dots to move me.']
])
$('guidePlan').onclick=()=>startTour(actions.map((a,i)=>[$('cards').children[i].querySelector('.buttons button'),names[a.type][1]+' when ready. Return here for the next step.']))
$('settings').onclick=()=>{
  show('Settings','Apply settings',()=>{
    const next={pace:pace.value,instructions:instructions.value.trim(),remember:remember.checked}
    try{
      if(next.remember)localStorage.setItem('skymind.preferences',JSON.stringify(next))
      else localStorage.removeItem('skymind.preferences')
    }catch{if(next.remember)throw Error('Storage unavailable. Uncheck Remember to use session settings.')}
    prefs=next
    applyPace()
    notify('Settings applied')
  })
  const pace=el(el($('body'),'label','Guidance and reading speed'),'select','')
  for(const option of ['Deliberate','Balanced','Fast'])el(pace,'option',option).value=option.toLowerCase()
  pace.value=prefs.pace||'balanced'
  const instructions=input('Custom instructions for ChatGPT','textarea',prefs.instructions||'',false)
  instructions.placeholder='Keep my texts short. Use 24-hour time.'
  instructions.maxLength=500
  const remember=input('Remember settings on this device','checkbox','',false)
  remember.checked=!!prefs.remember
  el($('body'),'p','Instructions are included in copied ChatGPT prompts. Leave sensitive details out.').className='voiceNote'
  el($('body'),'button','Reset assistant position',()=>{resetPosition();if(dock.classList.contains('mini'))minimize();modal.close()}).className='small'
}
function applyPace(){
  window.skyRate=({fast:1.25,deliberate:0.82})[prefs.pace]||1
  document.documentElement.dataset.pace=prefs.pace||'balanced'
}
applyPace()
async function toChat(text){
  const message=text+(prefs.instructions?'\nPreferences: '+prefs.instructions:'')
  if(native)send({type:'chat',message})
  else {await copy(message);location.href='https://chatgpt.com/'}
}
function ask(byVoice){
  endTour()
  let suggestion,guide
  show(actions.length?'Adjust your plan':'Ask SkyMind','Copy prompt and open ChatGPT',async()=>{
    const query=node.value.trim()
    if(!query)throw Error('Enter a request first.')
    if(guide){
      startTour([guide])
    }else if(suggestion){
      revise(suggestion.actions)
      window.scrollTo(0,0)
    }else await chat()
  })
  const node=input('Type or dictate a request','textarea')
  node.placeholder=actions.length?'Move step 2 to 1':'Directions to the station then text I’m on my way'
  const mic=addVoice(node)
  const preview=el($('body'),'div','')
  preview.id='preview'
  const details=el($('body'),'p','')
  details.className='voiceNote'
  const chat=()=>toChat('Use SkyMind to prepare a review link. My local time is '+new Date().toString()+'. '+node.value.trim()+(actions.length?'\nUpdate this plan: '+JSON.stringify(actions):''))
  const instead=el($('body'),'button','Use ChatGPT instead',async()=>{
    try{await chat();modal.close()}catch{$('error').textContent='Allow clipboard access to copy the prompt.'}
  })
  instead.className='small'
  const refresh=()=>{
    suggestion=suggestPlan(node.value,actions)
    const match=locateControl(node.value)
    const target=match&&($('tile-'+match[0])||$(match[0]))
    guide=target && !target.closest('[hidden]') ? [target,match[2]] : null
    preview.replaceChildren()
    if(suggestion){
      el(preview,'strong','On-device preview')
      const ol=el(preview,'ol','')
      for(const a of suggestion.actions){
        const title=a.title||a.destination||a.message||a.phone
        const info=a.start?' · '+new Date(a.start).toLocaleString()+' – '+new Date(a.end).toLocaleTimeString():a.email?' · '+a.email:a.phone&&a.message?' · '+a.phone:''
        el(ol,'li',names[a.type][0]+' · '+title+info)
      }
    }
    if(guide)el(preview,'strong',guide[1])
    $('save').textContent=guide?'Show me where':suggestion?(suggestion.edit?'Update plan':'Review plan'):'Copy prompt and open ChatGPT'
    instead.hidden=!suggestion&&!guide
    instead.disabled=!!listening
    details.textContent=(guide?'SkyMind will point to this control. ':suggestion?'Review here without opening another app. ':'Paste the copied prompt in ChatGPT with SkyMind enabled. ')+(actions.length?'The ChatGPT option copies your current plan too.':'')
  }
  node.oninput=refresh
  refresh()
  if(byVoice&&mic)mic.click()
  else node.focus()
}
$('ask').onclick=()=>ask(false)
$('voice').onclick=()=>ask(true)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    stopReading()
    cancelVoice()
    endTour()
    if(!modal.open&&!$('studio').hidden)closeStudio()
  }else if(e.altKey && (e.code==='Space'||e.code==='KeyD') && !modal.open && $('studio').hidden){
    e.preventDefault()
    ask(e.code==='KeyD')
  }
})
