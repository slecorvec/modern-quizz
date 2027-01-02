import { readConfig, type Config } from './config.ts'
import { start } from './start.ts'

let config: Config
try {
  config = readConfig(process.env)
} catch (error) {
  console.error(`Configuration: ${(error as Error).message}`)
  process.exit(1)
}

const app = await start(config)
await app.http.listen({ port: config.port, host: config.host })
console.log(`Listening on port ${config.port}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)))
}
