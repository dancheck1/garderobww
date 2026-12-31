const {chromium,webkit}=require('playwright')
const safari=process.env.TEST_ENGINE==='webkit'
const assert=require('node:assert/strict')
const path=require('node:path')
require('fs').mkdirSync('build', {recursive:true})
;(async()=>{
const browser=safari ? await webkit.launch() :
  await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
try {
for (const mobile of [true, false]) {
const p=await browser.newPage({viewport:{width:360,height:780},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',reducedMotion:'reduce'})
p.setDefaultTimeout(15000)
const pageErrors=[]
p.on('pageerror',e=>pageErrors.push(e.message))
await p.route('https://app.garderob.local/**',r=>{
const f=path.basename(new URL(r.request().url()).pathname)
const file=path.resolve('app/src/main/assets',f)
return require('fs').existsSync(file)?r.fulfill({path:file}):r.abort()
})
await p.goto('https://app.garderob.local/index.html')
const act=k=>p.locator('[data-a="'+k+'"]').first().click()
const sizes=mobile ? [[320,568],[360,740],[375,667],[390,844],[412,915],[568,320],[844,390],[768,1024],[900,600],[1024,768],[1440,900]] : [[800,600],[1280,720],[1920,1080]]
const problems={}
async function check(name){
 for(const [width,height] of sizes){
 await p.setViewportSize({width,height})
 const errors=await p.evaluate(()=>{
 const errors=[]
 const root=document.querySelector('dialog[open]')||document.querySelector('#shell')
 if(document.documentElement.scrollWidth>innerWidth+1)errors.push('page')
 for(const e of [root,...root.querySelectorAll('*')]){
 if(!(e instanceof HTMLElement)||!e.offsetWidth||e.matches('canvas,script,style,img,option'))continue
 const css=getComputedStyle(e), r=e.getBoundingClientRect()
 if(css.overflowX==='auto'||css.overflowX==='scroll'||css.textOverflow==='ellipsis')continue
 if(!e.matches('input,textarea')&&e.scrollWidth>e.clientWidth+2&&e.clientWidth&&css.display!=='inline'&&!e.matches('.pic,.scene,.studio'))errors.push(e.tagName+'.'+e.className+':'+e.innerText.slice(0,10))
 if((r.right>innerWidth+1||r.left< -1)&&!e.closest('.chips,.scroll,.presets,.rail')&&!e.parentElement.closest('[style*="overflow"]')&&e.matches('button,input,select,label'))errors.push('off '+e.outerHTML.slice(0,45))
 }
 return [...new Set(errors)].slice(0,8)
 })
 if(errors.length)problems[name+width]=errors
 if([320,568,900].includes(width))await p.screenshot({path:'build/'+(safari?'webkit-':'')+name+width+'.png'})
 }
 await p.setViewportSize({width:390,height:844})
}
await p.waitForSelector('nav button')
await check('empty')
await act('add')
await p.click('#item summary')
await check('form')
await p.click('#chooseType')
await check('types')
await p.click('#types [data-group="Верх"]')
await p.click('#types .typeGrid [data-type="shirt"]')
await p.fill('#item [name=name]','ОченьДлинноеНазвание'.repeat(7))
await p.click('#item button:not([type])')
await p.waitForSelector('.rail')
await check('closet')
await p.click('.rail button')
await check('detail')
await act('close')
await act('search')
await check('search')
await act('close')
await act('tab:1')
await check('looks')
await act('tab:2')
await check('month')
await act('logDay')
await p.click('#selection button')
await check('wear')
await p.click('#wearForm button:not([type])')
await p.waitForSelector('#wearForm',{state:'detached'})
await act('stats')
await check('report')
await act('close')
await act('tab:3')
await check('wash')
await act('tab:4')
await check('ideas')
await act('ai-mode:explore')
await act('ai-quiz')
await p.locator('.lookShot').evaluate(img=>img.decode())
await check('taste')
await act('tasteDone')
await p.waitForSelector('dialog',{state:'hidden'})
await p.locator('#inspiration').setInputFiles('docs/activity.png')
await p.waitForSelector('.inspiration img')
await check('reference')
await act('ai-clear')
await p.locator('[name=ai-occasion]').selectOption({index:1})
await check('occasion')
assert.deepEqual(pageErrors,[])
assert.deepEqual(problems, {})
console.log(safari?'WebKit':'Chromium',sizes.length,'viewports OK')
await p.close()
}
} finally { await browser.close() }
})()
