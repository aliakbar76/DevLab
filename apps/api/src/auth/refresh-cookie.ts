import {
  refreshCookieNameForClient,
  type AuthClientApp,
} from '@devlab/contracts';
import { getEnvConfig } from '../config/env';

export const REFRESH_COOKIE_PATH = '/auth';

export type CookieSerializeOptions = {
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax';
  maxAge: number;
  expires?: Date;
};

export function getRefreshCookieName(clientApp: AuthClientApp): string {
  return refreshCookieNameForClient(clientApp);
}

export function getRefreshCookieOptions(expiresAt: Date): CookieSerializeOptions {
  const config = getEnvConfig();
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return {
    path: REFRESH_COOKIE_PATH,
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge,
    expires: expiresAt,
  };
}

export function getClearRefreshCookieOptions(): CookieSerializeOptions {
  const config = getEnvConfig();
  return {
    path: REFRESH_COOKIE_PATH,
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge: 0,
    expires: new Date(0),
  };
}
