/** Mystery star: the main screen asks the server for the picture, and keeps nothing but its pixels. */
class StarPicture {
  image = $state.raw<ImageBitmap | null>(null)
  private wanted = ''
  private busy = false

  /** Asked again at the next change of phase when it did not come. */
  async load(code: string, key: string, id: number) {
    const address = `/api/games/${code}/star/${id}`
    if (address !== this.wanted) this.image = null
    else if (this.image || this.busy) return
    this.wanted = address
    this.busy = true
    try {
      const reply = await fetch(address, { headers: { 'x-quiz-key': key } })
      if (!reply.ok) return
      const image = await createImageBitmap(await reply.blob())
      if (this.wanted === address) this.image = image
    } catch {
      // The tiles are there without it.
    } finally {
      if (this.wanted === address) this.busy = false
    }
  }
}
export const starPicture = new StarPicture()
