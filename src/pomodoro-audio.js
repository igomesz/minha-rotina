let audioContext=null;

export async function unlockPomodoroAudio(){
 const AudioContextType=typeof window==='undefined'?null:window.AudioContext||window.webkitAudioContext;
 if(!AudioContextType)return;
 try{
  audioContext=audioContext||new AudioContextType();
  if(audioContext.state==='suspended')await audioContext.resume();
 }catch(error){
  console.warn('Não foi possível preparar o alerta sonoro do Pomodoro.',error);
 }
}

export function playPomodoroSound(mode='focus'){
 if(!audioContext)return;
 try{
  if(audioContext.state==='suspended'){
   void audioContext.resume().then(()=>playPomodoroSound(mode)).catch(error=>console.warn('Não foi possível reproduzir o alerta sonoro do Pomodoro.',error));
   return;
  }
  if(audioContext.state!=='running')return;
  const focus=mode==='focus',tones=focus
   ?[{frequency:880,offset:0,duration:.26,volume:.18},{frequency:880,offset:.42,duration:.26,volume:.18}]
   :[{frequency:523.25,offset:0,duration:.2,volume:.08},{frequency:659.25,offset:.15,duration:.24,volume:.08},{frequency:783.99,offset:.3,duration:.4,volume:.08}];
  for(const tone of tones){
   const start=audioContext.currentTime+tone.offset,oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
   oscillator.type='sine';
   oscillator.frequency.setValueAtTime(tone.frequency,start);
   gain.gain.setValueAtTime(.0001,start);
   gain.gain.exponentialRampToValueAtTime(tone.volume,start+.025);
   gain.gain.exponentialRampToValueAtTime(.0001,start+tone.duration);
   oscillator.connect(gain);
   gain.connect(audioContext.destination);
   oscillator.start(start);
   oscillator.stop(start+tone.duration+.01);
  }
 }catch(error){
  console.warn('Não foi possível reproduzir o alerta sonoro do Pomodoro.',error);
 }
}
