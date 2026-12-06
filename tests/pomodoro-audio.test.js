import test from 'node:test';
import assert from 'node:assert/strict';
import {playPomodoroSound,unlockPomodoroAudio} from '../src/pomodoro-audio.js';

test('foco reproduz dois alarmes e pausas tocam um acorde curto e ascendente',async()=>{
 const instances=[];
 class MockAudioContext{
  state='suspended';
  currentTime=10;
  destination={};
  oscillators=[];
  async resume(){this.state='running';}
  createOscillator(){
   const oscillator={type:'',frequency:{value:0,setValueAtTime(value){this.value=value;}},startTimes:[],stopTimes:[],connect(){},start(time){this.startTimes.push(time);},stop(time){this.stopTimes.push(time);}};
   this.oscillators.push(oscillator);
   return oscillator;
  }
  createGain(){
   const gain={gain:{events:[],setValueAtTime(value,time){this.events.push({value,time});},exponentialRampToValueAtTime(value,time){this.events.push({value,time});}},connect(){}};
   return gain;
  }
  constructor(){instances.push(this);}
 }
 const originalWindow=globalThis.window;
 globalThis.window={AudioContext:MockAudioContext};
 try{
  await unlockPomodoroAudio();
  playPomodoroSound('focus');
  const context=instances[0],alarms=context.oscillators.slice();
  assert.equal(alarms.length,2);
  assert.deepEqual(alarms.map(tone=>tone.frequency.value),[880,880]);
  assert.ok(alarms[1].startTimes[0]>alarms[0].stopTimes[0]);

  playPomodoroSound('shortBreak');
  const chime=context.oscillators.slice(2);
  assert.deepEqual(chime.map(tone=>tone.frequency.value),[523.25,659.25,783.99]);
  assert.ok(chime[0].startTimes[0]<chime[1].startTimes[0]);
  assert.ok(chime[1].startTimes[0]<chime[2].startTimes[0]);
 }finally{
  if(originalWindow===undefined)delete globalThis.window;
  else globalThis.window=originalWindow;
 }
});
