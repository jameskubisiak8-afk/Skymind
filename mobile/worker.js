// Bundled together with ui/plan.js and an HTML string by build.mjs.
const tool = {
  name:'prepare_phone_actions',
  description:'Prepare 1–8 SkyMind phone actions. Return the entire resulting HTTPS link as a clickable Markdown link. Nothing executes until the user opens the plan and taps an action. The URL includes the plan, so never include secrets or codes. Ask for missing details. Use only destinations and contacts specified by the user. For a task involving messages, prepare the requested drafts without sending.',
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  inputSchema:{type:'object',required:['actions'],additionalProperties:false,properties:{
    actions:{type:'array',minItems:1,maxItems:8,items:{
      type:'object',additionalProperties:false,required:['type'],properties:{
        type:{type:'string',enum:Object.keys(fields),description:'maps needs destination, sms needs message and optional phone, call needs phone, email needs email and message with optional subject, share needs message, calendar needs title, start and end with optional destination.'},
        ...Object.fromEntries(keys.map(key=>[key,{type:'string',description:['start','end'].includes(key)?'ISO 8601 date and time with explicit UTC offset or Z':key}]))
      }
    }}
  }}
}
function rpc({id,method,params}) {
  const answer = result => Response.json({jsonrpc:'2.0',id,result})
  const capabilities = {tools:{}}
  if (method==='server/discover') return answer({supportedVersions:['2026-07-28'],capabilities,serverInfo:{name:'SkyMind',version:'1.0.0'}})
  if (method==='initialize') return answer({protocolVersion:'2025-06-18',capabilities,serverInfo:{name:'SkyMind',version:'1.0.0'}})
  if (method==='ping') return answer({})
  if (method?.startsWith('notifications/')) return new Response(null,{status:202})
  if (method==='tools/list') return answer({tools:[tool]})
  if (method==='tools/call' && params?.name===tool.name) {
    try {
      const plan = validate(params.arguments?.actions)
      return answer({content:[{type:'text',text:'[Review '+plan.length+' phone action'+(plan.length===1?'':'s')+' in SkyMind]('+SITE_URL+'/#plan='+encodePlan(plan)+')\nThe link contains your task details. Keep it private. No action has run.'}]})
    } catch(e) {return answer({isError:true,content:[{type:'text',text:e.message}]})}
  }
  return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}})
}
export default {async fetch(req) {
  const path = new URL(req.url).pathname
  if(path==='/mcp' && req.method==='POST') {
    try {return rpc(await req.json())}
    catch{return Response.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid request'}})}
  }
  if(path!=='/' || !['GET','HEAD'].includes(req.method)) return new Response('Not found',{status:404})
  return new Response(HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(), microphone=(self), geolocation=()'}})
}}
