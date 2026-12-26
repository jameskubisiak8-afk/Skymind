import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read = p=>readFileSync(p,'utf8')
const url = process.env.SITE_URL || 'http://127.0.0.1:3000'
const core = read('ui/plan.js')
const html = read('ui/index.html').replace('/*CSS*/',()=>read('ui/style.css')).replace('/*JS*/',()=>core+'\n'+read('ui/commands.js')+'\n'+read('ui/app.js').replace('/*VOICE*/',()=>['voice','assistant','studio'].map(name=>read('ui/'+name+'.js')).join('\n')))
mkdirSync('out',{recursive:true})
writeFileSync('out/index.html',html)
// Only the hosted version requests icons and a manifest. The native bundle stays local.
const hosted = html.replace('</head>',()=>read('ui/install.html')+'</head>')
  .replace("default-src 'none';", "default-src 'none'; manifest-src 'self';")
  .replace("img-src blob:;", "img-src 'self' blob:;")
const icons = Object.fromEntries([180,192,512].map(size=>[
  size===180?'/apple-touch-icon.png':'/icon-'+size+'.png',
  readFileSync('ui/icons/'+size+'.png').toString('base64')
]))
const constants = {HTML:hosted,SITE_URL:new URL(url).origin,ICONS:icons}
const header = Object.entries(constants).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';\n').join('')
writeFileSync('out/worker.mjs',header+core+read('worker.js'))
