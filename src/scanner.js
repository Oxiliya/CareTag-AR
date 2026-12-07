import {StableTarget} from './session.js';

const scripts=new Map();
const SCAN_SIZE=640,SCAN_INTERVAL=1000/24,FRAME_GAP=450,FRAME_TIMEOUT=5000;
const abortError=()=>new DOMException('Sesi dihentikan','AbortError');
const assertActive=signal=>{if(signal.aborted)throw abortError()};

function script(path){
  if(!scripts.has(path))scripts.set(path,new Promise((resolve,reject)=>{
    const node=document.createElement('script');node.src=path;
    const timeout=setTimeout(()=>finish(Error('Waktu pemuatan pustaka AR habis.')),15000);
    function finish(error){
      clearTimeout(timeout);node.onload=node.onerror=null;
      if(error){scripts.delete(path);node.remove();reject(error)}else resolve();
    }
    node.onload=()=>finish();node.onerror=()=>finish(Error('Pustaka AR gagal dimuat.'));document.head.append(node);
  }));
  return scripts.get(path);
}
async function libraries(){
  await script('/vendor/aframe-v1.6.0.min.js');
  if(!window.AFRAME?.THREE)throw Error('A-Frame tidak tersedia.');
  window.THREE=window.AFRAME.THREE;
  await script('/vendor/ar-threex.js');
  if(!window.THREEx?.ArToolkitContext)throw Error('Pustaka pelacakan AR tidak tersedia.');
}
function stopStream(stream){stream?.getTracks().forEach(track=>track.stop())}
function disposeContext(context){
  if(context?.arController){try{context.dispose()}catch(error){console.warn('Pelacakan AR tidak dapat dibersihkan sepenuhnya.',error)}}
}
// Some browser permissions and the AR.js context constructor are not cancellable.
// Reject the local wait promptly; release a result arriving after cancellation.
function bounded(promise,signal,milliseconds,message,disposeLate=()=>{}){
  return new Promise((resolve,reject)=>{
    let settled=false;
    const timeout=setTimeout(()=>finish(Error(message)),milliseconds);
    function finish(error,value){
      if(settled){if(!error)disposeLate(value);return}
      settled=true;clearTimeout(timeout);signal.removeEventListener('abort',abort);
      error?reject(error):resolve(value);
    }
    function abort(){finish(abortError())}
    signal.addEventListener('abort',abort,{once:true});
    Promise.resolve(promise).then(value=>finish(null,value),error=>finish(error));
    if(signal.aborted)abort();
  });
}
function waitVideo(video,signal){
  return new Promise((resolve,reject)=>{
    let settled=false;
    const events=['loadeddata','canplay','playing','resize'],timeout=setTimeout(()=>finish(Error('Kamera tidak menghasilkan gambar.')),10000);
    function finish(error){
      if(settled)return;settled=true;
      clearTimeout(timeout);events.forEach(event=>video.removeEventListener(event,ready));video.removeEventListener('error',failed);signal.removeEventListener('abort',abort);
      error?reject(error):resolve();
    }
    function ready(){if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&!video.paused)finish()}
    function failed(){finish(Error('Gambar dari kamera tidak dapat diputar.'))}
    function abort(){finish(abortError())}
    events.forEach(event=>video.addEventListener(event,ready));video.addEventListener('error',failed);
    signal.addEventListener('abort',abort,{once:true});
    if(signal.aborted){abort();return}
    Promise.resolve(video.play()).then(ready,failed);ready();
  });
}
async function readRequired(path,signal,reader){
  const response=await fetch(path,{signal});
  if(!response.ok)throw Error('Aset pelacakan marker tidak tersedia.');
  return response[reader]();
}
async function trackingData(tags,signal){
  const [cameraData,...patterns]=await Promise.all([
    readRequired('/vendor/camera_para.dat',signal,'arrayBuffer'),
    ...tags.map(tag=>readRequired('/'+tag.markerFile,signal,'text'))
  ]);
  if(cameraData.byteLength<128||cameraData.byteLength>4096)throw Error('Parameter kamera tidak valid.');
  const header=new DataView(cameraData),calibrationWidth=header.getUint32(0),calibrationHeight=header.getUint32(4);
  if(calibrationWidth<16||calibrationWidth>4096||calibrationHeight<16||calibrationHeight>4096)throw Error('Parameter kamera tidak valid.');
  for(const pattern of patterns){
    const values=pattern.trim().split(/\s+/);
    if(values.length!==3072||values.some(value=>!/^\d{1,3}$/.test(value)||Number(value)>255))throw Error('Pola marker tidak valid.');
  }
  return {cameraData:new Uint8Array(cameraData),patterns};
}

