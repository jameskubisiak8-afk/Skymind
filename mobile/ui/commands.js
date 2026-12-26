// A small, deterministic set of English commands. Nothing here launches an app.
function eventFromText(text,now) {
  const match=/^(?:(?:schedule|add|plan|book|create)(?: an? event(?: for)?)?\s+)?(.+?)\s+(today|tomorrow)\s+at\s+(noon|midnight|\d{1,2}(?::\d\d)?\s*(?:am|pm)|\d{2}:\d{2})(?:\s+for\s+(\d+)\s+(minutes?|mins?|hours?|hrs?))?$/i.exec(text)
  if(!match)return
  const [,title,day,clock,amount,unit]=match
  let [hour,minute=0]=clock.replace(/noon/i,'12pm').replace(/midnight/i,'12am').match(/\d+/g).map(Number)
  const suffix=clock.match(/am|pm/i)?.[0].toLowerCase()
  if(minute>59 || (suffix ? hour<1 || hour>12 : hour>23))return
  if(suffix)hour=hour%12+(suffix==='pm'?12:0)
  const start=new Date(now)
  if(day.toLowerCase()==='tomorrow')start.setDate(start.getDate()+1)
  start.setHours(hour,minute,0,0)
  const duration=amount?Number(amount)*(/^h/i.test(unit)?60:1):60
  if(start.getHours()!==hour || start<=now || duration<1 || duration>1440)return
  return {type:'calendar',title,start:start.toISOString(),end:new Date(start.getTime()+duration*60000).toISOString()}
}
function singleAction(text,now) {
  let m
  if((m=text.match(/^(?:get directions to|directions to|navigate to|take me to|drive to|map)\s+(.+)$/i)))return {type:'maps',destination:m[1]}
  if((m=text.match(/^(?:call|dial)\s+(.+)$/i)))return {type:'call',phone:m[1]}
  if((m=text.match(/^(?:text|sms|message)\s+(\+?[\d(][\d ()-]*\d)(?:\s*[:,]\s*|\s+(?:saying\s+)?)(.+)$/i)))return {type:'sms',phone:m[1],message:m[2]}
  if((m=text.match(/^(?:draft (?:a )?(?:text|message)|text|sms)\s*[: ,]\s*(?:saying\s+)?(.+)$/i)))return {type:'sms',message:m[1]}
  if((m=text.match(/^e-?mail\s+(\S+@[^ :,]+)(?:[:,]\s*|\s+(?:saying\s+)?)(.+)$/i)))return {type:'email',email:m[1],message:m[2]}
  if((m=text.match(/^share\s+(.+)$/i)))return {type:'share',message:m[1]}
  return eventFromText(text,now)
}
function suggestPlan(raw,current,now=new Date()) {
  const text=raw.trim().replace(/^(?:please\s+|hey skymind[, ]+|skymind[, ]+)/i,'').trim()
  if(!text || text.length>6000)return null
  const list=current.slice()
  const old=list.at(-1)
  const changed=items=>({actions:validate(items),edit:true})
  try {
    let m
    if(old && (m=text.match(/^(?:change|replace|update|make) (?:the |that )?(message|text|destination|title|subject|number)(?: to| say)?\s+(.+)$/i))){
      const key=({text:'message',number:'phone'})[m[1].toLowerCase()]||m[1].toLowerCase()
      const i=list.findLastIndex(a=>fields[a.type].includes(key))
      if(i<0)return null
      list[i]={...list[i],[key]:m[2]}
      return changed(list)
    }
    if(old && (m=text.match(/^(?:move|shift|push) (?:it|the event|the meeting) (?:by )?(\d+) (minutes?|hours?) (later|earlier)$/i))){
      const i=list.findLastIndex(a=>a.type==='calendar')
      const delta=Number(m[1])*(/^hour/i.test(m[2])?3600:60)*1000*(m[3].toLowerCase()==='earlier'?-1:1)
      if(i<0||!delta||Math.abs(delta)>86400000)return null
      const shifted = s=>new Date(Date.parse(s)+delta).toISOString()
      list[i]={...list[i],start:shifted(list[i].start),end:shifted(list[i].end)}
      return changed(list)
    }
    if(old && (m=text.match(/^move (?:step )?(\d+) to (?:step |position )?(\d+)$/i))){
      const [from,to]=[+m[1]-1,+m[2]-1]
      if(!list[from]||!list[to]||from===to)return null
      list.splice(to,0,list.splice(from,1)[0])
      return changed(list)
    }
    const parts=text.split(/\s*(?:;|\n|,?\s+(?:and then|then|and)\s+(?=(?:call|map|share|text|message|directions|email|schedule|navigate|draft|get directions)\b))\s*/i)
    if(parts.length>8)return null
    const added=parts.map(s=>singleAction(s.trim(),now))
    if(added.some(a=>!a))return null
    return {actions:validate([...list,...added]),edit:false}
  }catch{return null}
}

// Match only known controls. Questions about other apps belong in a screenshot guide.
function locateControl(query){
  const q=query.trim().toLowerCase().replace(/[?.!]+$/,'')
  if(!/^(?:how (?:can|do) i|where (?:can i|is|do i|are)|show me|help me|find the)\b/.test(q))return
  const topic=q.replace(/^(?:how (?:can|do) i|where (?:can i|is|do i|are)|show me(?: where to| how to)?|help me(?: to)?|find the)\s+/,'')
    .replace(/ in skymind$/,'').replace(/^(?:add|make|place|create|open|change|edit|start|send|write|use|paste|import|take|get|schedule|draft|adjust|share) /,'')
    .replace(/^(?:a|an|the|my) /,'').replace(/ (?:button|tile)$/,'')
  const controls=[
    ['calendar',/^(?:new )?(?:calendar|event|meeting|calendar event)$/,'Set a title and local start and end times.'],
    ['sms',/^(?:sms|text|message|text message)$/,'Write a draft and choose a recipient.'],
    ['maps',/^(?:directions|maps?|route)$/,'Enter a destination for directions.'],
    ['call',/^(?:phone|call|phone call)$/,'Enter a number to prepare a call.'],
    ['email',/^(?:email|mail)$/,'Choose the recipient and draft an email.'],
    ['share',/^(?:share|sharing|share sheet)$/,'Write text for your share sheet.'],
    ['settings',/^(?:settings|preferences|reading speed|speed|custom instructions)$/,'Adjust speed and instructions here.'],
    ['voice',/^(?:voice|microphone|mic|dictation)$/,'Speak a request with the microphone.'],
    ['import',/^(?:guide|link|plan|review link)$/,'Paste your ChatGPT link here.'],
    ['screen',/^(?:screenshot|screen guide|markup)$/,'Choose an image and add marks.'],
    ['grip',/^(?:handle|grip|assistant)$/,'Drag the dots to move me. Tap to minimize.']
  ]
  return controls.find(([,pattern])=>pattern.test(topic))
}
