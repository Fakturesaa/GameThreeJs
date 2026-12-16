import puppeteer from 'file:///C:/Users/Atta%20Alfarizy/AppData/Local/Temp/opencode/pptr/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars', '--enable-gpu'],
  defaultViewport: { width: 1600, height: 900 },
})
const page = await browser.newPage()
page.on('pageerror', (err) => console.log('PAGEERROR', err.message))
page.on('console', (msg) => { if (msg.type() === 'error') console.log('PAGEERR', msg.text()) })
await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 })
const times = [2500, 3500, 4500, 5500, 6500, 7500]
let prev = 0
for (let i = 0; i < times.length; i++) {
  const wait = times[i] - prev
  prev = times[i]
  await new Promise((r) => setTimeout(r, wait))
  await page.screenshot({ path: `shots/tl${i}.png` })
  console.log('shot', i, times[i])
}
await browser.close()
