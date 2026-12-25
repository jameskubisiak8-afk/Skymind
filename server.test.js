import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

test('SkyMind over HTTP',async t=>{
  const base = 'http://127.0.0.1:37621'
  const {NODE_TEST_CONTEXT, ...env} = process.env
  const child = spawn(process.execPath,['server.js'],{env:{...env,PORT:'37621',PUBLIC_URL:base},stdio:['ignore','pipe','inherit']})
  t.after(()=>child.kill())
  const ready = await Promise.race([once(child.stdout,'data'),once(child,'exit')])
  assert.match(String(ready[0]),/ready/)
  const client = new Client({name:'test',version:'1'})
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp',base)))
  t.after(()=>client.close())
  const name='prepare_phone_actions'
  assert.equal((await client.listTools()).tools[0].name,name)
  const call = args=>client.callTool({name,arguments:args})
  const event = {title:'Lunch',start:'2030-05-04T12:00:00-07:00',end:'2030-05-04T13:00:00-07:00'}
  const result = await call({destination:'A & B',message:'<script>bad()</script>',event})
  const url = result.content[0].text.match(/http:\/\/\S+/)[0]
  const response = await fetch(url)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const page = await response.text()
  for(const term of ['A%20%26%20B','20300504T190000Z','&lt;script&gt;','maps.apple.com','www.google.com/maps']) assert.ok(page.includes(term),term)
  assert.ok(!page.includes('<script>bad'))
  assert.equal((await call({})).isError,true)
  assert.equal((await call({event:{...event,end:event.start}})).isError,true)
  assert.equal((await fetch(base+'/plan/unknown')).status,410)
  assert.equal((await fetch(base+'/')).status,200)
})
