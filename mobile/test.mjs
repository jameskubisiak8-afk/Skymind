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
