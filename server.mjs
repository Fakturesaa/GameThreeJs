import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'

const rooms = new Map()
const players = new Map()
const root = resolve('dist')
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }
const event = (p, type, data) => p.stream?.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n')
const members = room => [...room.ids].map(id => players.get(id)).filter(Boolean)
const lobby = room => members(room).forEach(p => event(p, 'lobby', {
  host: room.host, players: members(room).map(x => ({ id: x.id, nama: x.nama })), started: room.started,
}))
function leave(id) {
  const p = players.get(id)
  if (!p) return
  const room = rooms.get(p.code)
  p.stream?.end()
  players.delete(id)
  room?.ids.delete(id)
  if (!room?.ids.size) rooms.delete(p.code)
  else { if (room.host === id) room.host = [...room.ids][0]; lobby(room) }
}
async function body(req) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 8192) throw new Error('Paket terlalu besar')
  }
  return JSON.parse(raw || '{}')
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/online/join' && req.method === 'POST') {
      const data = await body(req)
      const code = String(data.code || '').toUpperCase()
      if (!/^[A-Z0-9]{3,8}$/.test(code)) return send(res, 400, { error: 'Kode room harus 3–8 huruf atau angka.' })
      let room = rooms.get(code)
      if (room?.started) return send(res, 409, { error: 'Balapan sudah berjalan. Gunakan room lain.' })
      if (room?.ids.size >= 4) return send(res, 409, { error: 'Room penuh (maksimal 4 pemain).' })
      const id = randomUUID()
      if (!room) { room = { ids: new Set(), host: id, started: false }; rooms.set(code, room) }
      const p = { id, code, nama: String(data.nama || 'Pembalap').slice(0, 16), cat: /^#[0-9a-f]{6}$/i.test(data.cat) ? data.cat : '#3aa0ff', seen: Date.now(), stream: null, state: null }
      players.set(id, p)
      room.ids.add(id)
      send(res, 200, { id })
      lobby(room)
      return
    }
    if (url.pathname.startsWith('/online/')) {
      const id = url.searchParams.get('id')
      const p = players.get(id)
      if (!p) return send(res, 401, { error: 'Sesi room berakhir. Masuk kembali dari lobi.' })
      const room = rooms.get(p.code)
      if (url.pathname === '/online/events' && req.method === 'GET') {
        p.stream?.end()
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
        res.write(': connected\n\n')
        p.stream = res
        p.seen = Date.now()
        req.on('close', () => { if (p.stream === res) p.stream = null })
        lobby(room)
        if (room.started) event(p, 'start', { at: room.at, now: Date.now() })
        if (room.winner) event(p, 'finish', room.winner)
        return
      }
      if (url.pathname === '/online/start' && req.method === 'POST') {
        if (room.host !== id) return send(res, 403, { error: 'Hanya host yang dapat memulai.' })
        if (room.ids.size < 2) return send(res, 409, { error: 'Tunggu minimal dua pemain.' })
        if (!room.started) {
          room.started = true
          room.at = Date.now() + 4000
          members(room).forEach(x => event(x, 'start', { at: room.at, now: Date.now() }))
        }
        return send(res, 200, {})
      }
      if (url.pathname === '/online/state' && req.method === 'POST') {
        const data = await body(req)
        const keys = ['x', 'y', 'z', 'rot', 'kmh', 'lap', 'cp', 'jarak']
        if (!keys.every(k => Number.isFinite(data[k]) && Math.abs(data[k]) < 1e6)) return send(res, 400, { error: 'Posisi tidak valid.' })
        p.seen = Date.now()
        p.state = Object.fromEntries(keys.map(k => [k, data[k]]))
        p.state.mobil = data.mobil === 'venturi' ? 'venturi' : '180sx'
        if (room.started && Date.now() >= room.at && data.lap >= 3 && !room.winner) {
          room.winner = { id: p.id, nama: p.nama }
          members(room).forEach(x => event(x, 'finish', room.winner))
        }
        return send(res, 200, {})
      }
      if (url.pathname === '/online/leave' && req.method === 'POST') { leave(id); return send(res, 200, {}) }
      return send(res, 404, { error: 'Endpoint tidak ditemukan.' })
    }
    let file = resolve(root, '.' + decodeURIComponent(url.pathname))
    if (file !== root && !file.startsWith(root + sep)) return send(res, 403, {})
    if (!existsSync(file) || statSync(file).isDirectory()) file = resolve(root, 'index.html')
    if (!existsSync(file)) return send(res, 404, { error: 'Jalankan npm run build atau gunakan npm run dev.' })
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' }
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
    createReadStream(file).pipe(res)
  } catch (error) { if (!res.headersSent) send(res, 400, { error: error.message }); else res.end() }
})
setInterval(() => {
  const now = Date.now()
  for (const p of players.values()) if (now - p.seen > 15000) leave(p.id)
  for (const room of rooms.values()) {
    const list = members(room)
    const snapshot = list.filter(p => p.state).map(p => ({ id: p.id, nama: p.nama, cat: p.cat, ...p.state }))
    list.forEach(p => event(p, 'state', snapshot))
  }
}, 100)
server.listen(Number(process.env.PORT || 3001), '0.0.0.0', () => console.log('Server balap aktif: http://localhost:' + (process.env.PORT || 3001)))
