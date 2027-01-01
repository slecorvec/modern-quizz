import type { TrackView } from '../../../shared/messages.ts'

/** A file longer than this is a whole song: its excerpt does not start at the beginning. */
const wholeSong = 60

const until = (audio: HTMLAudioElement, event: 'canplaythrough' | 'seeked') =>
  new Promise<void>((resolve, reject) => {
    setTimeout(() => reject(new Error('too long')), 8000)
    audio.addEventListener(event, () => resolve(), { once: true })
    audio.addEventListener('error', () => reject(new Error('unreadable')), { once: true })
  })

/** Blind test: the main screen loads each excerpt before its question, then plays it. */
class Music {
  /** The files of the folder chosen by the admin, by path. They never leave this computer. */
  private files = new Map<string, File>()
  chosen = $state(false)
  /** The question whose excerpt can be played. */
  loaded = $state<number | null>(null)
  /** Whether it is heard now. */
  playing = $state(false)
  private audio: HTMLAudioElement | null = null
  private start = 0
  private asked: number | null = null
  private address = ''

  choose(files: Iterable<File>): string[] {
    this.files = new Map([...files].map((file) => [file.webkitRelativePath || file.name, file]))
    this.chosen = this.files.size > 0
    // What could not be loaded without the folder can be now.
    if (this.loaded === null) this.asked = null
    return [...this.files.keys()]
  }

  /** False when it cannot be played; null when there is nothing new to say. */
  async load(track: TrackView, code: string, key: string, start: number): Promise<boolean | null> {
    if (track.id === this.asked || (track.from === 'local' && !this.chosen)) return null
    this.asked = track.id
    this.drop()
    const audio = new Audio()
    try {
      const { address, own } = await this.find(track, code, key)
      if (this.asked !== track.id) {
        if (own) URL.revokeObjectURL(address)
        return null
      }
      this.address = own ? address : ''
      audio.preload = 'auto'
      audio.src = address
      await until(audio, 'canplaythrough')
      this.start = track.start ?? (audio.duration > wholeSong ? start : 0)
      if (this.start > 0) {
        audio.currentTime = this.start
        await until(audio, 'seeked')
      }
    } catch {
      if (this.asked !== track.id) return null
      // Tried again when the server still wants this one: after "Resume", or a lost connection.
      this.asked = null
      return false
    }
    if (this.asked !== track.id) return null
    this.audio = audio
    this.loaded = track.id
    return true
  }

  private async find(track: TrackView, code: string, key: string) {
    if (track.from === 'deezer') return { address: await askDeezer(track.ref!), own: false }
    let sound: Blob | undefined = this.files.get(track.ref ?? '')
    if (track.from === 'server') {
      const reply = await fetch(`/api/games/${code}/track/${track.id}`, {
        headers: { 'x-quiz-key': key },
      })
      if (reply.ok) sound = await reply.blob()
    }
    if (!sound) throw new Error('missing')
    return { address: URL.createObjectURL(sound), own: true }
  }

  /** `at`: seconds since the start of the excerpt; null: silence. `volume`: from 0 to 1. */
  follow(question: number | null, at: number | null, muted: boolean, volume = 1) {
    const { audio } = this
    if (!audio) return
    audio.muted = muted
    audio.volume = volume
    if (at === null || question !== this.loaded) {
      if (this.playing) audio.pause()
      this.playing = false
      return
    }
    if (this.playing) return
    this.playing = true
    // After a pause, or a reload in the middle.
    if (Math.abs(audio.currentTime - this.start - at) > 0.3) audio.currentTime = this.start + at
    audio.play().catch(() => (this.playing = false))
  }

  private drop() {
    this.audio?.pause()
    this.audio = null
    this.playing = false
    this.loaded = null
    if (this.address) URL.revokeObjectURL(this.address)
    this.address = ''
  }
}
export const music = new Music()

/** In a frame of its own, which sees nothing of this page: the answer of Deezer is a script. */
let frame: Promise<HTMLIFrameElement> | null = null
const openFrame = () =>
  new Promise<HTMLIFrameElement>((resolve, reject) => {
    const element = document.createElement('iframe')
    const late = setTimeout(() => {
      removeEventListener('message', ready)
      element.remove()
      frame = null
      reject(new Error('no frame'))
    }, 5000)
    element.hidden = true
    element.setAttribute('sandbox', 'allow-scripts')
    element.src = '/deezer'
    function ready({ source, data }: MessageEvent<{ ready?: true }>) {
      if (source !== element.contentWindow || !data.ready) return
      clearTimeout(late)
      removeEventListener('message', ready)
      resolve(element)
    }
    addEventListener('message', ready)
    document.body.append(element)
  })

/** Where the excerpt of a track is: an address that only lasts a few minutes. */
async function askDeezer(track: string): Promise<string> {
  const { contentWindow } = await (frame ??= openFrame())
  const url = await new Promise<string>((resolve) => {
    const timer = setTimeout(() => done(''), 5000)
    const done = (found: string) => {
      clearTimeout(timer)
      removeEventListener('message', hear)
      resolve(found)
    }
    const hear = ({ source, data }: MessageEvent<{ track?: string; url?: unknown }>) => {
      if (source === contentWindow && data.track === track) done(String(data.url))
    }
    addEventListener('message', hear)
    contentWindow!.postMessage(track, '*')
  })
  if (!URL.canParse(url) || !/^https:\/\/[\w.-]+\.dzcdn\.net\//.test(url)) throw new Error('missing')
  return url
}
