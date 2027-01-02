import { createSocket } from 'node:dgram'
import { once } from 'node:events'
import type { NetworkInterfaceInfo } from 'node:os'

export interface Address {
  /** Of the network interface, as the system calls it. */
  name: string
  address: string
}

/** Virtual machines, containers and VPNs: the phones of the room are not there. */
const virtual =
  /^(docker|veth|br-|bridge|virbr|vmnet|vboxnet|utun|tun|tap|wg|ppp|zt|tailscale)|vethernet|virtual|vmware|vpn|wsl/i

/** The IPv4 addresses that phones can try, the likeliest first. `route`: the one that leads to the Internet. */
export function addressesOf(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  route: string | null,
): Address[] {
  const rank = ({ name, address }: Address) => (virtual.test(name) ? 2 : 0) + (address === route ? 0 : 1)
  return Object.entries(interfaces)
    .flatMap(([name, list = []]) =>
      list
        // 169.254: the address of an interface that no network answered.
        .filter(({ family, internal, address }) => {
          return family === 'IPv4' && !internal && !address.startsWith('169.254.')
        })
        .map(({ address }) => ({ name, address })),
    )
    .sort((a, b) => rank(a) - rank(b))
}

/** Nothing is sent: the system only chooses the interface. */
export async function routeAddress(): Promise<string | null> {
  const socket = createSocket('udp4')
  try {
    socket.connect(9, '192.0.2.1')
    await once(socket, 'connect')
    return socket.address().address
  } catch {
    return null
  } finally {
    socket.close()
  }
}
