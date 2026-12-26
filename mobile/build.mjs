import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read = p=>readFileSync(p,'utf8')
const url = process.env.SITE_URL || 'http://127.0.0.1:3000'
const core = read('ui/plan.js')
const html = read('ui/index.html').replace('/*CSS*/',()=>read('ui/style.css')).replace('/*JS*/',()=>core+'\n'+read('ui/app.js').replace('/*VOICE*/',()=>read('ui/voice.js')))
mkdirSync('out',{recursive:true})
writeFileSync('out/index.html',html)
writeFileSync('out/worker.mjs','const HTML='+JSON.stringify(html)+';\nconst SITE_URL='+JSON.stringify(new URL(url).origin)+';\n'+core+read('worker.js'))
