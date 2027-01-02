/** The states of the player of YouTube that matter here. */
const [ended, running, paused, buffering] = [0, 1, 2, 3]

/** A video of the server, driven like the player of YouTube: clip.svelte.ts makes no difference. */
export class FilePlayer {
  private readonly video = document.createElement('video')
  private readonly address: string

  constructor(place: HTMLElement, file: Blob, { onReady, onError }: { onReady: () => void; onError: () => void }) {
    this.address = URL.createObjectURL(file)
    const { video } = this
    video.playsInline = true
    video.disablePictureInPicture = true
    video.preload = 'auto'
    video.addEventListener('canplay', onReady, { once: true })
    video.addEventListener('error', onError)
    video.src = this.address
    place.replaceWith(video)
  }

  playVideo() {
    // Refused or interrupted: its time stands still, and the caller sees it.
    void this.video.play().catch(() => {})
  }
  pauseVideo() {
    this.video.pause()
  }
  mute() {
    this.video.muted = true
  }
  unMute() {
    this.video.muted = false
  }
  /** From 0 to 100. */
  setVolume(volume: number) {
    this.video.volume = volume / 100
  }
  seekTo(seconds: number) {
    this.video.currentTime = seconds
  }
  getCurrentTime() {
    return this.video.currentTime
  }
  getDuration() {
    // Infinite when the file does not say it.
    return this.video.duration || 0
  }
  getPlayerState() {
    const { video } = this
    if (video.ended) return ended
    if (video.paused) return paused
    return video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA ? buffering : running
  }
  destroy() {
    this.video.pause()
    this.video.removeAttribute('src')
    this.video.remove()
    URL.revokeObjectURL(this.address)
  }
}
