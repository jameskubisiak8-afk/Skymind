const board=$('board')
const ctx=board.getContext('2d')
let image=null, source='', marks=[], drawing=null, mode='point', steps=[], stepIndex=0
function clearPhoto(){
  if(source)URL.revokeObjectURL(source)
  image=null
  source=''
  marks=[]
  drawing=null
  board.width=board.height=1
  $('photo').value=''
  $('drawing').hidden=$('canvasArea').hidden=true
  $('choose').textContent='Choose screenshot'
}
function closeStudio(){
  clearPhoto()
  steps=[]
  $('studio').hidden=true
  document.querySelector('main').hidden=dock.hidden=false
  $('screen').focus()
}
function openStudio(guide=[]){
  clearTimeout(timer)
  $('status').hidden=true
  endTour()
  stopReading()
  clearPhoto()
  steps=guide
  stepIndex=0
  document.querySelector('main').hidden=dock.hidden=true
  $('studio').hidden=false
  $('studio').scrollTop=0
  setMode('point')
  updateGuide()
  $('exitStudio').focus()
}
function updateGuide(){
  const step=steps[stepIndex]
  $('stepCard').hidden=!step
  $('explain').hidden=!!step
  $('stepCount').textContent=step?'Step '+(stepIndex+1)+' of '+steps.length:''
  $('instruction').textContent=step?.instruction||''
  $('prevStep').disabled=stepIndex===0
  $('nextStep').textContent=stepIndex===steps.length-1?'Finish':'Next'
  draw()
}
function setMode(next){
  mode=next
  for(const key of ['point','pen','note'])$(key).setAttribute('aria-pressed',String(mode===key))
}
function draw(){
  if(!image)return
  const w=board.width,h=board.height
  ctx.drawImage(image,0,0,w,h)
  const scale=w/Math.max(140,board.getBoundingClientRect().width)
  const step=steps[stepIndex]
  const points=step?.x!==undefined?[{type:'point',x:w*step.x/100,y:h*step.y/100}]:[]
  ctx.save()
  ctx.lineWidth=3*scale
  ctx.lineJoin=ctx.lineCap='round'
  ctx.strokeStyle='#ff487a'
  ctx.shadowColor='#101226'
  ctx.shadowBlur=3*scale
  for(const mark of points.concat(marks)){
    ctx.beginPath()
    if(mark.type==='pen'){
      ctx.moveTo(mark.x,mark.y)
      for(const p of mark.path)ctx.lineTo(p.x,p.y)
    }else if(mark.type==='note'){
      ctx.font='bold '+(14*scale)+'px system-ui'
      const width=Math.min(w,ctx.measureText(mark.text).width+16*scale)
      const x=Math.min(mark.x,w-width),y=Math.min(Math.max(0,mark.y-14*scale),h-28*scale)
      ctx.fillStyle='#fff19b'
      ctx.fillRect(x,y,width,28*scale)
      ctx.fillStyle='#1b173b'
      ctx.fillText(mark.text,x+8*scale,y+19*scale,width-16*scale)
    }else{
      ctx.arc(mark.x,mark.y,14*scale,0,2*Math.PI)
      ctx.fillStyle='#ff487a40'
      ctx.fill()
    }
    ctx.stroke()
  }
  ctx.restore()
  $('erase').disabled=$('wipe').disabled=!marks.length
}
function coordinates(e){
  const rect=board.getBoundingClientRect()
  return {x:(e.clientX-rect.left)*board.width/rect.width,y:(e.clientY-rect.top)*board.height/rect.height}
}
board.onpointerdown=e=>{
  if(!e.isPrimary||!image)return
  if(marks.length>=60){notify('Clear some marks before drawing more.');return}
  const mark={type:mode,...coordinates(e)}
  if(mode==='note'){
    show('Add a note','Place note',()=>{
      if(!node.value.trim())throw Error('Enter a short note.')
      marks.push({...mark,text:node.value.trim()})
      draw()
    })
    const node=input('Note','text')
    node.maxLength=40
    node.focus()
    return
  }
  if(mode==='pen'){
    board.setPointerCapture(e.pointerId)
    mark.path=[]
    drawing=mark
  }
  marks.push(mark)
  draw()
}
let redraw=false
board.onpointermove=e=>{
  if(!drawing||!e.isPrimary||drawing.path.length>=1500)return
  drawing.path.push(coordinates(e))
  if(!redraw)requestAnimationFrame(()=>{draw();redraw=false})
  redraw=true
}
board.onlostpointercapture=()=>{drawing=null}
$('photo').onchange=()=>{
  const file=$('photo').files[0]
  if(!file)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16000000){notify('Choose a PNG, JPG or WebP under 16 MB.');return}
  clearPhoto()
  const next=new Image()
  const url=source=URL.createObjectURL(file)
  next.onerror=()=>{if(source===url){clearPhoto();notify('Cannot open this image.')}}
  next.onload=()=>{
    if(source!==url)return
    const factor=Math.min(1,1800/Math.max(next.naturalWidth,next.naturalHeight))
    board.width=Math.max(1,Math.round(next.naturalWidth*factor))
    board.height=Math.max(1,Math.round(next.naturalHeight*factor))
    image=next
    $('drawing').hidden=$('canvasArea').hidden=false
    $('choose').textContent='Replace screenshot'
    draw()
  }
  next.src=url
}
for(const key of ['point','pen','note'])$(key).onclick=()=>setMode(key)
$('erase').onclick=()=>{marks.pop();draw()}
$('wipe').onclick=()=>{marks=[];draw()}
$('prevStep').onclick=()=>{if(stepIndex>0)stepIndex--;updateGuide()}
$('nextStep').onclick=()=>{if(stepIndex===steps.length-1)closeStudio();else{stepIndex++;updateGuide()}}
$('stopSteps').onclick=()=>{steps=[];updateGuide()}
$('choose').onclick=()=>$('photo').click()
$('chatGuide').onclick=async()=>{
  try{await toChat('Use the SkyMind guide_phone_screen tool to show me where to tap in this screenshot. My goal is ')}
  catch{notify('Copy the example request manually.')}
}
$('screen').onclick=()=>openStudio()
$('exitStudio').onclick=closeStudio
window.addEventListener('resize',draw)
