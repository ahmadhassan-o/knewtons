// Browser-side Better-Auth client. Components import { signIn, signUp, signOut,
// useSession } from here. baseURL must match BETTER_AUTH_URL on the server.
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
});

export const { signIn, signUp, signOut, useSession, getSession } = authClient;
