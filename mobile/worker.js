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
const guideTool = {
  name:'guide_phone_screen',
  description:'When the user asks where to tap, how to use a phone app, or for guidance on a screenshot, prepare a step-by-step SkyMind guide. Use optional x,y percentages from the top left of the entire user-supplied screenshot only for controls clearly visible in that image. Omit coordinates on later screens or when uncertain. No screenshots, account details, secrets or personal data in instructions. Return the complete clickable link. The user selects the same screenshot locally to show pointers. Never claim to operate another app.',
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  inputSchema:{type:'object',additionalProperties:false,required:['steps'],properties:{
    steps:{type:'array',minItems:1,maxItems:8,items:{type:'object',additionalProperties:false,required:['instruction'],properties:{
      instruction:{type:'string',maxLength:220},
      x:{type:'number',minimum:0,maximum:100},y:{type:'number',minimum:0,maximum:100}
    }}}
  }}
}
function rpc({id,method,params}) {
  const answer = result => Response.json({jsonrpc:'2.0',id,result})
  const capabilities = {tools:{}}
  if (method==='server/discover') return answer({supportedVersions:['2026-07-28'],capabilities,serverInfo:{name:'SkyMind',version:'1.0.0'}})
  if (method==='initialize') return answer({protocolVersion:'2025-06-18',capabilities,serverInfo:{name:'SkyMind',version:'1.0.0'}})
  if (method==='ping') return answer({})
  if (method?.startsWith('notifications/')) return new Response(null,{status:202})
  if (method==='tools/list') return answer({tools:[tool,guideTool]})
  if (method==='tools/call' && params?.name===guideTool.name) {
    try {
      const code=encodePlan(checkGuide(params.arguments?.steps))
      return answer({content:[{type:'text',text:'[Open your SkyMind guide]('+SITE_URL+'/#guide='+code+') — Select the same screenshot to see any pointers. The link contains the instructions.'}]})
    }catch(e){return answer({isError:true,content:[{type:'text',text:e.message}]})}
  }
  if (method==='tools/call' && params?.name===tool.name) {
    try {
      const plan = validate(params.arguments?.actions)
      return answer({content:[{type:'text',text:'[Review '+plan.length+' phone action'+(plan.length===1?'':'s')+' in SkyMind]('+SITE_URL+'/#plan='+encodePlan(plan)+')\nThe link contains your task details. Keep it private. No action has run.'}]})
    } catch(e) {return answer({isError:true,content:[{type:'text',text:e.message}]})}
  }
  return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}})
}
// Always launch into an empty plan. Private task details never belong in the saved URL.
const manifest = {
  name:'SkyMind',short_name:'SkyMind',id:'/',start_url:'/',scope:'/',
  display:'standalone',background_color:'#0b0c16',theme_color:'#0b0c16',
  icons:[192,512].map(size=>({src:'/icon-'+size+'.png',sizes:size+'x'+size,type:'image/png'}))
}
export default {async fetch(req) {
  const path = new URL(req.url).pathname
  if(path==='/mcp' && req.method==='POST') {
    try {return rpc(await req.json())}
    catch{return Response.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid request'}})}
  }
  if (!['GET','HEAD'].includes(req.method)) return new Response('Method not allowed',{status:405})
  if (path==='/manifest.webmanifest' || Object.hasOwn(ICONS,path)) {
    const isManifest = path==='/manifest.webmanifest'
    const body = isManifest ? JSON.stringify(manifest) : Uint8Array.from(atob(ICONS[path]),c=>c.charCodeAt(0))
    return new Response(req.method==='HEAD'?null:body,{headers:{
      'Content-Type':isManifest?'application/manifest+json':'image/png',
      'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'
    }})
  }
  if(path!=='/') return new Response('Not found',{status:404})
  return new Response(req.method==='HEAD'?null:HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(), microphone=(self), geolocation=()'}})
}}
