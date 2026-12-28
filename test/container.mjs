/**
 * Run inside the container by the CI, through its standard input:
 *   create              creates a game, joins it, prints its code and the player's recovery code
 *   check CODE RECOVERY fails unless the player is still in that game
 */
const [action, code, recovery] = process.argv.slice(2)
const base = 'http://127.0.0.1:8080'

async function api(path, options = {}) {
  const response = await fetch(base + path, options)
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response
}

/** Opens the game as a phone does, sends the message, and gives its first view as a player. */
function enter(game, message) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket('ws://127.0.0.1:8080/ws')
    setTimeout(() => reject(new Error('no answer on /ws')), 10_000).unref()
    socket.onerror = () => reject(new Error('/ws refused'))
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'hello', role: 'player', code: game }))
      socket.send(JSON.stringify(message))
    }
    socket.onmessage = ({ data }) => {
      const answer = JSON.parse(data)
      if (answer.type === 'error') reject(new Error(answer.error))
      if (answer.type !== 'view') return
      resolve(answer.view)
      socket.close()
    }
  })
}

if (action === 'create') {
  await api('/admin')
  const json = { 'content-type': 'application/json' }
  const body = JSON.stringify({ secret: process.env.ADMIN_SECRET })
  const { token } = await (await api('/api/login', { method: 'POST', headers: json, body })).json()
  const admin = { ...json, authorization: `Bearer ${token}` }
  const { packs } = await (await api('/api/setup', { headers: admin })).json()
  const settings = {
    lang: 'fr',
    difficulty: 'normal',
    rounds: 1,
    kinds: ['truefalse'],
    themes: [...new Set(packs.flatMap(({ counts }) => counts.map(({ theme }) => theme)))],
    packs: packs.map(({ name }) => name),
    lastDouble: false,
    teams: true,
  }
  const created = await api('/api/games', {
    method: 'POST',
    headers: admin,
    body: JSON.stringify(settings),
  })
  const { code: game } = await created.json()
  const { me } = await enter(game, { type: 'join', nick: 'Zoé' })
  // Not a log: the CI reads it.
  process.stdout.write(`${game} ${me.recovery}\n`)
} else {
  const { me } = await enter(code, { type: 'recover', recovery })
  if (me.nick !== 'Zoé') throw new Error(`found ${me.nick}`)
  console.log('The game and its player are still there.')
}
