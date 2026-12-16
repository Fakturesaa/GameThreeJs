import puppeteer from 'file:///C:/Users/Atta%20Alfarizy/AppData/Local/Temp/opencode/pptr/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const url = process.argv[2] ?? 'http://localhost:5173/'
const out = process.argv[3] ?? 'shots/shot.png'
const width = Number(process.argv[4] ?? 1600)
const height = Number(process.argv[5] ?? 900)
const wait = Number(process.argv[6] ?? 15000)
const evalCode = process.argv[7] ?? ''

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars', '--enable-gpu'],
  defaultViewport: { width, height },
})

const page = await browser.newPage()
page.on('console', (msg) => console.log('PAGE', msg.type(), msg.text()))
page.on('pageerror', (err) => console.log('PAGEERROR', err.message))
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
await new Promise((r) => setTimeout(r, wait));
if (evalCode) {
  const result = await page.evaluate(evalCode)
  console.log('EVAL', JSON.stringify(result))
  await new Promise((r) => setTimeout(r, 1500))
}
await page.screenshot({ path: out })
console.log('saved', out)
await browser.close()
