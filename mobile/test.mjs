import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
await import("./build.mjs")
const worker = (await import('./out/worker.mjs')).default
async function rpc(method,params){
  const res = await worker.fetch(new Request('https://example.org/mcp',{method:'POST',body:JSON.stringify({method,params,id:1,jsonrpc:'2.0'})}))
  return (await res.json()).result
}
const call=actions=>rpc('tools/call',{name:'prepare_phone_actions',arguments:{actions}})
test('MCP discovery and six phone actions round-trip through the review link',async()=>{
  assert.ok((await rpc('server/discover')).capabilities.tools)
  assert.equal((await rpc('tools/list')).tools[0].name,'prepare_phone_actions')
  const actions=[{type:'sms',message:'Hello 🌟'},{type:'call',phone:'+1 415 555 0100'},{type:'maps',destination:'Zürich'},
    {type:'calendar',title:'Trip',start:'2030-02-01T12:00:00+01:00',end:'2030-02-01T13:00:00+01:00'},
    {type:'email',email:'a@example.org',message:'Hi'},{type:'share',message:'Hello'}]
  const result = await call(actions)
  const code = result.content[0].text.match(/#plan=([\w-]+)/)[1]
  const core=readFileSync(new URL('./ui/plan.js',import.meta.url),'utf8')
  const plan=vm.runInNewContext(core+';JSON.stringify(decodePlan(code))',{code,btoa,atob})
  assert.deepEqual(JSON.parse(plan),actions)
})
test('reject invalid, oversized or unsupported actions',async()=>{
  for(const plan of [[],[{type:'open',url:'file:///etc/passwd'}],[{type:'call',phone:'*123#'}],[{type:'email',email:'a@b.com?bcc=x',message:'hi'}],[{type:'sms',message:'x'.repeat(1600)}],[{type:'calendar',title:'Bad',start:'2027-02-30T10:30Z',end:'2027-03-10T10:30Z'}]]){
    assert.equal((await call(plan)).isError,true)
  }
})

function voiceFixture(native) {
  const calls=[]
  const form={save:{},error:{},read:{setAttribute(){}}}
  const ctx={
    native, window:{}, navigator:{language:'en-US'}, setTimeout:()=>1,clearTimeout,
    modal:{addEventListener(){}}, document:{addEventListener(){},querySelectorAll:()=>[]},
    send:action=>calls.push(action), $:id=>form[id], notify:()=>{}
  }
  ctx.window.SpeechRecognition=class {
    start(){ctx.rec=this}
    abort(){this.onend()}
  }
  const js=readFileSync(new URL('./ui/voice.js',import.meta.url),'utf8')
  vm.runInNewContext(js,ctx)
  return {ctx,calls,form,button:{setAttribute(){}},field:{value:'Draft'}}
}

test('native voice never submits a draft, and stale results cannot edit another field',()=>{
  const {ctx,calls,form,button,field}=voiceFixture(true)
  ctx.dictate(button,field)
  assert.equal(form.save.disabled,true)
  ctx.window.skyTranscript(1,'first','',false)
  assert.equal(field.value,'Draft first')
  ctx.cancelVoice()
  ctx.dictate(button,field)
  ctx.window.skyTranscript(1,'stale','',true)
  assert.equal(field.value,'Draft first')
  ctx.window.skyTranscript(2,'second','',true)
  assert.equal(field.value,'Draft first second')
  assert.equal(form.save.disabled,false)
  assert.deepEqual(calls.map(c=>c.type),['listen','cancelVoice','listen'])
  form.read.onclick()
  form.read.onclick()
  assert.deepEqual(calls.slice(-2).map(c=>c.type),['read','stopReading'])
})

test('denied microphone keeps existing text and manual typing available',()=>{
  const {ctx,form,button,field}=voiceFixture(false)
  ctx.dictate(button,field)
  ctx.rec.onerror({error:'not-allowed'})
  ctx.rec.onend()
  assert.match(form.error.textContent,/denied/)
  assert.equal(form.save.disabled,false)
  assert.equal(field.readOnly,false)
  assert.equal(field.value,'Draft')
})

test('iPhone Home Screen uses an authenticated manifest, a clean start URL and matching PNG icons',async()=>{
  const fetchPage = path=>worker.fetch(new Request('https://example.org'+path))
  const page=await (await fetchPage('/')).text()
  assert.match(page,/apple-mobile-web-app-capable" content="yes"/)
  assert.match(page,/rel="manifest" href="\/manifest.webmanifest" crossorigin="use-credentials"/)
  assert.match(page,/manifest-src 'self'/)
  const response=await fetchPage('/manifest.webmanifest')
  assert.equal(response.headers.get('Content-Type'),'application/manifest+json')
  const manifest=await response.json()
  assert.equal(manifest.name,'SkyMind')
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'/')
  for(const icon of [...manifest.icons,{src:'/apple-touch-icon.png',sizes:'180x180'}]){
    const image=await fetchPage(icon.src)
    assert.equal(image.headers.get('Content-Type'),'image/png')
    const data=Buffer.from(await image.arrayBuffer())
    assert.equal(data.subarray(1,4).toString(),'PNG')
    assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),icon.sizes)
  }
  assert.doesNotMatch(readFileSync(new URL('./out/index.html',import.meta.url),'utf8'),/rel="manifest"/)
})

