import { isIP } from 'node:net';

export const UNKNOWN_CLIENT_IP = 'unknown';

/**
 * Returns a canonical client identity for rate limiting.
 * IPv4-mapped IPv6 becomes IPv4; other IPv6 addresses are masked to the given prefix.
 */
export function normalizeClientIp(raw: string | undefined, ipv6PrefixLength: number): string {
  if (!raw) {
    return UNKNOWN_CLIENT_IP;
  }
  const address = raw.trim().split('%')[0] ?? '';
  const family = isIP(address);
  if (family === 4) {
    return address;
  }
  if (family !== 6) {
    return UNKNOWN_CLIENT_IP;
  }

  const groups = expandIpv6(address);
  const isMapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (isMapped) {
    const high = groups[6] ?? 0;
    const low = groups[7] ?? 0;
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
  }

  const masked = groups.map((group, index) => {
    const bits = Math.min(16, Math.max(0, ipv6PrefixLength - index * 16));
    return bits === 0 ? 0 : group & ((0xffff << (16 - bits)) & 0xffff);
  });
  const canonical = masked.map((group) => group.toString(16)).join(':');
  return ipv6PrefixLength === 128 ? canonical : `${canonical}/${ipv6PrefixLength}`;
}

function expandIpv6(address: string): number[] {
  let text = address.toLowerCase();
  const lastColon = text.lastIndexOf(':');
  const tail = text.slice(lastColon + 1);
  if (tail.includes('.')) {
    const [a = 0, b = 0, c = 0, d = 0] = tail.split('.').map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const [head = '', rest] = text.split('::');
  const parse = (part: string) => (part ? part.split(':').map((g) => parseInt(g, 16)) : []);
  const left = parse(head);
  if (rest === undefined) {
    return left;
  }
  const right = parse(rest);
  return [...left, ...new Array<number>(8 - left.length - right.length).fill(0), ...right];
}
