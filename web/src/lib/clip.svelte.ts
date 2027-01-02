import type { TrackView } from '../../../shared/messages.ts'
import { FilePlayer } from './file-player.ts'

/** What is used of the IFrame API: https://developers.google.com/youtube/iframe_api_reference */
interface Player {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  setVolume(volume: number): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  destroy(): void
}
interface Api {
  Player: new (place: HTMLElement, options: object) => Player
}
declare global {
  interface Window {
    YT?: Partial<Api> | undefined
    onYouTubeIframeAPIReady?: () => void
  }
}
const [ended, running] = [0, 1]

const youtube = 'https://www.youtube.com'
/** For the script, then for the player, to give a sign of life. */
const patience = 10_000
/**
 * While it plays, the API guesses the time since the last message of the player, up to one second: only
 * a larger step proves that the video moves.
 */
const step = 1.1
/** A time that stands still for that long: an advertisement, or a video that does not come. */
const stuck = 3000
/** A file longer than this, in seconds, is more than an excerpt: it does not start at the beginning. */
const wholeVideo = 60
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let api: Promise<Api> | null = null
const openApi = () =>
  new Promise<Api>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT as Api)
    const script = document.createElement('script')
    const fail = () => {
      clearTimeout(late)
      script.remove()
      // Asked for again with the next video. The script loads another one, only once per `YT`.
      api = null
      window.YT = undefined
      reject(new Error('no script'))
    }
    const late = setTimeout(fail, patience)
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(late)
      resolve(window.YT as Api)
    }
    script.onerror = fail
    script.src = `${youtube}/iframe_api`
    document.head.append(script)
  })

interface Events {
  onReady: () => void
  onError: () => void
}
const youtubePlayer = (Player: Api['Player'], place: HTMLElement, video: string, events: Events) =>
  new Player(place, {
    host: youtube,
    videoId: video,
    width: '100%',
    height: '100%',
    playerVars: {
      controls: 0,
      disablekb: 1,
      fs: 0,
      rel: 0,
      iv_load_policy: 3,
      playsinline: 1,
      origin: location.origin,
    },
    events,
  })

/** The excerpt that the server has, for the main screen only. */
async function fileOf(id: number, code: string, key: string, signal: AbortSignal): Promise<Blob> {
  const reply = await fetch(`/api/games/${code}/track/${id}`, { headers: { 'x-quiz-key': key }, signal })
  if (!reply.ok) throw new Error('missing')
  return reply.blob()
}

/**
 * Clips: the main screen starts each video, of YouTube or of the server, silent, before its question,
 * then plays its excerpt from the right instant. A single player at a time, never hidden while it runs.
 */
class Clip {
  /** Where the player goes, given by its component. */
  box = $state.raw<HTMLElement | null>(null)
  /** The question whose video is in the box, ready or not. */
  shown = $state<number | null>(null)
  /** The question whose excerpt can be played, or goes on without it. */
  loaded = $state<number | null>(null)
  /** The question that goes on without its video. */
  without = $state<number | null>(null)
  playing = $state(false)
  /** The game is paused: a video being prepared waits. */
  held = false
  private player: Player | null = null
  /** Changes with each video, so that the end of an old preparation changes nothing. */
  private turn = {}
  /** Stops the download of a file that is no longer wanted. */
  private download = new AbortController()
  private asked: number | null = null
  private broken = false
  /** Of the excerpt, in seconds of the video. */
  start = 0
  private muted = false
  private volume = 1
  /** The last time that was not just a small step from the one before, and when it was read. */
  private still = { time: -1, since: 0 }
  /** The question whose video has already stopped once, and where in its excerpt. */
  private stalled: { id: number; at: number } | null = null

  /**
   * `share`: where in the video the excerpt starts, when the track does not say it. False when it cannot
   * be played; null when there is nothing new to say. `code` and `key`: of the game, for a file of the server.
   */
  async load({ id, from: source, ref, start }: TrackView, share: number, code: string, key: string): Promise<boolean | null> {
    if (id === this.asked || !this.box) return null
    this.drop()
    this.asked = id
    const { turn } = this
    const mine = () => this.turn === turn
    try {
      const file = source === 'video' ? await fileOf(id, code, key, this.download.signal) : null
      const Player = file ? null : (await (api ??= openApi())).Player
      if (!mine()) return null
      const player = await this.open(
        (place, events) => (file ? new FilePlayer(place, file, events) : youtubePlayer(Player!, place, ref!, events)),
        id,
        mine,
      )
      if (!player) return null
      const from = await this.warm(player, start, (length) => (!file || (length > wholeVideo && length < Infinity) ? length * share : 0), id, mine)
      if (from === null) return null
      this.start = from
    } catch {
      if (!mine()) return null
      // Tried again when the server still wants this one.
      this.drop()
      return false
    }
    this.loaded = id
    return true
  }