const planner = vm.runInNewContext(['plan','commands'].map(name=>readFileSync(new URL('./ui/'+name+'.js',import.meta.url),'utf8')).join('\n')+'\nsuggestPlan',{btoa,atob})
test('instant planning handles multiple commands, edits, reordering and ambiguity',()=>{
  const now=new Date(2030,2,20,8,0)
  const {actions}=planner('Directions to the station then text I am on my way',[],now)
  assert.equal(actions[0].destination,'the station')
  assert.equal(actions[1].message,'I am on my way')
  const edited=planner('Change the message to See you soon',actions,now)
  assert.equal(edited.actions[1].message,'See you soon')
  assert.equal(planner('Move step 2 to 1',actions,now).actions[0].type,'sms')
  assert.equal(actions[1].message,'I am on my way')
  assert.equal(planner('Call Mum',[],now),null)
  assert.equal(planner('Call 5551234 then email someone',[],now),null)
  assert.equal(planner('Lunch tomorrow at 1',[],now),null)
  assert.equal(planner('Call *123#',[],now),null)
  assert.equal(planner('Text +1 415 555 0100 saying See you',[],now).actions[0].message,'See you')
  assert.equal(planner('Email a@example.com saying Thanks',[],now).actions[0].email,'a@example.com')
})
test('calendar commands use local time and preserve duration when moved',()=>{
  const now=new Date(2030,2,20,8,0)
  const {actions}=planner('Schedule lunch tomorrow at 1 pm for 30 minutes',[],now)
  assert.equal(actions[0].title,'lunch')
  assert.equal(actions[0].start,new Date(2030,2,21,13,0).toISOString())
  const moved=planner('Move it 30 minutes later',actions,now)
  assert.equal(moved.actions[0].end,new Date(2030,2,21,14,0).toISOString())
  assert.equal(planner('Lunch today at 7 am',[],now),null)
  assert.equal(planner('Meet today at 14:95',[],now),null)
})
test('guide links carry validated coordinates and text only',async()=>{
  const name='guide_phone_screen'
  assert.ok((await rpc('tools/list')).tools.some(t=>t.name===name))
  const guide=steps=>rpc('tools/call',{name,arguments:{steps}})
  const ok=await guide([{instruction:'Choose Settings',x:0,y:100,image:'ignored'},{instruction:'Next screen'}])
  const encoded=ok.content[0].text.match(/#guide=([\w-]+)/)[1]
  assert.deepEqual(JSON.parse(Buffer.from(encoded,'base64url').toString()),[{instruction:'Choose Settings',x:0,y:100},{instruction:'Next screen'}])
  for(const bad of [[],[{instruction:'Hi',x:1}],[{instruction:'Hi',x:101,y:50}],[{instruction:' '}]]){
    assert.equal((await guide(bad)).isError,true)
  }
})
test('show me requests identify only existing controls',()=>{
  const locate=vm.runInNewContext(readFileSync(new URL('./ui/commands.js',import.meta.url),'utf8')+'\nlocateControl')
  assert.equal(locate('Where do I add an event?')[0],'calendar')
  assert.equal(locate('Show me how to change the reading speed')[0],'settings')
  assert.equal(locate('Where do I change the settings in another app?'),undefined)
})
