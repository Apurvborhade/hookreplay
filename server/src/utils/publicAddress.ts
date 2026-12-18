import { BlockList, isIP } from 'node:net';

// IPv4 ranges that do not lead to a public server (IANA special-purpose registry).
const reservedIpv4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], // "this host"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, including cloud metadata at 169.254.169.254
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24],
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // old 6to4 relays
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
] as const) {
  reservedIpv4.addSubnet(network, prefix, 'ipv4');
}

// Every public IPv6 address is in 2000::/3, so anything outside it is rejected. That covers
// loopback, private, link-local and IPv4-mapped (::ffff:127.0.0.1) addresses.
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

const reservedIpv6 = new BlockList();
reservedIpv6.addSubnet('2001::', 23, 'ipv6'); // special purposes, including Teredo tunnels
reservedIpv6.addSubnet('2001:db8::', 32, 'ipv6'); // documentation
reservedIpv6.addSubnet('2002::', 16, 'ipv6'); // 6to4: can wrap a private IPv4 address
reservedIpv6.addSubnet('3fff::', 20, 'ipv6'); // documentation

/** False for private, loopback, link-local and other reserved addresses, and for non-addresses. */
export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !reservedIpv4.check(address, 'ipv4');
    case 6:
      return globalIpv6.check(address, 'ipv6') && !reservedIpv6.check(address, 'ipv6');
    default:
      return false;
  }
}
