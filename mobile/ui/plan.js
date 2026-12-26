// Shared by the hosted tool and the bundled phone interface.
const fields = {
  maps: ['destination'], sms: ['message', 'phone'], call: ['phone'],
  email: ['email', 'subject', 'message'], calendar: ['title', 'start', 'end', 'destination'],
  share: ['message']
}
const optional = {sms:['phone'], calendar:['destination'], email:['subject']}
const keys = [...new Set(Object.values(fields).flat())]
function checkAction(item) {
  if (!item || !Object.hasOwn(fields,item.type) || typeof item.type !== 'string') throw Error('Choose a supported action.')
  const action = {type:item.type}
  for (const key of fields[item.type]) {
    const value = typeof item[key] === 'string' ? item[key].trim() : ''
    if (!value && optional[item.type]?.includes(key)) continue
    if (!value || value.length > (key === 'message' ? 1500 : 240) ||
        /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value) ||
        (key !== 'message' && value.includes('\n'))) throw Error('Check the '+key+' field.')
    if (key === 'phone' && !/^\+?\d{3,15}$/.test(value.replace(/[ ()-]/g,''))) throw Error('Enter a phone number with 3 to 15 digits.')
    if (key === 'email' && !/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) throw Error('Enter one valid email address.')
    if (['start','end'].includes(key)) {
      const match = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.exec(value)
      if (!match || !Number.isFinite(Date.parse(value)) || new Date(match[1]).toISOString().slice(0,10)!==match[1]) throw Error('Specify a valid '+key+' time with time zone.')
    }
    action[key] = value
  }
  if (action.start && Date.parse(action.end) <= Date.parse(action.start)) throw Error('End time must be after start.')
  return action
}
function validate(items) {
  if (!Array.isArray(items) || !items.length || items.length>8) throw Error('Choose 1 to 8 actions.')
  const plan = items.map(checkAction)
  if (encodePlan(plan).length > 6000) throw Error('Shorten the plan or split it into smaller tasks.')
  return plan
}
function encodePlan(items) {
  return btoa(encodeURIComponent(JSON.stringify(items)).replace(/%([0-9A-F]{2})/g,(_,n)=>String.fromCharCode(parseInt(n,16))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function decodePlan(code,check=validate) {
  if (!/^[a-zA-Z0-9_-]{1,6000}$/.test(code)) throw Error('Invalid plan link.')
  const bytes = atob(code.replaceAll('-','+').replaceAll('_','/'))
  return check(JSON.parse(decodeURIComponent(Array.from(bytes,c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join(''))))
}

// The review URL carries instructions and relative points only, never pixels.
function checkGuide(steps) {
  if(!Array.isArray(steps)||!steps.length||steps.length>8)throw Error('Provide 1 to 8 steps.')
  const result=steps.map(({instruction,x,y})=>{
    if(typeof instruction!=='string'||!instruction.trim()||instruction.length>220)throw Error('Use short instructions.')
    if(x===undefined && y===undefined)return {instruction:instruction.trim()}
    if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=100))throw Error('Use percentages from 0 to 100 for both coordinates.')
    return {instruction:instruction.trim(),x,y}
  })
  if(encodePlan(result).length>6000)throw Error('Please shorten the guide.')
  return result
}
