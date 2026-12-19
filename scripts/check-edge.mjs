// Node 24, no browser or GPU. Only image decoding and canvas drawing are stubbed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buatLintasan, cariPermukaanJalan} from '../src/lintasan.ts'
import {bacaStik} from '../src/stik.ts'
import {susunJalur} from '../src/jalur.ts'
import {buatTabrakan} from '../src/tabrakan.ts'
import {setupMobil} from '../src/mobil.ts'

globalThis.self=globalThis
globalThis.window=new EventTarget()
const gradient={addColorStop(){}}
const ctx=new Proxy({}, {get:()=>()=>gradient})
globalThis.HTMLElement=class {}
const canvas=Object.assign(new EventTarget(),{style:{}})
globalThis.document={body:{classList:{toggle(){}}},querySelector:()=>canvas,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({getContext:()=>ctx})}
globalThis.createImageBitmap=async()=>({width:512,height:512})
GLTFLoader.prototype.loadAsync=function(url){
  const bytes=readFileSync(new URL('../public'+url,import.meta.url))
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
let car
for (let level=2;level<=6;level++) {
  const {scene:map}=await new GLTFLoader().loadAsync('/assets/level'+level+'.glb')
  const track=buatLintasan(map)
  const walls=buatTabrakan(map)
  car ??= await setupMobil(scene,track,{tabrakan:walls})
  car.kembaliKeLobi()
  car.pilihLintasan(track,walls,false)
  car.mulaiGameplay(false)
  const route=susunJalur(track,map)
  const start=track.posisiAwal
  const gas={...bacaStik(),gas:1}
  const reverse={...bacaStik(),rem:1}
  const step=(input,seconds,fps=60)=>{
    for(let i=0;i<Math.round(seconds*fps);i++) car.update(1/fps,camera,input)
  }
  for(const side of [-1,1]){
    for(const fps of [20,60,120]){
      // Scrape the boundary, keep accelerating, then steer back onto the straight.
      car.pindah(start.x,start.z+side*(track.lebar/2-1.7),-Math.PI/2-side*.27)
      step(gas,2,fps)
      const dx=car.posisi.x-start.x
      assert(dx>10 && car.kecepatan*3.6>25 && car.kecepatan*3.6<=30.1, 'level '+level+' side '+side+' fps '+fps+' moved '+dx+' speed '+car.kecepatan)
      const edge=car.posisi.z
      assert((edge-start.z)*side>track.lebar/2-.5,'wheels cannot enter shoulder')
      step({...gas,belok:side},.8,fps)
      assert((edge-car.posisi.z)*side>.2,'steering failed to leave edge')
      assert(cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0))
      step(gas,.65,fps)
      assert(car.kecepatan*3.6>34,'speed cap stuck on asphalt')
    }
    // Approach at racing speed. Braking should take several frames, even at full throttle.
    car.pindah(start.x,start.z,-Math.PI/2-side*.125)
    let arrival=0
    for (let i=0;i<300;i++) {
      step(gas,1/60)
      if (Math.abs(car.posisi.z-start.z)>track.lebar/2-1) {
        arrival=car.kecepatan
        break
      }
    }
    assert(arrival>18,'approach too slow')
    step(gas,.1)
    assert(car.kecepatan>arrival*.75 && car.kecepatan<arrival,'shoulder braking should be gradual')
    step(gas,1.7)
    assert(car.kecepatan*3.6>26 && car.kecepatan*3.6<31.5,'shoulder speed should settle near 30 km/h')
    // A head-on impact must still allow reversing and turning away.
    car.pindah(start.x,start.z,side>0 ? Math.PI : 0)
    step(gas,3)
    const z=car.posisi.z
    step(reverse,1)
    assert((z-car.posisi.z)*side>1.5,'reverse blocked')
    car.pindah(start.x,start.z,side>0 ? Math.PI : 0)
    step(gas,3)
    step({...gas,belok:side},2.1)
    assert(car.posisi.x>start.x+2 && car.kecepatan>1,'unable to turn along the shoulder')
    step({...gas,belok:side},1.2)
    assert((z-car.posisi.z)*side>.6 && car.kecepatan>3,'unable to steer away from head-on impact')
    // Parallel travel with both outside wheels over the line should stay slow.
    car.pindah(start.x,start.z+side*(track.lebar/2-.35),-Math.PI/2)
    step(gas,3)
    assert(Math.abs(car.kecepatan*3.6-30)<.1 && car.posisi.x-start.x>17)
    step(reverse,2)
    assert(car.kecepatan<0 && Math.abs(car.kecepatan)*3.6<=30.1)
    // Simulate another car forcing the player past the verge.
    car.pindah(start.x,start.z+side*(track.lebar/2-1),-Math.PI/2)
    car.dorong(0,side,2.5)
    step(gas,1)
    assert(car.posisi.x>start.x+1 && car.kecepatan*3.6<=30.1 && cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0),'stuck after push')
    for (const p of route.titik.filter((_,i)=>i%17===0)) {
      const offset=side*(track.lebar/2-.5)
      car.pindah(p.x-p.dz*offset,p.z+p.dx*offset,Math.atan2(-p.dx,-p.dz))
      const before=car.posisi.clone()
      step(gas,.85,20)
      assert(car.posisi.distanceTo(before)>1 && car.kecepatan>1,'stuck on bend at '+p.jarak)
      assert(cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0))
    }
  }
  console.log('PASS level',level,'both verges, steering, reverse, side impact and bends')
}
