// All voices come from a noise buffer and oscillator envelopes.
export class Ambience {
  level = 0.43
  enabled = true
  create() {
    if (this.ctx) return this.ctx.resume()
    const a = (this.ctx = new AudioContext()),
      master = (this.master = a.createGain())
    this.volume(this.level)
    master.connect(a.destination)
    const b = (this.buffer = a.createBuffer(1, a.sampleRate * 5, a.sampleRate)),
      data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.wind = this.noise('lowpass', 360, 0.119)
    this.spray = this.noise('bandpass', 3250, 0.0001)
    this.ripple = this.noise('bandpass', 762, 0.0001)
    this.nextDrop = 0
    this.crowd = this.noise('bandpass', 510, 0.019)
    this.crackle = this.noise('highpass', 1850, 0.0001)
    this.nextBird = 2
    this.nextBell = 51
    this.nextBoom = 31
    a.resume()
  }
  volume(v) {
    this.level = v
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? v : 0, this.ctx.currentTime, 0.045)
  }
  noise(type, hz, volume, duration = 0) {
    const a = this.ctx,
      source = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      gain = a.createGain()
    source.buffer = this.buffer
    source.loop = true
    filter.type = type
    filter.frequency.value = hz
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(this.master)
    source.start(0, Math.random() * 3)
    if (duration) {
      gain.gain.exponentialRampToValueAtTime(0.00001, a.currentTime + duration)
      source.stop(a.currentTime + duration + 0.04)
    }
    return gain.gain
  }
  voice(f, end, amp, duration, delay = 0, wave = 'sine') {
    if (!this.ctx || !this.enabled) return
    const a = this.ctx,
      time = a.currentTime + delay,
      osc = a.createOscillator(),
      gain = a.createGain()
    osc.type = wave
    osc.frequency.setValueAtTime(f, time)
    osc.frequency.exponentialRampToValueAtTime(end, time + duration)
    gain.gain.setValueAtTime(0.00001, time)
    gain.gain.linearRampToValueAtTime(amp, time + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.00001, time + duration)
    osc.connect(gain).connect(this.master)
    osc.start(time)
    osc.stop(time + duration + 0.025)
  }
  bell(volume = 0.16) {
    ;[1, 2.01, 2.73, 3.9, 5.43, 6.9].forEach((f, i) =>
      this.voice(246 * f, 245 * f, volume / (1 + i), 5.8 - i * 0.6),
    )
  }
  step(paved) {
    if (!this.ctx || !this.enabled) return
    this.noise('lowpass', paved ? 1750 : 805, paved ? 0.28 : 0.39, paved ? 0.102 : 0.2)
    this.voice(paved ? 187 : 117, 49, 0.083, 0.127)
  }
  boom() {
    if (!this.ctx) return
    this.noise('lowpass', 211, 0.91, 3.2)
    this.voice(108, 24, 0.32, 2.5)
  }
  update(t, pos, breach) {
    if (!this.ctx || !this.enabled) return
    const now = this.ctx.currentTime
    this.wind.setTargetAtTime(
      0.12 + Math.sin(0.67 * t) * 0.039 + Math.min(0.3, Math.max(0, pos.y) * 0.004),
      now,
      0.32,
    )
    this.crowd.setTargetAtTime(
      0.035 * Math.exp(-pos.length() / 53) * (0.8 + Math.sin(t * 4) * 0.15),
      now,
      0.25,
    )
    const fountain = Math.exp(-Math.hypot(pos.x, pos.y - 1, pos.z) / 6.5)
    const canal = Math.exp(-Math.hypot(pos.x + 32, pos.y, Math.max(-130 - pos.z, 0, pos.z - 78)) / 5.1)
    this.spray.setTargetAtTime(0.117 * fountain * (0.87 + 0.12 * Math.sin(t * 4.9)), now, 0.16)
    this.ripple.setTargetAtTime(
      (0.053 * canal + 0.073 * fountain) * (0.86 + 0.11 * Math.sin(t * 2.6)),
      now,
      0.18,
    )
    if (t > this.nextDrop) {
      this.nextDrop = t + 0.028 + Math.random() * 0.14
      const level = 0.015 * fountain + 0.011 * canal
      if (level > 0.001) {
        const pitch = 520 + Math.random() * 1130
        this.voice(pitch, pitch * 1.56, level, 0.057 + Math.random() * 0.042)
      }
    }
    this.crackle.setTargetAtTime(
      breach ? 0.059 * Math.exp(-Math.hypot(pos.x, pos.z - 143) * 0.034) : 0,
      now,
      0.2,
    )
    if (t > this.nextBird) {
      this.nextBird = t + 4 + Math.random() * 9
      for (let i = 0; i < 4; i++) this.voice(2100 + Math.random() * 580, 3300, 0.016, 0.181, i * 0.168)
    }
    if (t > this.nextBell) {
      this.bell(0.016)
      this.nextBell = t + 72
    }
    if (t > this.nextBoom) {
      if (breach) this.boom()
      else this.voice(76, 29, 0.067, 2)
      this.nextBoom = t + (breach ? 10 : 51)
    }
  }
}