async function loadTrackingAssets(tags,signal){
  if(!window.WebAssembly)throw Error('Browser ini belum mendukung pelacakan marker berbasis WebAssembly.');
  const [,assets]=await bounded(Promise.all([libraries(),trackingData(tags,signal)]),signal,20000,'Aset pemindaian gagal dimuat. Coba lagi.');
  assertActive(signal);
  return assets;
}

async function openTracker(assets,tags,signal,size){
  const context=new window.THREEx.ArToolkitContext({
    cameraParametersUrl:assets.cameraData,detectionMode:'mono',patternRatio:.5,
    maxDetectionRate:30,canvasWidth:size,canvasHeight:size
  });
  // AR.js queues the controller's load event after context.init returns.
  // A single photo can finish before that event, so wait before allowing disposal.
  const init=new Promise(resolve=>context.init(()=>{
    const controller=context.arController;
    function loaded(){
      controller.removeEventListener('load',loaded);
      resolve(context);
    }
    controller.addEventListener('load',loaded);
  }));
  await bounded(init,signal,15000,'Pelacakan marker gagal disiapkan.',disposeContext);
  try{
    const controller=context.arController,markerTags=new Map();
    assertActive(signal);
    for(const [index,tag] of tags.entries()){
      const markerId=await controller.loadMarker(assets.patterns[index]+'\n');
      assertActive(signal);
      if(!Number.isInteger(markerId)||markerId<0||markerTags.has(markerId))throw Error('Pola marker tidak dapat didaftarkan.');
      controller.trackPatternMarkerId(markerId,1);
      markerTags.set(markerId,tag);
    }
    return {context,markerTags};
  }catch(error){
    disposeContext(context);
    throw error;
  }
}

function readMarker(event,markerTags,frame){
  const marker=event.data?.marker,tag=markerTags.get(marker?.idPatt);
  if(!tag||!Number.isFinite(marker.cfPatt)||marker.cfPatt<.75)return null;
  const anchor=markerAnchor(marker.pos,frame);
  return anchor?{tag,anchor,confidence:marker.cfPatt,area:marker.area}:null;
}

// A square tracker accommodates portrait or landscape camera feeds without
// stretching the marker. Report anchors in the original camera image's coordinates.
export function fitFrame(width,height,size=SCAN_SIZE){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!Number.isInteger(size)||size<1)return null;
  const scale=Math.min(size/width,size/height);
  const w=Math.max(1,Math.min(size,Math.round(width*scale))),h=Math.max(1,Math.min(size,Math.round(height*scale)));
  return {x:Math.floor((size-w)/2),y:Math.floor((size-h)/2),width:w,height:h};
}
export function markerAnchor(position,frame){
  if(!frame||!Number.isFinite(position?.[0])||!Number.isFinite(position?.[1])||!frame.width||!frame.height)return null;
  const x=(position[0]-frame.x)/frame.width,y=(position[1]-frame.y)/frame.height;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)return null;
  return {x,y};
}

const PHOTO_SIZE=960;

