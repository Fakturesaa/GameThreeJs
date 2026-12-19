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
      assert(dx>9 && car.kecepatan>5, 'level '+level+' side '+side+' fps '+fps+' moved '+dx+' speed '+car.kecepatan)
      const edge=car.posisi.z
      step({...gas,belok:side},.56,fps)
      assert((edge-car.posisi.z)*side>.2,'steering failed to leave edge')
      assert(cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0))
    }
    // A head-on impact must still allow reversing and turning away.
    car.pindah(start.x,start.z,side>0 ? Math.PI : 0)
    step(gas,2)
    const z=car.posisi.z
    step(reverse,1)
    assert((z-car.posisi.z)*side>1.5,'reverse blocked')
    car.pindah(start.x,start.z,side>0 ? Math.PI : 0)
    step(gas,2)
    step({...gas,belok:side},1.5)
    assert(car.posisi.x>start.x+2 && car.kecepatan>3,'unable to steer away from head-on impact')
    // Simulate another car forcing the player past the verge.
    car.pindah(start.x,start.z+side*(track.lebar/2-1),-Math.PI/2)
    car.dorong(0,side,2.5)
    step(gas,1)
    assert(car.posisi.x>start.x+2 && cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0),'stuck after push')
    for (const p of route.titik.filter((_,i)=>i%17===0)) {
      const offset=side*(track.lebar/2-.5)
      car.pindah(p.x-p.dz*offset,p.z+p.dx*offset,Math.atan2(-p.dx,-p.dz))
      const before=car.posisi.clone()
      step(gas,.85,20)
      assert(car.posisi.distanceTo(before)>1.8 && car.kecepatan>3,'stuck on bend at '+p.jarak)
      assert(cariPermukaanJalan(track,car.posisi.x,car.posisi.z,0))
    }
  }
  console.log('PASS level',level,'both verges, steering, reverse, side impact and bends')
}
