import express from 'express'
import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'

const port = Number(process.env.PORT || 3000)
const base = new URL(process.env.PUBLIC_URL || 'http://127.0.0.1:' + port)
if (base.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(base.hostname)) {
  throw new Error('Use HTTPS for external links')
}
const app = express()
const plans = new Map()
app.use((req, res, next) => {
  if (![base.host,'127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return res.sendStatus(403)
  if (req.headers.origin && req.headers.origin !== base.origin) return res.sendStatus(403)
  res.set({
    'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options':'nosniff'
  })
  next()
})
app.use(express.json({limit:'32kb'}))

const example = {
  destination:'Ferry Building, San Francisco, CA',
  event:{title:'Lunch with Maya', start:'2030-05-04T12:00:00-07:00',end:'2030-05-04T13:00:00-07:00'},
  message:'See you at the Ferry Building at noon. I’ll meet you by the clock tower.'
}
const short = z.string().trim().min(1).max(240)
const inputSchema = {
  destination:short.optional().describe('Explicit destination for directions. Also used for event location if present.'),
  event:z.object({title:short,start:z.iso.datetime({offset:true}),end:z.iso.datetime({offset:true})}).optional()
    .describe('Only if requested. Include an explicit UTC offset or Z. Ask for missing date, time or duration.'),
  message:z.string().trim().min(1).max(1500).optional().describe('Draft text for the user to share manually.')
}

app.post('/mcp', async (req,res) => {
  const server = new McpServer({name:'skymind',version:'0.1.0'})
  server.registerTool('prepare_phone_actions',{
    title:'Prepare phone actions',
    description:'Prepare a private 10-minute review link for requested directions, a calendar draft or a message. Return the link to the user. Nothing is sent, booked or saved to the phone.',
    inputSchema
  }, async ({destination,event,message}) => {
    const error = text => ({isError:true,content:[{type:'text',text}]})
    if (!destination && !event && !message) return error('Specify at least one action.')
    if (event && !(Date.parse(event.start)<Date.parse(event.end))) return error('Check the event times.')
    if (plans.size >= 500) return error('Too many active plans. Retry later.')
    const id = randomUUID()
    plans.set(id,{destination,event,message})
    setTimeout(()=>plans.delete(id),600000).unref()
    return {content:[{type:'text',text:'Review on your phone within 10 minutes: '+base.origin+'/plan/'+id+
      ' — Anyone with the link can view the draft. No action has been performed.'}]}
  })
  const transport = new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
  res.on('close',()=>{void server.close()})
  await server.connect(transport)
  await transport.handleRequest(req,res,req.body)
})
app.all('/mcp',(_,res)=>res.sendStatus(405))

const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const stamp = s => new Date(s).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
function review({destination,event,message}, demo=false) {
  const cards = []
  if(event){
    const params = new URLSearchParams({action:'TEMPLATE',text:event.title,
      dates:stamp(event.start)+'/'+stamp(event.end),location:destination||''})
    cards.push(`<section><small>CALENDAR</small><h2>${escape(event.title)}</h2>
      <p><time>${event.start}</time> – <time>${event.end}</time></p>
      ${destination?'<p>'+escape(destination)+'</p>':''}
      <a href="https://calendar.google.com/calendar/render?${escape(params.toString())}">Review in Google Calendar ↗</a></section>`)
  }
  if(destination){
    const addr = encodeURIComponent(destination)
    cards.push(`<section><small>DIRECTIONS</small><h2>${escape(destination)}</h2>
      <a href="https://maps.apple.com/?daddr=${addr}">Apple Maps ↗</a>
      <a href="https://www.google.com/maps/dir/?api=1&amp;destination=${addr}">Google Maps ↗</a></section>`)
  }
  if(message) cards.push(`<section><small>MESSAGE DRAFT</small><p id="message">${escape(message)}</p>
    <button id="share" hidden>Share…</button> <button id="copy" hidden>Copy text</button></section>`)
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>SkyMind · Review</title><style>
  *{box-sizing:border-box}body{margin:0;background:#10162a;color:#f5f7ff;font:17px/1.45 system-ui}
  main{max-width:540px;margin:auto;padding:32px 18px}header{font-weight:700;color:#94e5df}
  h1{letter-spacing:-1.4px;margin:24px 0 0}h2{font-size:20px;margin:8px 0}p{margin:6px 0 16px;color:#c6cee6;white-space:pre-wrap}
  section{overflow-wrap:anywhere;padding:20px;background:#1b2541;border-radius:20px;margin:14px 0}
  small{color:#94e5df;font-size:12px;font-weight:700;letter-spacing:1.4px}
  a,button{display:inline-block;border:none;text-decoration:none;border-radius:12px;font:600 15px system-ui;
  color:#10162a;background:#a7f3ea;padding:13px;margin:6px 3px 0 0;cursor:pointer}[hidden]{display:none}
  </style><main><header>✦ SkyMind ${demo?'· Example':''}</header><h1>Review your plan</h1>
  <p>You choose what to open, save or send.</p>${cards.join('')}
  <p>Opening a link shares those details with the selected service.</p></main><script src="/review.js"></script></html>`
}
app.get('/',(_,res)=>res.send(review(example,true)))
app.get('/review.js',(_,res)=>res.sendFile('review.js',{root:import.meta.dirname}))
app.get('/plan/:id',(req,res)=>{
  const plan = plans.get(req.params.id)
  if (!plan) return res.status(410).send('Plan unavailable. Ask SkyMind for a new link.')
  res.send(review(plan))
})
app.listen(port,'127.0.0.1',err=>{if (err) throw err; console.log('SkyMind ready on '+port)})
