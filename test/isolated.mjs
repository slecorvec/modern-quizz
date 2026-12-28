/**
 * Run inside the container by the CI, through its standard input: fails if anything outside can be
 * reached. The argument is the address of the server.
 */
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'

const [server] = process.argv.slice(2)
if (!server) throw new Error('the address of the server is missing')

/** 'open' and 'refused' both mean that something answered. */
const attempt = (host, port) =>
  new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 3000 })
    const end = (result) => {
      socket.destroy()
      resolve(result)
    }
    socket.on('connect', () => end('open'))
    socket.on('timeout', () => end('silent'))
    socket.on('error', ({ code }) => end(code === 'ECONNREFUSED' ? 'refused' : code))
  })

// Proves that the attempts do see an open port.
if ((await attempt('127.0.0.1', 8080)) !== 'open') throw new Error('the application does not answer')

// The first address of a Docker network is the server's, unless the network is isolated: then the
// server has none, and the container may hold it itself.
const own = Object.values(networkInterfaces()).flat().find(({ family, internal }) => {
  return family === 'IPv4' && !internal
})
const gateway = own.address.replace(/\d+$/, '1')
const reached = []
const targets = [['1.1.1.1', 443], [server, 22]]
if (gateway !== own.address) targets.push([gateway, 22])
for (const [host, port] of targets) {
  const result = await attempt(host, port)
  console.log(`${host}:${port} ${result}`)
  if (result === 'open' || result === 'refused') reached.push(host)
}
if (reached.length) throw new Error(`reached ${reached.join(', ')}`)
