import puppeteer from 'file:///C:/Users/Atta%20Alfarizy/AppData/Local/Temp/opencode/pptr/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const out = process.argv[2] ?? 'shots/hero.png'
const targetAngle = Number(process.argv[3] ?? 42)
const settle = Number(process.argv[4] ?? 650)
const width = Number(process.argv[5] ?? 1600)
const height = Number(process.argv[6] ?? 900)

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars', '--enable-gpu'],
  defaultViewport: { width, height },
})
const page = await browser.newPage()
page.on('pageerror', (err) => console.log('PAGEERROR', err.message))
page.on('console', (msg) => { if (msg.type() === 'error') console.log('PAGEERR', msg.text()) })
await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction((batas) => {
  const el = document.querySelector('#sudut-angka')
  return el && Number(el.textContent) >= batas && !document.querySelector('#pemuatan')?.classList.contains('selesai') === false
}, { timeout: 40000, polling: 50 }, targetAngle)
await new Promise((r) => setTimeout(r, settle))
const info = await page.evaluate(() => ({
  angle: document.querySelector('#sudut-angka')?.textContent,
  speed: document.querySelector('#kecepatan')?.textContent,
  score: document.querySelector('#skor-angka')?.textContent,
  mode: document.querySelector('#mode-teks')?.textContent,
}))
console.log(JSON.stringify(info))
await page.screenshot({ path: out })
await browser.close()
