import { BlockList, isIP } from "node:net";

const privateV4 = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  privateV4.addSubnet(network, bits, "ipv4");
}

// Only 2000::/3 is public. These parts of it are reserved, or can wrap a
// private IPv4 address inside an IPv6 one.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const reservedV6 = new BlockList();
for (const [network, bits] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) {
  reservedV6.addSubnet(network, bits, "ipv6");
}

/** False for this computer, the local network and anything reserved. */
export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !privateV4.check(address, "ipv4");
  if (isIP(address) === 6) {
    return publicV6.check(address, "ipv6") && !reservedV6.check(address, "ipv6");
  }
  return false;
}
