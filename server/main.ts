import { join } from 'node:path'
import { createApp } from './app.ts'
import { readConfig, type Config } from './config.ts'
import { loadLibrary } from './packs.ts'
import { Store } from './store.ts'

let config: Config
try {
  config = readConfig(process.env)
} catch (error) {
  console.error(`Configuration: ${(error as Error).message}`)
  process.exit(1)
}
const { library, problems } = loadLibrary(
  config.packFolders,
  config.musicFolder,
  !!config.tmdbKey,
)
for (const problem of problems) console.warn(`Packs: ${problem}`)
const count = library.packs.reduce(
  (sum, { questions }) => sum + Object.values(questions).reduce((n, list) => n + list.length, 0),
  0,
)
console.log(`${count} questions in ${library.packs.length} packs`)

const app = await createApp(config, library, new Store(join(config.dataFolder, 'quiz.sqlite')))
await app.http.listen({ port: config.port, host: config.host })
console.log(`Listening on port ${config.port}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)))
}