  private async open(make: (place: HTMLElement, events: Events) => Player, id: number, mine: () => boolean) {
    const place = document.createElement('div')
    this.box!.replaceChildren(place)
    this.shown = id
    let ready = false
    const player = (this.player = make(place, {
      onReady: () => (ready = true),
      onError: () => mine() && (this.broken = true),
    }))
    for (const late = performance.now() + patience; !ready; await wait(50)) {
      if (!mine()) return null
      if (this.broken || performance.now() > late) throw new Error('no video')
    }
    return mine() ? player : null
  }

  /**
   * Plays without a sound until the picture really moves at the right place, then comes back to it. An
   * advertisement may come first: it lasts as long as it wants, the server is the one that gives up.
   * Returns the start of the excerpt in the video.
   */
  private async warm(
    player: Player,
    start: number | null,
    startIn: (duration: number) => number,
    id: number,
    mine: () => boolean,
  ): Promise<number | null> {
    // After a stop in the middle, what matters is that the rest can be played.
    const at = this.stalled?.id === id ? this.stalled.at : 0
    player.mute()
    player.playVideo()
    let sought = 0
    let held = false
    for (;;) {
      await wait(50)
      if (!mine()) return null
      if (this.broken) throw new Error('no video')
      if (held !== this.held) {
        held = this.held
        if (held) player.pauseVideo()
        else player.playVideo()
      }
      if (held || player.getPlayerState() !== running) continue
      const duration = player.getDuration()
      if (start === null && !(duration > 0)) continue
      const from = start ?? startIn(duration)
      const time = player.getCurrentTime()
      const off = time - from - at
      if (sought && off > step && off < 5) {
        player.pauseVideo()
        player.seekTo(from + at, true)
        player.setVolume(Math.round(this.volume * 100))
        player.unMute()
        return from
      }
      // The player may ignore it the first time: it is only sure once the time goes on from there.
      if (!sought || ((off < -1 || off >= 5) && performance.now() - sought > stuck)) {
        player.seekTo(from + at, true)
        sought = performance.now()
      }
    }
  }

  /**
   * `at`: seconds since the start of the excerpt; null: stopped. False when the video has just stopped by
   * itself and must be loaded again: the caller says it to the server. `volume`: from 0 to 1.
   */
  follow(question: number | null, at: number | null, muted: boolean, volume = 1): boolean {
    const { player } = this
    const louder = volume !== this.volume
    this.volume = volume
    if (!player || this.loaded === null) return true
    if (muted !== this.muted) player[muted ? 'mute' : 'unMute']()
    this.muted = muted
    if (louder) player.setVolume(Math.round(volume * 100))
    if (at === null || question !== this.loaded || question === this.without) {
      if (this.playing) player.pauseVideo()
      this.playing = false
      return true
    }
    if (!this.playing) {
      this.place(at)
      player.playVideo()
      this.playing = true
      this.still = { time: -1, since: performance.now() }
    }
    const time = player.getCurrentTime()
    if (Math.abs(time - this.still.time) > step) this.still = { time, since: performance.now() }
    // A video that is shorter than its excerpt has nothing left to show.
    if (!this.broken && player.getPlayerState() === ended) return true
    if (!this.broken && performance.now() - this.still.since < stuck) return true
    return this.stop(question, at)
  }

  /** The video does not go on. The first time, it is loaded again; then the question goes on without it. */
  private stop(id: number, at: number): boolean {
    this.player!.pauseVideo()
    this.playing = false
    if (this.stalled?.id === id) {
      this.without = id
      return true
    }
    // Forgotten before the server knows: during the pause, the screen says at once what it has.
    this.loaded = null
    this.asked = null
    this.stalled = { id, at }
    return false
  }

  /** The question goes on without a video that could not be loaded again. */
  skip(id: number) {
    this.asked = this.loaded = this.without = id
  }

  /** Goes to that instant of the excerpt, which is played soon: after a pause, or a reload. */
  place(at: number) {
    if (!this.player || this.loaded === null || this.loaded === this.without) return
    if (Math.abs(this.player.getCurrentTime() - this.start - at) > 0.3) {
      this.player.seekTo(this.start + at, true)
    }
  }

  /** The admin wants another try: what is being prepared starts again. */
  retry() {
    if (this.loaded === null) this.asked = null
  }

  /** Nothing is left of the video. */
  drop() {
    this.turn = {}
    this.download.abort()
    this.download = new AbortController()
    try {
      this.player?.destroy()
    } catch {
      // It never answered.
    }
    this.box?.replaceChildren()
    this.player = null
    this.playing = this.broken = this.muted = false
    this.asked = this.shown = this.loaded = this.without = null
  }
}
export const clip = new Clip()
