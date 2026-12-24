import { useEffect, useState } from "react"

/** m17_3: a beep every second while `ringing`. Browsers only allow sound after a click, so `toggle` is a click handler. */
export function useAlarm(ringing: boolean) {
  const [ctx, setCtx] = useState<AudioContext>()
  useEffect(() => () => void ctx?.close(), [ctx])
  useEffect(() => {
    if (!ctx || !ringing) return
    // One second of sound in a loop, not a timer: browsers slow the timers of a hidden tab.
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, rate, rate)
    const wave = buffer.getChannelData(0)
    for (let i = 0; i < rate * 0.4; i++) wave[i] = 0.4 * Math.sin((2 * Math.PI * 880 * i) / rate)
    const beep = ctx.createBufferSource()
    beep.buffer = buffer
    beep.loop = true
    beep.connect(ctx.destination)
    beep.start()
    return () => beep.stop()
  }, [ctx, ringing])
  return { on: ctx !== undefined, toggle: () => setCtx(ctx ? undefined : new AudioContext()) }
}
