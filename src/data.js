const categoryOrder=['washing','bleaching','drying','ironing','professional'];
const standards={core:'ISO 3758:2023',supplemental:'ASTM / panduan Amerika Utara'};
const hasText=value=>typeof value==='string'&&value.trim()!=='';
const validSymbolId=value=>typeof value==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const validSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function validateCatalog(catalog){
  if(!Array.isArray(catalog?.symbols)||!catalog.symbols.length||!Array.isArray(catalog.groups))throw Error('Katalog simbol kosong atau tidak valid.');
  const symbols=new Map();
  const categories=new Map();
  for(const group of catalog.groups){
    if(!group||!categoryOrder.includes(group.category)||categories.has(group.category)||!hasText(group.title))throw Error('Kategori simbol tidak valid.');
    categories.set(group.category,group.title);
  }
  if(categories.size!==categoryOrder.length||categoryOrder.some((c,i)=>[...categories.keys()][i]!==c))throw Error('Urutan kategori simbol tidak valid.');
  for(const s of catalog.symbols){
    if(!s||!validSymbolId(s.id)||symbols.has(s.id)||!hasText(s.title)||!hasText(s.meaning)||!categories.has(s.category)||!Object.hasOwn(standards,s.status)||s.standard!==standards[s.status]||s.svgPath!==`svg/${s.status}/${s.category}/${s.id}.svg`||!validSha(s.sha256))throw Error('Data simbol tidak valid: '+(s?.id||'tanpa ID'));
    symbols.set(s.id,s);
  }
  return {symbols,categories};
}
export function validateData(catalog,tags){
  if(!Array.isArray(tags)||!tags.length)throw Error('Daftar CareTag kosong.');
  const {symbols,categories}=validateCatalog(catalog),ids=new Set(),patterns=new Set();
  for(const tag of tags){
    if(!tag||typeof tag.id!=='string'||!/^CT[0-9]+$/.test(tag.id)||!hasText(tag.name)||ids.has(tag.id)||tag.markerFile!==`markers/${tag.id.toLowerCase()}.patt`||patterns.has(tag.markerFile)||!Object.values(standards).includes(tag.standard)||!Array.isArray(tag.symbolIds)||!tag.symbolIds.length||new Set(tag.symbolIds).size!==tag.symbolIds.length)throw Error('Profil CareTag tidak valid: '+(tag?.id||'tanpa ID'));
    ids.add(tag.id);patterns.add(tag.markerFile);
    let last=-1;
    for(const id of tag.symbolIds){
      const s=symbols.get(id),order=s?categoryOrder.indexOf(s.category):-1;
      if(!s||s.standard!==tag.standard||order<last)throw Error('Referensi simbol/standar tidak valid: '+tag.id+' / '+id);
      last=order;
    }
  }
  return {symbols,tags,categories};
}
function rotate16(m){return Array.from({length:256},(_,i)=>m[(i%16)*16+15-Math.floor(i/16)])}
export function validatePattern(text){
  const words=text.trim().split(/\s+/);
  if(words.length!==3072||words.some(n=>n!=='0'&&n!=='255'))throw Error('Format pattern marker tidak valid.');
  const numbers=words.map(Number),first=numbers.slice(0,256);let expected=first;
  const rotations=[];
  for(let i=0;i<4;i++){
    const offset=i*768;
    for(let ch=0;ch<3;ch++){
      if(!expected.every((n,j)=>numbers[offset+ch*256+j]===n))throw Error('Rotasi/channel pattern marker tidak cocok.');
    }
    rotations.push(expected.join(','));
    expected=rotate16(expected);
  }
  if(new Set(rotations).size!==4)throw Error('Orientasi marker ambigu.');
  return rotations.sort()[0];
}
async function resource(url,signal){
  const r=await fetch(url,{signal});
  if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('Aset tidak dapat dimuat: '+url);
  return r;
}
async function json(url,signal){
  const r=await resource(url,signal);
  try{return await r.json()}catch{throw Error('Format JSON tidak valid: '+url)}
}
async function validateSvg(response,symbol){
  const bytes=await response.arrayBuffer();
  const text=new TextDecoder().decode(bytes);
  if(!/^\s*<svg(?:\s|>)/.test(text))throw Error('Aset SVG tidak valid: '+symbol.id);
  if(globalThis.crypto?.subtle){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
    if(hash!==symbol.sha256)throw Error('Aset SVG berbeda dari katalog: '+symbol.id);
  }
}
export async function loadData({signal}={}){
  const result=validateData(...await Promise.all([json('/catalog/symbols.json',signal),json('/caretags.json',signal)]));
  const active=new Set(result.tags.flatMap(t=>t.symbolIds));
  const patterns=new Set();
  await Promise.all([
    ...result.tags.map(async t=>{
      const r=await resource('/'+t.markerFile,signal);
      const key=validatePattern(await r.text());
      if(patterns.has(key))throw Error('Isi marker duplikat: '+t.id);
      patterns.add(key);
    }),
    ...[...active].map(async id=>{
      const s=result.symbols.get(id);
      await validateSvg(await resource('/catalog/'+s.svgPath,signal),s);
    }),
  ]);
  return result;
}
