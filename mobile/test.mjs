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
