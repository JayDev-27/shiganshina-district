import { spawnSync } from 'node:child_process'

// This function executes inside the capture browser. Save the game's actual
// bell, steam, impact and footstep calls against film time. Frame generation
// can be much slower than real time, so render their envelopes offline.
export function recordBreach(fps) {
  const audio = window.world.w.hunt.audio
  const events = new Map()
  const methods = { voice: audio.voice, noise: audio.noise }
  window.audioFrame = 0
  for (const [key, fn] of Object.entries(methods))
    audio[key] = function (...args) {
      if (this.ctx && (key !== 'noise' || args[3] > 0)) {
        const frame = window.audioFrame
        if (!events.has(frame)) events.set(frame, [])
        events.get(frame).push([key, args])
      }
      return fn.apply(this, args)
    }
  window.breachTrack = async (frames) => {
    Object.assign(audio, methods)
    const rate = 48000
    const ctx = new OfflineAudioContext(1, Math.ceil(((frames + 1) / fps) * rate), rate)
    const bus = { ctx, master: ctx.createGain(), buffer: audio.buffer, enabled: true }
    bus.master.gain.value = 0.72
    bus.master.connect(ctx.destination)
    const cues = [...events].map(([frame, list]) => [ctx.suspend(frame / fps), list])
    const output = ctx.startRendering()
    for (const [time, list] of cues) {
      await time
      for (const [name, args] of list) methods[name].apply(bus, args)
      await ctx.resume()
    }
    const data = new Uint8Array((await output).getChannelData(0).buffer)
    let text = ''
    for (let i = 0; i < data.length; i += 20480) text += String.fromCharCode(...data.subarray(i, i + 20480))
    return btoa(text)
  }
}
export function makeClips(durations, fps, track) {
  const seconds = (i) => Math.round(durations[i] * fps) / fps
  function clip(i, name, pcm) {
    const start = durations.slice(0, i).reduce((sum, _, j) => sum + seconds(j), 0)
    const length = seconds(i)
    const fade = 'afade=t=in:d=0.09,afade=t=out:st=' + (length - 0.51) + ':d=0.5'
    const mix = pcm
      ? [
          '-f',
          'f32le',
          '-ar',
          '48000',
          '-ac',
          '1',
          '-i',
          'pipe:0',
          '-filter_complex',
          '[0:a]volume=0.44[m];[m][1:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.94,' +
            fade +
            '[a]',
          '-map',
          '0:v:0',
          '-map',
          '[a]',
        ]
      : ['-af', fade]
    const r = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-ss',
        String(start),
        '-i',
        'release/Hunt.mp4',
        ...mix,
        '-t',
        String(length),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '15',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        'release/' + name + '.mp4',
      ],
      { input: pcm },
    )
    if (r.status !== 0) throw new Error(r.error?.message || r.stderr.toString())
  }
  clip(6, 'Breach', track)
  clip(10, 'Colossus')
}
