import test from 'node:test';
import assert from 'node:assert/strict';
import {Scanner,fitFrame,markerAnchor} from '../src/scanner.js';
import {StableTarget,Session,coverAnchor} from '../src/session.js';

const tag={id:'CT001',symbolIds:['wash','iron']};
const item=(id=tag.id)=>({tag:{...tag,id},anchor:{x:.5,y:.5}});
test('letterboxed landscape/portrait frames map AR positions back to camera coordinates',()=>{
  const landscape=fitFrame(640,480);
  const portrait=fitFrame(720,1280);
  assert.deepEqual(landscape,{x:0,y:80,width:640,height:480});
  assert.deepEqual(portrait,{x:140,y:0,width:360,height:640});
  assert.deepEqual(markerAnchor([160,200],landscape),{x:.25,y:.25});
  assert.deepEqual(markerAnchor([230,160],portrait),{x:.25,y:.25});
  assert.equal(markerAnchor([130,160],portrait),null);
  assert.equal(markerAnchor([Infinity,160],portrait),null);
  assert.equal(fitFrame(0,480),null);
  assert.deepEqual(coverAnchor({x:.5,y:.5},portrait.width,portrait.height,portrait.width,portrait.height),{x:.5,y:.5});
});
test('target stability requires unique observations without a long frame gap',()=>{
  const target=new StableTarget(300,{minSamples:3,maxGap:450});
  for(const time of [0,0,0,300])assert.equal(target.update([item()],time).stable,false);
  assert.equal(target.update([item()],350).stable,true);
  assert.equal(target.update([item()],900).stable,false);
  assert.equal(target.update([item('CT002'),item()],1000).tag.id,'CT001');
  assert.equal(target.update([],1050),null);
  assert.equal(target.update([item()],1100).stable,false);
});
test('scanner does not count repeated video frames; lock snapshot has exact detection crop',()=>{
  const video={readyState:2,videoWidth:720,videoHeight:1280,paused:false};
  const events=[],draws=[];
  const scanner=new Scanner(video,[tag],candidate=>events.push(candidate),error=>{throw error});
  scanner.frameCanvas={width:640,height:640};
  scanner.frameCtx={fillRect(){},drawImage(...args){draws.push(args)}};
  scanner.context={update(){scanner.visible.set(tag.id,{...item(),confidence:.95,area:10000});return true}};
  scanner.lastScanAt=-Infinity;scanner.lastMediaTime=NaN;
  scanner.processFrame(0,1);
  scanner.processFrame(350,1);
  assert.equal(events.length,1);
  scanner.processFrame(350,2);
  assert.equal(events.at(-1).stable,false);
  scanner.pendingLock={requestedAt:351,callback(candidate){
    assert.equal(candidate.stable,true);
    const targetCanvas={getContext(){return {drawImage(...args){draws.push(args)}}}};
    assert.deepEqual(scanner.snapshot(targetCanvas),{width:360,height:640});
    assert.strictEqual(draws.at(-1)[0],scanner.frameCanvas);
    assert.deepEqual(draws.at(-1).slice(1),[140,0,360,640,0,0,360,640]);
  }};
  scanner.processFrame(410,3);
  assert.equal(scanner.pendingLock,null);
  assert.equal(scanner.snapshot({}),null);
});
test('watchdog clears stale target and invalid lock frames cannot become locked',()=>{
  const events=[];
  const scanner=new Scanner({},[tag],candidate=>events.push(candidate),error=>{throw error});
  scanner.target.update([item()],0);scanner.lastFrameAt=performance.now()-500;
  scanner.checkFrame();scanner.checkFrame();
  assert.deepEqual(events,[null]);assert.equal(scanner.target.samples,0);
  for(const frame of [{width:0,height:480},{width:640,height:NaN},{}]){
    const state=new Session();state.start();state.detect({...item(),stable:true});state.beginLock();
    assert.equal(state.finishLock({...item(),stable:true},frame),false);
    assert.equal(state.state,'SEARCHING');
  }
});
