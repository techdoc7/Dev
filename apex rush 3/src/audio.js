// A pitched combustion pulse, intake noise and a filtered rush of air.
export function audioEngine() {
  let context,master,motor,harmonic,lowpass,wind,shift,engine;
  let muted=false;
  function start(){
    if(!window.AudioContext)return;
    if(context){if(context.state==='suspended')context.resume();return;}
    context=new AudioContext();
    const destination=context.destination;
    function gain(out,v) {const g=context.createGain();g.gain.value=v;g.connect(out);return g;}
    function osc(out,wave) {const o=context.createOscillator();o.type=wave;o.connect(out);o.start();return o;}
    master=gain(destination,0);engine=gain(master,.1);
    lowpass=context.createBiquadFilter();lowpass.type='lowpass';lowpass.Q.value=1;lowpass.connect(engine);
    motor=osc(lowpass,'sawtooth');harmonic=osc(gain(lowpass,.65),'triangle');
    const data=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
    const channel=data.getChannelData(0);
    for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
    const src=context.createBufferSource();src.buffer=data;src.loop=true;
    wind=gain(master,0);shift=context.createBiquadFilter();shift.type='bandpass';shift.Q.value=.45;shift.connect(wind);src.connect(shift);src.start();
  }
  function update(car,paused){
    if(!context)return;
    const t=context.currentTime;
    const set=(p,v)=>p.setTargetAtTime(v,t,.045);
    set(master.gain,muted||paused||car.finished||!car.time?0:.33);
    const freq=33+car.rpm*100+car.velocity*.64;
    set(motor.frequency,freq); set(harmonic.frequency,freq*2.012);
    set(engine.gain,car.air?.096:.23);set(lowpass.frequency,180+car.rpm*650);
    set(shift.frequency,car.collision>0?200:460+car.velocity*6);
    set(wind.gain,car.collision*.95+car.land*.38+car.velocity*.0016+(car.boosting?.15:0));
  }
  return {start,update,toggle(){muted=!muted;return muted;}};
}
