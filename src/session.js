export class Session {
  state='HOME'; source='camera'; candidate=null; locked=null; index=0;
  start(source='camera'){
    this.clear();
    this.source=source;
    this.state=source==='photo'?'READING_PHOTO':'SEARCHING';
  }
  clear(){this.candidate=null;this.locked=null;this.index=0}
  home(){this.clear();this.state='HOME'}
  error(){this.clear();this.state='ERROR'}
  detect(candidate){if(!['SEARCHING','DETECTED'].includes(this.state))return;this.candidate=candidate;this.state=candidate?.stable?'DETECTED':'SEARCHING'}
  beginLock(){if(this.state!=='DETECTED'||!this.candidate?.stable)return false;this.state='LOCKING';return true}
  finishLock(candidate,frame){
    if(this.state!=='LOCKING')return false;
    if(!candidate?.stable||candidate.tag.id!==this.candidate?.tag.id||!frame||!Number.isFinite(frame.width)||frame.width<=0||!Number.isFinite(frame.height)||frame.height<=0){this.candidate=null;this.state='SEARCHING';return false}
    this.setResult(candidate,frame);return true
  }
  finishPhoto(candidate,frame){
    if(this.state==='READING_PHOTO')this.setResult(candidate,frame);
  }
  setResult({tag,anchor},frame){
    this.locked={tag,anchor:{...anchor},frame};
    this.candidate=null;this.index=0;this.state='LOCKED';
  }
  move(dir){if(this.state!=='LOCKED'||(dir!==1&&dir!==-1))return;this.index=Math.max(0,Math.min(this.locked.tag.symbolIds.length-1,this.index+dir))}
}
export class StableTarget {
  constructor(duration=300,{minSamples=2,maxGap=500}={}){Object.assign(this,{duration,minSamples,maxGap});this.reset()}
  reset(){this.id=null;this.since=0;this.last=null;this.samples=0}
  update(visible,now){
    const item=visible.find(v=>v.tag.id===this.id)??visible[0];
    if(!item){this.reset();return null}
    if(item.tag.id!==this.id||this.last===null||now-this.last>this.maxGap||now<this.last){this.id=item.tag.id;this.since=now;this.samples=0}
    if(this.last!==now||this.samples===0)this.samples++;
    this.last=now;
    return {...item,stable:this.samples>=this.minSamples&&now-this.since>=this.duration}
  }
}
export function frameAnchor(anchor,sourceWidth,sourceHeight,boxWidth,boxHeight,fit){
  const scale=(fit==='contain'?Math.min:Math.max)(boxWidth/sourceWidth,boxHeight/sourceHeight);
  return {x:((anchor.x*sourceWidth-sourceWidth/2)*scale+boxWidth/2)/boxWidth,y:((anchor.y*sourceHeight-sourceHeight/2)*scale+boxHeight/2)/boxHeight};
}
export {frameAnchor as coverAnchor};
