import type { NetworkInterfaceInfo } from 'node:os'
import { expect, it } from 'vitest'
import { addressesOf } from '../desktop/addresses.ts'

const at = (address: string, over: Partial<NetworkInterfaceInfo> = {}) =>
  ({ address, family: 'IPv4', internal: false, ...over }) as NetworkInterfaceInfo

it('[DESK-08] the address of the network of the room comes first', () => {
  const home = {
    lo: [at('127.0.0.1', { internal: true })],
    docker0: [at('172.17.0.1')],
    'vEthernet (WSL)': [at('172.20.0.1')],
    Ethernet: [at('169.254.3.4')],
    utun4: [at('10.8.0.2')],
    'Wi-Fi': [at('fe80::1', { family: 'IPv6' }), at('192.168.1.20')],
    en7: [at('192.168.7.3')],
  }
  const order = (route: string | null) => addressesOf(home, route).map(({ address }) => address)
  const virtual = ['172.17.0.1', '172.20.0.1', '10.8.0.2']
  expect(order(null)).toEqual(['192.168.1.20', '192.168.7.3', ...virtual])
  // The one that leads to the Internet, but not through a VPN.
  expect(order('192.168.7.3')).toEqual(['192.168.7.3', '192.168.1.20', ...virtual])
  expect(order('10.8.0.2')).toEqual(['192.168.1.20', '192.168.7.3', '10.8.0.2', '172.17.0.1', '172.20.0.1'])
  expect(addressesOf({ lo: home.lo, Ethernet: home.Ethernet }, null)).toEqual([])
})
