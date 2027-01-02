/** One picture in VP8: a yellow rectangle on blue, 32 x 18. */
const picture = Buffer.from(
  [
    'kAQAnQEqIAASAD8RcrBQLCakorAIAYAiCUAVhfjdQFv/gPJLgRGQZ7l1FtPAAP65j++0y5Er4He4BwO2lmKxoASOr8',
    'PFzNWhCgMkjsy3HkgrU9wm1dR5b2XYvGRV+AAA',
  ].join(''),
  'base64',
)

const bytes = (value: number, length: number) => {
  const out = Buffer.alloc(length)
  out.writeUIntBE(value, 0, length)
  return out
}
/** An element of WebM: its identifier, its size, its content. */
const element = (id: number, ...content: (Buffer | string | number)[]) => {
  const all = Buffer.concat(content.map((one) => (typeof one === 'number' ? bytes(one, 4) : Buffer.from(one))))
  const size = bytes(all.length, 4)
  size[0]! |= 0x10
  return Buffer.concat([bytes(id, Math.ceil(id.toString(16).length / 2)), size, all])
}

/** A silent video of that many seconds, made here: the repository holds neither a sound nor a video. */
export function video(seconds: number): Buffer {
  const rate = 10
  const length = Buffer.alloc(8)
  length.writeDoubleBE(seconds * 1000)
  const head = [
    element(0x1549a966, element(0x2ad7b1, 1_000_000), element(0x4489, length), element(0x4d80, 'e2e'), element(0x5741, 'e2e')),
    element(
      0x1654ae6b,
      element(0xae, element(0xd7, 1), element(0x73c5, 1), element(0x83, 1), element(0x86, 'V_VP8'), element(0xe0, element(0xb0, 32), element(0xba, 18))),
    ),
  ]
  // One cluster per second, each picture complete: it can start anywhere.
  const clusters = Array.from({ length: seconds }, (_, second) =>
    element(
      0x1f43b675,
      element(0xe7, second * 1000),
      ...Array.from({ length: rate }, (_, i) =>
        element(0xa3, Buffer.from([0x81]), bytes((i * 1000) / rate, 2), Buffer.from([0x80]), picture),
      ),
    ),
  )
  // Where each second is, before them: the size of this list does not depend on what it says.
  const cues = (first: number) =>
    element(
      0x1c53bb6b,
      ...clusters.map(({ length: size }, second) =>
        element(0xbb, element(0xb3, second * 1000), element(0xb7, element(0xf7, 1), element(0xf1, first + second * size))),
      ),
    )
  const first = Buffer.concat([...head, cues(0)]).length
  return Buffer.concat([
    element(
      0x1a45dfa3,
      ...[element(0x4286, 1), element(0x42f7, 1), element(0x42f2, 4), element(0x42f3, 8)],
      ...[element(0x4282, 'webm'), element(0x4287, 4), element(0x4285, 2)],
    ),
    element(0x18538067, ...head, cues(first), ...clusters),
  ])
}
