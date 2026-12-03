import {readFileSync,writeFileSync} from 'node:fs';
// Synthetic grayscale Y4M for automated browser testing; never emulates tracking itself.
const id=process.argv[2]||'ct001',out=process.argv[3]||'../work/marker.y4m';
const p=readFileSync('public/markers/'+id+'.patt','utf8').trim().split(/\s+/).map(Number);
const w=640,h=480,frames=90,parts=[Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420jpeg\n')];
for(let i=0;i<frames;i++){
  const y=Buffer.alloc(w*h,215),uv=Buffer.alloc(w*h/2,128);
  const size=192,x0=224+(i>30?32:0),y0=144;
  for(let yy=0;yy<size;yy++)for(let xx=0;xx<size;xx++){
    const inside=xx>=48&&xx<144&&yy>=48&&yy<144;
    const v=inside?p[Math.floor((yy-48)/6)*16+Math.floor((xx-48)/6)]:0;
    y[(y0+yy)*w+x0+xx]=v?235:16;
  }
  parts.push(Buffer.from('FRAME\n'),y,uv);
}
writeFileSync(out,Buffer.concat(parts));
