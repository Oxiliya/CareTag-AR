import './style.css';
import {loadData} from './data.js';
import {guideDisplayText} from './guide-data.js';
import {Session,frameAnchor} from './session.js';
import {Scanner,scanPhoto} from './scanner.js';

const $=id=>document.getElementById(id);
const session=new Session();
const activeStates=new Set(['SEARCHING','DETECTED','LOCKING']);
let data,dataAbort,scanner,epoch=0,message='',lockFeedback='',ready=false,paused=false,drag;
let dotCount=0;

const show=(id,value)=>{if($(id).hidden===value)$(id).hidden=!value};
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
const disable=(id,value)=>{if($(id).disabled!==value)$(id).disabled=value};
const focus=id=>{if(!document.hidden)$(id).focus({preventScroll:true})};

function clearFrame(){
  const frame=$('frozen');
  frame.width=0;frame.height=0;
}
function dispose(){
  epoch++;dataAbort?.abort();dataAbort=null;scanner?.stop();scanner=null;ready=false;drag=null;
}
function errorMessage(error){
  if(!window.isSecureContext)return 'Kamera memerlukan koneksi HTTPS atau localhost. Untuk membuka CareTag dari ponsel, gunakan alamat HTTPS, bukan alamat IP komputer melalui HTTP biasa.';
  if(!navigator.mediaDevices?.getUserMedia)return 'Browser ini belum menyediakan akses kamera. Buka alamat CareTag di Chrome atau browser modern yang mendukung kamera, lalu coba lagi.';
  switch(error?.name){
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser, lalu coba lagi.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'Tidak ditemukan kamera yang dapat digunakan. Pastikan perangkat memiliki kamera dan izinnya tersedia.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Kamera tidak dapat digunakan. Tutup aplikasi atau tab lain yang memakai kamera, lalu coba lagi.';
    case 'OverconstrainedError':
      return 'Pengaturan kamera tidak didukung perangkat ini. Periksa kamera yang tersedia dan coba lagi.';
    case 'SecurityError':
      return 'Akses kamera diblokir oleh browser atau pengaturan perangkat. Periksa izin kamera untuk situs ini.';
    case 'AbortError':
      return 'Kamera berhenti sebelum pemindaian dimulai. Coba lagi.';
    default:
      return error?.message||'Kamera atau data gagal disiapkan. Coba lagi.';
  }
}
function fail(error){
  dispose();clearFrame();session.error();
  paused=false;lockFeedback='';message=errorMessage(error);
  render();focus('searchTitle');
}
function mapAnchor(anchor,width,height){
  const box=$('camera'),w=box.clientWidth,h=box.clientHeight;
  if(!anchor||!(width>0&&height>0&&w>0&&h>0))return null;
  const mapped=frameAnchor(anchor,width,height,w,h,session.source==='photo'?'contain':'cover');
  return Number.isFinite(mapped.x)&&Number.isFinite(mapped.y)?{...mapped,w,h}:null;
}
function isVisibleCandidate(candidate){
  if(!candidate)return false;
  const video=$('video');
  const a=mapAnchor(candidate.anchor,video.videoWidth,video.videoHeight);
  return !!a&&a.x>=0&&a.x<=1&&a.y>=0&&a.y<=1;
}
function updateTracking(candidate){
  if(!activeStates.has(session.state))return;
  const wasReady=ready;ready=true;
  if(session.state==='LOCKING')return;
  const old=session.candidate,oldState=session.state,oldMessage=message,focused=document.activeElement;
  const visible=isVisibleCandidate(candidate)?candidate:null;
  session.detect(visible);
  if(visible){
    message='';
  }else if(candidate){
    message='Geser kamera agar marker berada di dalam bingkai pemindaian.';
  }else if(old){
    message='Marker di luar jangkauan. Arahkan kamera kembali.';
  }
  if(!wasReady||oldState!==session.state||old?.tag.id!==visible?.tag.id||old?.stable!==visible?.stable||oldMessage!==message){
    render();
    // Move focus only when the formerly focused control or heading was hidden.
    if(oldState==='DETECTED'&&session.state==='SEARCHING'&&$('detectedPanel').contains(focused))focus('searchTitle');
    if(oldState==='SEARCHING'&&session.state==='DETECTED'&&$('searchPanel').contains(focused))focus('detectedTitle');
  }else if(session.state==='DETECTED'){
    setAnchor(visible.anchor,$('video').videoWidth,$('video').videoHeight);
  }
}
async function loadCatalog(signal){
  if(data)return data;
  const loaded=await loadData({signal});
  if(!signal.aborted)data=loaded;
  return loaded;
}
function choosePhoto(){
  // Stop the camera before opening the native picker, including on browsers
  // that keep the page visible while a file is being selected.
  if(activeStates.has(session.state))pause();
  $('photoInput').click();
}
async function openPhoto(file){
  dispose();clearFrame();session.start('photo');message='';lockFeedback='';paused=false;
  render();focus('photoTitle');
  const id=epoch;
  dataAbort=new AbortController();
  const {signal}=dataAbort;
  try{
    const catalog=await loadCatalog(signal);
    if(id!==epoch)return;
    const result=await scanPhoto(file,catalog.tags,signal);
    if(id!==epoch)return;
    const frame=$('frozen');
    frame.width=result.canvas.width;
    frame.height=result.canvas.height;
    const context=frame.getContext('2d');
    if(!context)throw Error('Foto tidak bisa ditampilkan di browser ini.');
    context.drawImage(result.canvas,0,0);
    session.finishPhoto(result,{width:frame.width,height:frame.height});
    render();focus('title');
  }catch(error){
    if(id!==epoch)return;
    clearFrame();session.error();
    message=error.message||'Foto belum bisa dibaca. Coba pilih foto lain.';
    render();focus('photoTitle');
  }finally{
    if(id===epoch)dataAbort=null;
  }
}
async function start(){
  if(activeStates.has(session.state))return;
  dispose();clearFrame();session.start();message='';lockFeedback='';paused=false;
  render();focus('searchTitle');
  const id=epoch;
  try{
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Akses kamera tidak tersedia.');
    dataAbort=new AbortController();
    await loadCatalog(dataAbort.signal);
    if(id!==epoch)return;
    dataAbort=null;
    const active=new Scanner($('video'),data.tags,candidate=>{
      if(id===epoch)updateTracking(candidate);
    },error=>{if(id===epoch)fail(error)});
    scanner=active;
    await active.start();
  }catch(error){if(id===epoch)fail(error)}
}
function home(restoreFocus=true){
  dispose();clearFrame();message='';lockFeedback='';paused=false;session.home();
  render();if(restoreFocus)focus(session.source==='photo'?'choosePhoto':'start');
}
function pause(){
  if(!activeStates.has(session.state))return;
  dispose();clearFrame();session.error();
  paused=true;lockFeedback='';message='Lanjutkan dengan kamera atau pilih foto kartu CareTag dari galeri.';
  render();
}
function lock(){
  if(!scanner||!isVisibleCandidate(session.candidate)||!session.beginLock())return;
  const active=scanner,id=epoch;lockFeedback='';render();
  active.requestCapture(candidate=>{
    if(id!==epoch||session.state!=='LOCKING')return;
    const match=candidate?.stable&&candidate.tag.id===session.candidate?.tag.id&&isVisibleCandidate(candidate);
    const frame=match?active.snapshot($('frozen')):null;
    if(session.finishLock(candidate,frame)){
      dispose();message='';render();focus('title');
    }else{
      clearFrame();message='';
      lockFeedback='CareTag belum berhasil dikunci. Arahkan kembali dan pastikan marker tetap terlihat, lalu coba lagi.';
      render();focus('searchTitle');
    }
  });
}
function setAnchor(anchor,width,height){
  const a=mapAnchor(anchor,width,height);
  if(!a)return;
  // Raise the visual above the marker, clamping using the actual card dimensions.
  // This keeps the whole symbol and long category labels inside narrow viewports.
  const floating=$('floating'),padding=8;
  const halfW=Math.min(a.w/2,floating.offsetWidth/2+padding),halfH=Math.min(a.h/2,floating.offsetHeight/2+padding);
  const x=Math.max(halfW,Math.min(a.w-halfW,a.x*a.w));
  const y=Math.max(halfH,Math.min(a.h-halfH,(a.y-.18)*a.h));
  const left=(x/a.w*100).toFixed(2)+'%',top=(y/a.h*100).toFixed(2)+'%';
  if(floating.style.left!==left)floating.style.left=left;
  if(floating.style.top!==top)floating.style.top=top;
}
function renderDots(length,index){
  const dots=$('dots');
  if(dotCount!==length){
    dots.replaceChildren(...Array.from({length},()=>document.createElement('span')));
    dotCount=length;
  }
  for(let i=0;i<dots.children.length;i++)dots.children[i].classList.toggle('active',i===index);
}
function render(){
  const state=session.state,locked=state==='LOCKED',live=activeStates.has(state);
  const candidate=locked?session.locked:session.candidate;
  const hasPreview=!!candidate&&(locked||candidate.stable)&&state!=='ERROR';
  show('home',state==='HOME');show('scanner',state!=='HOME');
  if(state==='HOME')return;
  const photo=session.source==='photo';
  const readingPhoto=photo&&!locked;
  show('scannerGallery',!photo);
  show('photoPanel',readingPhoto);show('camera',!readingPhoto);
  $('camera').classList.toggle('photo',photo);
  show('searchPanel',!photo&&(state==='SEARCHING'||state==='ERROR'));
  show('detectedPanel',state==='DETECTED'||state==='LOCKING');show('resultPanel',locked);
  if(readingPhoto){
    const failed=state==='ERROR';
    text('photoTitle',failed?'Foto belum bisa dipindai':'Sedang membaca foto…');
    text('photoMessage',failed?message:'Mencari pola CareTag pada foto yang dipilih.');
    show('photoRetry',failed);
    return;
  }
  show('video',live);show('frozen',locked);show('floating',hasPreview);
  show('reticle',state==='SEARCHING'&&ready);show('cameraPlaceholder',state==='ERROR'||(live&&!ready));
  $('camera').classList.toggle('live',live);$('camera').classList.toggle('inactive',state==='ERROR');
  const status={SEARCHING:ready?(candidate?'Menstabilkan marker…':'Mencari CareTag…'):'Menyiapkan kamera…',DETECTED:'CareTag terdeteksi',LOCKING:'Mengunci CareTag…',LOCKED:'CareTag terkunci',ERROR:paused?'Pemindaian dijeda':'Kamera atau data bermasalah'}[state];
  text('status',photo?'CareTag terbaca':status);
  show('statusGlyph',!locked);show('statusLock',locked);
  text('statusGlyph',state==='ERROR'?'!':state==='DETECTED'?'✓':'●');
  text('cameraMode',photo?'Foto dari galeri':locked?'Gambar terkunci':state==='ERROR'?'Kamera tidak aktif':ready?'Kamera aktif':'Menyiapkan kamera');
  text('cameraPrompt',state==='ERROR'?'Kamera tidak aktif':'Izinkan kamera jika diminta');
  text('tagId',hasPreview?candidate.tag.id:'—');
  text('searchChip',state==='ERROR'?(paused?'Pemindaian dijeda':'Akses kamera / data'):'Pemindaian');
  $('searchChip').classList.toggle('error',state==='ERROR'&&!paused);
  text('searchTitle',state==='ERROR'?(paused?'Pemindaian dijeda':'Tidak dapat memulai pemindaian'):ready?'Mencari CareTag…':'Menyiapkan pemindaian…');
  const searchGuide=ready?(candidate?'Marker terlihat. Tahan kamera tetap stabil sejenak.':'Arahkan kamera ke marker CareTag terdaftar. Pastikan cahaya cukup, tidak silau, dan marker terlihat utuh di dalam bingkai.'):'Jika diminta, pilih Izinkan agar kamera dapat digunakan. Menyiapkan data dan pemindai CareTag.';
  text('searchText',message||lockFeedback||searchGuide);
  show('retry',state==='ERROR');text('retry',paused?'Lanjutkan pindai':'Coba lagi');
  disable('lock',state!=='DETECTED'||$('video').readyState<2);text('lockLabel',state==='LOCKING'?'Sedang mengunci…':'Kunci CareTag');
  if(!hasPreview)return;
  const tag=candidate.tag,symbol=data.symbols.get(tag.symbolIds[locked?session.index:0]),category=data.categories.get(symbol.category);
  const url='/catalog/'+symbol.svgPath;
  if($('symbol').getAttribute('src')!==url)$('symbol').src=url;
  const title=guideDisplayText(symbol.title);
  if($('symbol').alt!==title)$('symbol').alt=title;
  text('floatCategory',category);
  const frame=locked?candidate.frame:{width:$('video').videoWidth,height:$('video').videoHeight};
  setAnchor(candidate.anchor,frame.width,frame.height);
  if(!locked){
    text('detectedTitle',tag.id+' · '+tag.name);text('detectedCount',tag.symbolIds.length+' petunjuk');
    text('lockHint',lockFeedback);show('lockHint',!!lockFeedback);
    return;
  }
  const count=tag.symbolIds.length,index=session.index;
  text('rescanLabel',photo?'Pilih foto lain':'Pindai ulang');
  text('category',category);text('count',(index+1)+' / '+count);
  text('slidePosition','Petunjuk '+(index+1)+' dari '+count+'. '+category+'. ');
  text('title',title);text('meaning',guideDisplayText(symbol.meaning));
  show('navigation',count>1);show('swipeHint',count>1);
  const focused=document.activeElement;
  disable('prev',index===0);disable('next',index===count-1);
  // At an endpoint the disabled arrow cannot receive focus; keep keyboard navigation accessible.
  if(count>1&&index===0&&focused===$('prev'))focus('next');
  if(count>1&&index===count-1&&focused===$('next'))focus('prev');
  renderDots(count,index);
}
function move(dir){
  if(session.state!=='LOCKED')return;
  const old=session.index;session.move(dir);
  if(session.index!==old)render();
}
for(const id of ['start','retry'])$(id).addEventListener('click',start);
for(const id of ['choosePhoto','scannerPhoto','photoRetry'])$(id).addEventListener('click',choosePhoto);
$('rescan').addEventListener('click',()=>session.source==='photo'?choosePhoto():start());
$('photoInput').addEventListener('change',event=>{
  const input=event.currentTarget;
  const file=input.files[0];
  input.value='';
  if(file)openPhoto(file);
});
$('back').addEventListener('click',()=>home());$('lock').addEventListener('click',lock);
$('prev').addEventListener('click',()=>move(-1));$('next').addEventListener('click',()=>move(1));
$('resultPanel').addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}
});
$('swipe').addEventListener('pointerdown',e=>{
  if(session.state!=='LOCKED'||!e.isPrimary||e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
});
$('swipe').addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag=null;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);
});
function cancelSwipe(e){if(drag?.id===e.pointerId)drag=null}
$('swipe').addEventListener('pointercancel',cancelSwipe);
$('swipe').addEventListener('lostpointercapture',cancelSwipe);
window.addEventListener('resize',()=>{
  const focused=document.activeElement,losesFocus=session.state==='DETECTED'&&!isVisibleCandidate(session.candidate)&&$('detectedPanel').contains(focused);
  if(session.state==='DETECTED'&&!isVisibleCandidate(session.candidate)){
    session.detect(null);message='Geser kamera agar marker berada di dalam bingkai pemindaian.';
  }
  render();if(losesFocus)focus('searchTitle');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',()=>home(false));
render();
