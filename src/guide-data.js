import {validateCatalog} from './data.js';

export function validateGuideCatalog(catalog){
  const {symbols,categories}=validateCatalog(catalog);
  const items=[...symbols.values()];
  for(const s of items){
    if(s.note!=null&&typeof s.note!=='string')throw Error('Catatan simbol tidak valid: '+s.id);
    if(s.prohibited!=null&&typeof s.prohibited!=='boolean')throw Error('Status larangan tidak valid: '+s.id);
    if(s.temperatureC!=null&&(!Number.isFinite(s.temperatureC)||typeof s.temperatureType!=='string'||!s.temperatureType.trim()))throw Error('Data suhu simbol tidak valid: '+s.id);
  }
  return {symbols:items,categories};
}

export async function loadGuideData({signal}={}){
  const controller=new AbortController();
  const abort=()=>controller.abort(signal?.reason);
  const timeout=setTimeout(()=>controller.abort(new Error('Waktu pemuatan panduan habis.')),15000);
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  try{
    const response=await fetch('/catalog/symbols.json',{signal:controller.signal});
    if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Katalog simbol tidak dapat dimuat.');
    const catalog=await response.json();
    return validateGuideCatalog(catalog);
  }catch(error){
    if(controller.signal.aborted&&!signal?.aborted)throw Error('Waktu pemuatan panduan habis. Silakan coba lagi.');
    throw error;
  }finally{
    clearTimeout(timeout);signal?.removeEventListener('abort',abort);
  }
}

// Keep the validated catalogue unchanged. Expand technical terms only in the
// guide's presentation so readers can follow the advice without knowing acronyms.
export function guideDisplayText(value){
  if(typeof value!=='string')return '';
  const text=value
    .replace('Makna kualitatif ASTM juga panas rendah; jangan gunakan angka ISO pada label dengan standar lain.',
      'Pada standar Amerika Utara, simbol ini juga berarti panas rendah. Jangan menerapkan batas suhu standar internasional pada label dengan standar lain.')
    .replace('ASTM dan edisi lama memakai nilai berbeda; angka ini hanya untuk ISO 2023.',
      'Standar Amerika Utara dan standar terdahulu dapat memakai batas suhu berbeda. Angka ini mengikuti standar internasional yang digunakan dalam panduan ini.')
    .replace('Jangan mengambil angka 95°C dari dataset asal; interpretasi numerik bergantung pada sistem.',
      'Jangan menetapkan batas suhu 95°C hanya dari simbol ini; batas suhu bergantung pada standar yang digunakan.')
    .replace(/\bISO\s+(?:3758:2023|2023)\b/g,'standar internasional')
    .replace(/\bISO\b/g,'standar internasional')
    .replace(/\bASTM\b/g,'standar Amerika Utara');
  return text.charAt(0).toUpperCase()+text.slice(1);
}

function normalize(value){
  return String(value??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase()
    .replace(/°\s*c\b/g,' c').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
export function filterGuideSymbols(symbols,categories,{standard='core',category='all',query=''}={}){
  if(!['core','supplemental'].includes(standard))return [];
  const tokens=normalize(query).split(/\s+/).filter(Boolean);
  return symbols.filter(s=>{
    if(s.status!==standard||(category!=='all'&&s.category!==category))return false;
    if(!tokens.length)return true;
    const phrases=[s.title,s.meaning,s.note,s.temperatureType];
    const searchable=normalize([...phrases,...phrases.map(guideDisplayText),s.id,categories.get(s.category),s.temperatureC].filter(v=>v!=null).join(' '));
    const words=searchable.split(' ');
    return tokens.every(token=>/^\d+$/.test(token)?words.includes(token):searchable.includes(token));
  });
}
