export class VehicleSound {
  private ctx?: AudioContext;
  private motor?: OscillatorNode;
  private motor2?: OscillatorNode;
  private lowpass?: BiquadFilterNode;
  private engine?: GainNode;
  private effects?: GainNode;
  private ambience?: GainNode;
  private noise?: AudioBuffer;
  private road?: GainNode;
  private windFilter?: BiquadFilterNode;

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    if (!window.AudioContext) return;
    const ctx = this.ctx = new AudioContext();
    const motor = this.motor = ctx.createOscillator();
    const motor2 = this.motor2 = ctx.createOscillator();
    this.engine = ctx.createGain();
    this.effects = ctx.createGain();
    this.ambience = ctx.createGain();
    this.road = ctx.createGain();
    this.noise = ctx.createBuffer(1,ctx.sampleRate * 2,ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const windFilter = this.windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 250;
    wind.connect(windFilter).connect(this.road).connect(this.ambience).connect(ctx.destination);
    this.road.gain.value = 0;
    wind.start();
    const filter = this.lowpass = ctx.createBiquadFilter();
    filter.frequency.value = 130;
    motor.type = 'sawtooth';
    motor2.type = 'triangle';
    this.engine.gain.value = 0;
    motor.connect(filter);
    motor2.connect(filter);
    filter.connect(this.engine).connect(ctx.destination);
    this.effects.connect(ctx.destination);
    motor.start();
    motor2.start();
    void ctx.resume();
  }

  update(speed: number, throttle: number, active: boolean, muted: boolean, engine: number, effects: number, ambience: number, vehicle: number, rain: number) {
    if (!this.ctx || !this.motor || !this.motor2 || !this.engine || !this.effects || !this.ambience || !this.road || !this.lowpass) return;
    const t = this.ctx.currentTime;
    const voice=[1,1.14,1.38,.90,.81,.77,1.85,.86,.71,.96][vehicle]??1;
    const freq = (27 + speed * 2.8 + throttle * 15)*voice;
    this.motor.type=vehicle===6?'sine':'sawtooth';
    this.motor.frequency.setTargetAtTime(freq, t, .095);
    this.motor2.frequency.setTargetAtTime(freq * .51, t, .11);
    this.lowpass.frequency.setTargetAtTime(110 + speed * 14 + throttle * 110, t, .11);
    this.engine.gain.setTargetAtTime(active && !muted ? engine * (.05 + throttle * .09) : 0, t, .12);
    this.effects.gain.value = muted ? 0 : effects;
    this.ambience.gain.value = muted ? 0 : ambience;
    this.windFilter?.frequency.setTargetAtTime(250+rain*1150+speed*9,t,.2);
    this.road.gain.setTargetAtTime(active ? .02 + Math.min(speed * .009,.14)+rain*.17 : 0, t,.15);
  }

  tone(frequency: number, duration: number, volume = .11, type: OscillatorType = 'sine', end = frequency) {
    if (!this.ctx || !this.effects) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(volume,t);
    gain.gain.exponentialRampToValueAtTime(.001,t+duration);
    osc.connect(gain).connect(this.effects);
    osc.start(t);
    osc.stop(t+duration);
  }

  impact(force: number, duration = .22, frequency = 350) {
    if (!this.ctx || !this.effects || !this.noise) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    source.buffer = this.noise;
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(Math.max(.01,Math.min(force / 6000,.38)),t);
    gain.gain.exponentialRampToValueAtTime(.001,t+duration);
    source.connect(filter).connect(gain).connect(this.effects);
    source.start(t);
    source.stop(t+duration);
  }
}
