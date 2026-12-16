// Node 24. Validate mesh data and game road queries. Blender checks the actual pixels.
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buatLintasan,cariPermukaanJalan} from '../src/lintasan.ts'
import assert from 'node:assert/strict'
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>{
 const bytes=new DataView(await blob.arrayBuffer())
 assert.equal(bytes.getUint32(0),0x89504e47)
 return {width:bytes.getUint32(16),height:bytes.getUint32(20)}
}
for(const key of ['mandalika_circuit','track_collision']){
 const src=readFileSync(new URL('../public/assets/'+key+'.glb',import.meta.url))
 const {scene}=await new GLTFLoader().parseAsync(src.buffer.slice(src.byteOffset,src.byteOffset+src.length),'')
 if(key==='track_collision'){
  for(const n of ['TRACK','BARRIERS','WALLS','TERRAIN'])assert(scene.getObjectByName('COLLISION_'+n))
  continue
 }
 const road=scene.getObjectByName('Main_Asphalt')
 assert(road.material.map.image.width===512)
 const track=buatLintasan(scene)
 const {position:a,normal:b,uv}=road.geometry.attributes
 const rows=new Map()
 for(let j=0;j<a.count;j++){
  assert.equal(Math.abs(a.getY(j)),0)
  assert(b.getY(j)>.999)
  const i=Math.round(uv.getX(j)*7)
  if(!rows.has(i))rows.set(i,new Map())
  rows.get(i).set(uv.getY(j),[a.getX(j),a.getZ(j)])
 }
 assert.equal(rows.size,2001)
 let prev,dist=0
 for(let i=0;i<=2000;i++){
  const [[x,z],[u,w]]=rows.get(i).values()
  assert(Math.abs(Math.hypot(x-u,z-w)-14)<.001)
  const cx=(x+u)/2,cz=(z+w)/2
  if(prev)dist+=Math.hypot(cx-prev[0],cz-prev[1])
  prev=[cx,cz]
  for(const offset of [-.35,0,.35])assert(cariPermukaanJalan(track,cx+offset*(x-u),cz+offset*(z-w),.01))
 }
 console.log('length',dist,'m; spawn',track.posisiAwal,'direction',track.arahAwal)
}
