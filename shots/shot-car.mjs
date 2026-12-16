import puppeteer from 'file:///C:/Users/Atta%20Alfarizy/AppData/Local/Temp/opencode/pptr/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--disable-gpu'],
  defaultViewport: { width: 1200, height: 700 },
})
const page = await browser.newPage()
await page.goto('http://localhost:5173/debug-car.html', { waitUntil: 'networkidle2' })
await new Promise(r => setTimeout(r, 4000))
await page.evaluate(() => window.__views(0.1, 0.8, 8))
await new Promise(r => setTimeout(r, 400))
await page.screenshot({ path: 'shots/car-side.png' })
await page.evaluate(() => window.__views(-6, 3.5, 0.1))
await new Promise(r => setTimeout(r, 400))
await page.screenshot({ path: 'shots/car-frontback.png' })
await browser.close()
