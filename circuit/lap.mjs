// Node 24, no browser or GPU. Only image decoding and canvas drawing are stubbed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buatLintasan} from '../src/lintasan.ts'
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
const {scene:map}=await new GLTFLoader().loadAsync('/assets/mandalika_circuit.glb')
const bounds=new THREE.Box3().setFromObject(map)
map.position.copy(bounds.getCenter(new THREE.Vector3())).negate()
map.position.y=-bounds.min.y
const track=buatLintasan(map)
const walls=buatTabrakan(map)
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera()
const car=await setupMobil(scene,track,{tabrakan:walls})
car.pilihLintasan(track,walls,false)
car.mulaiGameplay(false)
const body=scene.getObjectByName('Mobil_Pemain')
const {position,uv}=map.getObjectByName('Main_Asphalt').geometry.attributes
const rows=[]
for(let j=0;j<position.count;j++){
  const p=new THREE.Vector3().fromBufferAttribute(position,j).applyMatrix4(map.matrixWorld)
  assert.equal(p.y,track.tinggi)
  const i=Math.round(uv.getX(j)*7)
  rows[i]??=new Map()
  rows[i].set(uv.getY(j),p)
}
const mid=rows.map(row=>{
  const [a,b]=row.values()
  return a.clone().lerp(b,.5)
})
assert(mid.pop().distanceTo(mid[0])<.001)
const N=mid.length
const at=i=>mid[(i+N)%N]
const start=mid.reduce((best,p,i)=>p.distanceTo(track.posisiAwal)<at(best).distanceTo(track.posisiAwal)?i:best,0)
const held=new Set()
function key(k,down){
  if(held.has(k)===down)return
  if(down)held.add(k)
  else held.delete(k)
  window.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup'),{key:k}))
}
function lap(offset,speed){
  car.aturUlang()
  car.update(0,camera)
  const dt=1/30
  let i=start, stops=0, distance=0, maxEdge=0, edgeFrames=0, yawRate=0
  const prev=new THREE.Vector3()
  for(let frame=0;frame<24000;frame++){
    const p=car.posisi
    if(frame){
      while(at(i+1).distanceToSquared(p)<at(i).distanceToSquared(p))i++
      if(i>=start+N){
        console.log({offset,speed,sections:i-start,metres:distance.toFixed(1),stops,edgeFrames,maxEdge:maxEdge.toFixed(2)})
        assert.equal(stops,0)
        if(offset)assert(edgeFrames>100)
        return
      }
      const tangent=at(i+1).clone().sub(at(i-1)).normalize()
      const lateral=(p.x-at(i).x)*tangent.z-(p.z-at(i).z)*tangent.x
      maxEdge=Math.max(maxEdge,Math.abs(lateral))
      if(Math.abs(lateral)>6.2)edgeFrames++
    }
    const ahead=i+Math.round(speed*.5)
    const dir=at(ahead+1).clone().sub(at(ahead-1)).normalize()
    // Leave clearance for the pit wall and both legs of the starting gantry.
    const grid=at(ahead).clone().sub(track.posisiAwal)
    const clearance=Math.abs(grid.z)<1 && Math.abs(grid.x+74)<245 ? 5.5 : Infinity
    const target=at(ahead).clone().addScaledVector(new THREE.Vector3(dir.z,0,-dir.x),
      THREE.MathUtils.clamp(offset,-clearance,clearance))
    const heading=Math.atan2(p.x-target.x,p.z-target.z)
    const err=heading-body.rotation.y-yawRate*.23
    const steer=Math.atan2(Math.sin(err),Math.cos(err))
    key('w',car.kecepatan<speed)
    key('a',frame>0&&steer>.012)
    key('d',frame>0&&steer<-.012)
    const yaw=body.rotation.y
    prev.copy(p)
    car.update(dt,camera)
    walls.perbarui(dt)
    yawRate=frame?(body.rotation.y-yaw)/dt:0
    assert(Math.abs(p.y-track.tinggi)<1e-6)
    if(frame){
      const moved=p.distanceTo(prev)
      distance+=moved
      if(moved<1e-6&&++stops>3)throw Error('Stuck at section '+i%N+' offset '+offset+' after '+distance.toFixed(1)+' m')
    }
  }
  throw Error('Incomplete lap at '+(i%N)+' offset '+offset+' position '+car.posisi.toArray())
}
for(const offset of [0,6.8,-6.8])lap(offset,14)
for(const offset of [8.4,-8.4])lap(offset,22)

// Aim at the outer straight guardrail, first perpendicular and then oblique.
// Gravel also reduces speed before contact. Detect the guardrail itself.
const solve=walls.selesaikan
let hit=false
walls.selesaikan=(...args)=>{
  const result=solve(...args)
  hit ||= result.menabrak
  return result
}
const grid=track.posisiAwal.clone()
for(const angle of [Math.PI/2,.3]){
  for(const k of [...held])key(k,false)
  track.posisiAwal.copy(grid).setX(grid.x-200)
  track.arahAwal.set(Math.cos(angle),0,Math.sin(angle))
  car.aturUlang()
  car.update(0,camera)
  key('w',true)
  let contact=false
  for(let i=0;i<140;i++){
    hit=false
    const before=car.kecepatan
    car.update(.05,camera)
    const offset=car.posisi.z-grid.z
    assert(offset<20)
    if(!hit)continue
    assert(offset>16 && offset<19)
    console.log({angle,offset,before,after:car.kecepatan})
    if(angle===Math.PI/2){
      assert.equal(car.kecepatan,0)
      key('w',false);key('s',true)
      for(let j=0;j<15;j++)car.update(.05,camera)
      assert(car.posisi.z-grid.z<offset-1)
    }else{
      assert(car.kecepatan>0)
      const x=car.posisi.x
      for(let j=0;j<10;j++)car.update(.05,camera)
      assert(car.posisi.x>x+2 && car.posisi.z-grid.z<20)
    }
    contact=true
    break
  }
  assert(contact)
}
