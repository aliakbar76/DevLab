import { isIP } from 'node:net';

/** Parses an explicit allowlist of proxy addresses or CIDR ranges. */
export function parseTrustedProxies(raw: string | undefined): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  for (const entry of entries) {
    const [address = '', prefix, extra] = entry.split('/');
    const family = isIP(address);
    if (family === 0 || extra !== undefined || address.includes('%')) {
      throw new Error(`TRUSTED_PROXY_CIDRS contains an invalid address or CIDR: ${entry}`);
    }
    if (prefix === undefined) {
      continue;
    }
    const max = family === 4 ? 32 : 128;
    const bits = Number(prefix);
    if (!/^\d{1,3}$/.test(prefix) || bits > max) {
      throw new Error(`TRUSTED_PROXY_CIDRS contains an invalid prefix: ${entry}`);
    }
    if (bits === 0) {
      throw new Error(`TRUSTED_PROXY_CIDRS must not trust every address: ${entry}`);
    }
  }
  return entries;
}
