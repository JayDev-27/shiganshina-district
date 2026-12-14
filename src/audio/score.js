// D minor ostinato. Keep time in the audio clock while frames vary.
export function score(audio) {
  let next = 0,
    i = 0
  const notes = [0, 3, 7, 5, 8, 7, 2, 0],
    bass = [0, -4, -2, -5],
    beat = 30 / 132
  return (intensity) => {
    if (!audio.ctx || !audio.enabled) return
    const now = audio.ctx.currentTime
    if (next < now) next = now
    while (next < now + 0.11) {
      const delay = next - now,
        root = 73.416 * 2 ** (bass[(i >> 3) % 4] / 12),
        melody = 293.66 * 2 ** (notes[i % 8] / 12)
      audio.voice(root * 2, root * 1.992, 0.025, 0.24, delay, 'triangle')
      if (!(i % 4)) {
        audio.voice(root, root, 0.067, 0.88, delay)
        audio.voice(125, 40, 0.103, 0.31, delay)
      }
      if (intensity || !(i % 2)) {
        audio.voice(melody, melody * 0.999, 0.016, 0.29, delay, 'triangle')
        audio.voice(melody * 1.503, melody * 1.5, 0.007, 0.39, delay + 0.016)
      }
      if (i % 16 === 0) audio.voice(melody * 2, melody * 2, 0.019, 1.41, delay)
      next += beat
      i++
    }
  }
}
