// Serve successive revisions of the real PWA at a GitHub Pages-style subpath.
// Run python build_web.py before these tests.
const {chromium,webkit}=require('playwright')
const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const selectType=require('./picker.cjs')
const safari=process.env.TEST_ENGINE==='webkit'
const file=(name)=>fs.readFileSync('build/web/'+name)
const digest=(bytes)=>createHash('sha256').update(bytes).digest('hex')
const original=file('sw.js').toString()
const manifest=JSON.parse(original.match(/^const files = (.*)$/m)[1])
const root='/garderobww/'
const traffic=[]
let revision,broken=false
function deploy(n) {
  const html=file('index.html').toString().replace('<html ', '<html data-release="'+n+'" ')
  const css=file('style.css').toString()+'\n/* build '+n+' */'
  const updated={...manifest,'index.html':digest(html),'style.css':digest(css)}
  revision={'index.html':html,'style.css':css,'sw.js':original.replace(
    /^const files = .*$/m,'const files = '+JSON.stringify(updated))}
}
let seeding=true
const oldWorker=`
  self.addEventListener('install',(event)=>event.waitUntil(
    caches.open('garderob:'+self.registration.scope+':1234567890abcdef').then((cache)=>
      cache.addAll([new Request(new URL('fashion-0.bin',self.registration.scope),{cache:'reload'})]))))
  self.addEventListener('activate',(event)=>event.waitUntil(self.clients.claim()))`
let disconnected=false
const server=http.createServer((req,res)=>{
  if(disconnected) return req.socket.destroy()
  const path=new URL(req.url,'http://localhost').pathname
  const name=path.slice(root.length)||'index.html'
  if(!path.startsWith(root)||!/^[\w.-]+$/.test(name))return res.writeHead(404).end()
  const mime={html:'text/html',js:'application/javascript',css:'text/css',wasm:'application/wasm',
    webmanifest:'application/manifest+json',woff2:'font/woff2',png:'image/png'}
  res.setHeader('Content-Type',mime[name.split('.').pop()]||'application/octet-stream')
  res.setHeader('Cache-Control','no-store')
  traffic.push(name)
  if(name==='seed.html')return res.end('<title>3.2 cache</title>')
  if(seeding && name==='sw.js')return res.end(oldWorker)
  if(broken && name==='style.css') return res.end('/* stale CDN response */')
  if(Object.hasOwn(revision,name)) return res.end(revision[name])
  if(!Object.hasOwn(manifest,name))return res.writeHead(404).end()
  fs.createReadStream('build/web/'+name).pipe(res)
})
async function run(){
  await new Promise((ok)=>server.listen(0,'127.0.0.1',ok))
  const url='http://127.0.0.1:'+server.address().port+root
  const browser=safari?await webkit.launch():await chromium.launch({
    executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
  try {
    deploy(1)
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
    const p=await context.newPage()
    p.setDefaultTimeout(35000)
    const errors=[]
    p.on('pageerror',(err)=>errors.push(err.message))
    const click=(code)=>p.locator('[data-a="'+code+'"]').first().click()
    const active=(n)=>p.waitForSelector('html[data-release="'+n+'"] nav button')
    const waiting=()=>status('Закончите работу')
    const status=(s)=>p.waitForFunction((text)=>document.documentElement.dataset.offline?.includes(text),s)
    const refresh=()=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
    await p.goto(url+'seed.html')
    assert.ok(await p.evaluate(()=>!!navigator.serviceWorker && !!window.caches),'service workers unavailable')
    await p.evaluate(async()=>{
      await navigator.serviceWorker.register('./sw.js')
      await navigator.serviceWorker.ready
    })
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    seeding=false
    traffic.length=0
    await p.goto(url)
    await active(1)
    await p.waitForFunction(()=>performance.getEntriesByType('navigation')[0]?.type==='reload',null,{timeout:45000})
    await active(1)
    assert.ok(!traffic.includes('fashion-0.bin'),'legacy model redownloaded')
    assert.ok(traffic.includes('fashion-1.bin'))
    await click('add')
    await selectType(p,'shirt')
    await p.fill('#item input[name=name]','Сохранить при обновлении')
    traffic.length=0
    deploy(2)
    await refresh()
    await waiting()
    assert.equal(await p.inputValue('#item input[name=name]'),'Сохранить при обновлении')
    assert.equal(await p.getAttribute('html','data-release'),'1')
    await p.click('#item button:not([type])')
    await active(2)
    await p.waitForSelector('.rail .card')
    assert.match(await p.innerText('main'),/Сохранить при обновлении/)
    assert.deepEqual([...new Set(traffic.filter((f)=>f!=='sw.js'&&f!=='favicon.ico'))].sort(),['index.html','style.css'])
    console.log('Only changed assets downloaded. Unsaved edit survived activation.')
    // An inconsistent deployment must never evict a working offline copy.
    broken=true
    deploy(3)
    await refresh()
    await status('Сохранена прежняя версия')
    assert.equal(await p.getAttribute('html','data-release'),'2')
    disconnected=true
    await p.goto(url+'index.html')
    await active(2)
    await p.waitForSelector('.rail .card')
    assert.match(await p.innerText('main'),/Сохранить при обновлении/)
    broken=false
    disconnected=false
    await refresh().catch(()=>{})
    await active(3)
    const other=await context.newPage()
    await other.goto(url)
    await other.waitForSelector('.rail .card')
    await p.bringToFront()
    deploy(4)
    await click('tab:2')
    await click('stats')
    await click('settings')
    await p.click('#checkUpdate')
    await waiting()
    await click('close')
    await status('другие окна')
    await other.close()
    await refresh().catch(()=>{})
    await active(4)
    await p.waitForSelector('.rail .card')
    assert.ok(!traffic.some((name)=>/\.(bin|onnx|wasm)$/.test(name)),traffic.join(','))
    assert.deepEqual(errors,[])
    const cacheInfo=await p.evaluate(async()=>{
      const names=await caches.keys()
      const current=names.find((name)=>name.startsWith('garderob-assets-v1:'))
      return [names.length,(await (await caches.open(current)).keys()).length]
    })
    assert.deepEqual(cacheInfo,[1,Object.keys(manifest).length])
    console.log(safari?'WebKit':'Chromium','updates OK: legacy cache, rollback, offline, retry, multi-window, cleanup')
  } finally { await browser.close() }
}
run().catch((e)=>{console.error(String(e.stack).slice(0,800),traffic.slice(-6));process.exitCode=1})
  .finally(()=>server.close())
