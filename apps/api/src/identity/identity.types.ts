export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string | null;
  isAdmin: boolean;
  /** Authenticated AuthSession id from the access token `sid` claim. */
  sessionId: string;
};
