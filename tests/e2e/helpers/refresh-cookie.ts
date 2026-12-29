import {
  ADMIN_REFRESH_COOKIE_NAME,
  WEB_REFRESH_COOKIE_NAME,
} from '@devlab/contracts';

export function refreshCookieNameForOrigin(origin: string, webOrigin: string, adminOrigin: string): string {
  if (origin === adminOrigin) {
    return ADMIN_REFRESH_COOKIE_NAME;
  }
  if (origin === webOrigin) {
    return WEB_REFRESH_COOKIE_NAME;
  }
  return WEB_REFRESH_COOKIE_NAME;
}

export function parseRefreshCookie(
  setCookieHeaders: string[],
  cookieName: string,
): string | null {
  for (const entry of setCookieHeaders) {
    const match = entry.match(new RegExp(`(?:^|,\\s*)${cookieName}=([^;]+)`));
    if (match?.[1]) {
      return match[1];
    }
    if (entry.startsWith(`${cookieName}=`)) {
      return entry.slice(cookieName.length + 1).split(';')[0] ?? null;
    }
  }
  return null;
}