async function decodePhoto(file,signal){
  const unsupported='Foto tidak dapat dibuka. Coba pilih gambar JPG, PNG, atau WebP.';
  if(!file?.size||(file.type&&!file.type.startsWith('image/')))throw Error(unsupported);
  const image=new Image();
  const url=URL.createObjectURL(file);
  try{
    const loaded=new Promise((resolve,reject)=>{
      image.onload=resolve;
      image.onerror=()=>reject(Error(unsupported));
      image.src=url;
    });
    await bounded(loaded,signal,20000,'Foto terlalu lama dibuka. Coba pilih gambar yang lebih kecil.');
    assertActive(signal);
    if(!image.naturalWidth||!image.naturalHeight)throw Error(unsupported);
    const scale=Math.min(1,PHOTO_SIZE/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw Error('Browser ini tidak dapat membaca gambar.');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
  }finally{
    image.onload=image.onerror=null;
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

// A still image needs a single detection. The live scanner's stability gate
// deliberately requires different video frames and is unnecessary here.
export async function scanPhoto(file,tags,signal){
  assertActive(signal);
  const canvas=await decodePhoto(file,signal);
  const assets=await loadTrackingAssets(tags,signal);
  assertActive(signal);
  const {context,markerTags}=await openTracker(assets,tags,signal,PHOTO_SIZE);
  const input=document.createElement('canvas');
  try{
    assertActive(signal);
    input.width=input.height=PHOTO_SIZE;
    const ctx=input.getContext('2d',{alpha:false});
    if(!ctx)throw Error('Browser ini tidak dapat membaca gambar.');
    // Keep a light border even if the selected image is a tightly cropped marker.
    const margin=12;
    const frame=fitFrame(canvas.width,canvas.height,PHOTO_SIZE-2*margin);
    frame.x+=margin;
    frame.y+=margin;
    ctx.fillStyle='white';
    ctx.fillRect(0,0,PHOTO_SIZE,PHOTO_SIZE);
    ctx.drawImage(canvas,frame.x,frame.y,frame.width,frame.height);
    const matches=[];
    const onMarker=event=>{
      const candidate=readMarker(event,markerTags,frame);
      if(candidate)matches.push(candidate);
    };
    const controller=context.arController;
    controller.addEventListener('getMarker',onMarker);
    try{
      context.update(input);
    }finally{
      controller.removeEventListener('getMarker',onMarker);
    }
    if(!matches.length)throw Error('CareTag belum terbaca. Pilih foto yang menampilkan seluruh pola kotak pada kartu.');
    if(matches.length>1)throw Error('Ada beberapa CareTag dalam foto. Potong foto hingga hanya satu kartu yang terlihat, lalu coba lagi.');
    const {tag,anchor}=matches[0];
    return {tag,anchor,canvas};
  }finally{
    disposeContext(context);
    input.width=input.height=0;
  }
}

export class Scanner {
  constructor(video,tags,onTarget,onError){
    Object.assign(this,{video,tags,onTarget,onError});
    this.target=new StableTarget(300,{minSamples:3,maxGap:FRAME_GAP});
    this.abort=new AbortController();
    this.cleanups=[];
  }
  async start(){
    const signal=this.abort.signal;
    try{
      if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Kamera memerlukan HTTPS atau localhost pada perangkat ini.');
      const assets=await loadTrackingAssets(this.tags,signal);
      assertActive(signal);
      const streamPromise=navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480}}});
      const stream=await bounded(streamPromise,signal,45000,'Waktu izin kamera habis. Izinkan kamera lalu coba lagi.',stopStream);
      if(signal.aborted){stopStream(stream);return}
      this.stream=stream;
      const trackEnded=()=>this.fail(Error('Kamera terputus. Coba lagi.'));
      const tracks=stream.getVideoTracks();
      if(!tracks.length||tracks.every(track=>track.readyState!=='live'))throw Error('Kamera tidak menyediakan video aktif.');
      tracks.forEach(track=>{
        track.addEventListener('ended',trackEnded,{once:true});
        this.cleanups.push(()=>track.removeEventListener('ended',trackEnded));
      });
      stream.addEventListener('inactive',trackEnded,{once:true});
      this.cleanups.push(()=>stream.removeEventListener('inactive',trackEnded));
      this.video.srcObject=stream;
      await waitVideo(this.video,signal);assertActive(signal);
      const {context,markerTags}=await openTracker(assets,this.tags,signal,SCAN_SIZE);
      if(signal.aborted){disposeContext(context);return}
      this.context=context;
      this.markerEvent=event=>{
        const item=readMarker(event,markerTags,this.frameRect);
        if(!item)return;
        const prev=this.visible.get(item.tag.id);
        if(!prev||item.confidence>prev.confidence||(item.confidence===prev.confidence&&item.area>prev.area))this.visible.set(item.tag.id,item);
      };
      context.arController.addEventListener('getMarker',this.markerEvent);
      this.frameCanvas=document.createElement('canvas');this.frameCanvas.width=this.frameCanvas.height=SCAN_SIZE;
      this.frameCtx=this.frameCanvas.getContext('2d',{alpha:false});
      if(!this.frameCtx)throw Error('Canvas kamera tidak tersedia.');
      this.lastFrameAt=performance.now();this.lastScanAt=-Infinity;this.lastMediaTime=NaN;
      this.watchdog=setInterval(()=>this.checkFrame(),250);
      this.scheduleFrame();
    }catch(error){
      if(signal.aborted)return;
      this.stop();throw error;
    }
  }
  scheduleFrame(){
    if(this.abort.signal.aborted)return;
    if(typeof this.video.requestVideoFrameCallback==='function'){
      this.usesVideoCallback=true;
      this.frameHandle=this.video.requestVideoFrameCallback((now,metadata)=>{
        this.processFrame(now,metadata?.mediaTime??this.video.currentTime);
        this.scheduleFrame();
      });
    }else{
      this.usesVideoCallback=false;
      this.frameHandle=requestAnimationFrame(now=>{
        this.processFrame(now,this.video.currentTime);
        this.scheduleFrame();
      });
    }
  }
  processFrame(now,mediaTime){
    if(this.abort.signal.aborted)return;
    if(this.video.readyState<2||!this.video.videoWidth||!this.video.videoHeight||this.video.paused||mediaTime===this.lastMediaTime)return;
    this.lastMediaTime=mediaTime;this.lastFrameAt=now;this.frameStale=false;
    // Process each decoded frame at most once, so a stalled frame cannot become stable.
    if(now-this.lastScanAt<SCAN_INTERVAL)return;
    this.lastScanAt=now;
    try{
      this.frameRect=fitFrame(this.video.videoWidth,this.video.videoHeight);
      const rect=this.frameRect;
      this.frameCtx.fillStyle='#aaa';this.frameCtx.fillRect(0,0,SCAN_SIZE,SCAN_SIZE);
      this.frameCtx.drawImage(this.video,rect.x,rect.y,rect.width,rect.height);
      this.visible=new Map();
      if(!this.context.update(this.frameCanvas))return;
      const visible=[...this.visible.values()].sort((a,b)=>b.confidence-a.confidence||b.area-a.area||a.tag.id.localeCompare(b.tag.id));
      const candidate=this.target.update(visible,now);
      this.onTarget(candidate);
      if(this.pendingLock&&now>=this.pendingLock.requestedAt){
        const {callback}=this.pendingLock;this.pendingLock=null;clearTimeout(this.captureTimeout);
        // Snapshot uses the identical frame passed to AR.js, not a later video frame.
        this.captureFrame=candidate?.stable?{canvas:this.frameCanvas,rect:{...rect}}:null;
        try{callback(candidate)}finally{this.captureFrame=null}
      }
    }catch(error){this.fail(error)}
  }
  checkFrame(){
    if(this.abort.signal.aborted)return;
    const gap=performance.now()-this.lastFrameAt;
    if(gap>=FRAME_TIMEOUT){this.fail(Error('Gambar kamera berhenti. Coba lagi untuk memulai pemindaian.'));return}
    if(gap>=FRAME_GAP&&!this.frameStale){
      this.frameStale=true;this.target.reset();this.onTarget(null);
    }
  }
  requestCapture(callback){
    if(this.abort.signal.aborted||!this.context||this.pendingLock){callback(null);return}
    this.pendingLock={callback,requestedAt:performance.now()};
    this.captureTimeout=setTimeout(()=>{
      if(this.pendingLock){const {callback}=this.pendingLock;this.pendingLock=null;callback(null)}
    },750);
  }
  snapshot(canvas){
    if(this.abort.signal.aborted||!this.captureFrame)return null;
    const {canvas:source,rect}=this.captureFrame;
    try{
      canvas.width=rect.width;canvas.height=rect.height;
      const ctx=canvas.getContext('2d');if(!ctx)return null;
      ctx.drawImage(source,rect.x,rect.y,rect.width,rect.height,0,0,rect.width,rect.height);
      return {width:rect.width,height:rect.height};
    }catch{return null}
  }
  fail(error){
    if(this.abort.signal.aborted)return;
    this.stop();this.onError(error);
  }
  releaseContext(){
    if(this.context?.arController&&this.markerEvent)this.context.arController.removeEventListener('getMarker',this.markerEvent);
    disposeContext(this.context);this.context=null;this.markerEvent=null;
  }
  stop(){
    if(this.abort.signal.aborted)return;
    this.abort.abort();
    if(this.usesVideoCallback)this.video.cancelVideoFrameCallback?.(this.frameHandle);
    else if(this.frameHandle!=null)cancelAnimationFrame(this.frameHandle);
    clearInterval(this.watchdog);clearTimeout(this.captureTimeout);this.pendingLock=null;
    this.cleanups.forEach(cleanup=>cleanup());this.cleanups=[];
    if(this.stream&&this.video.srcObject===this.stream){this.video.pause();this.video.srcObject=null}
    stopStream(this.stream);this.stream=null;
    this.releaseContext();
    if(this.frameCanvas){this.frameCanvas.width=0;this.frameCanvas.height=0}
    this.frameCanvas=this.frameCtx=this.captureFrame=null;this.target.reset();
  }
}
