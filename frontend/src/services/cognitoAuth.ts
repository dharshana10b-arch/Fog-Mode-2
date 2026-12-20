import { createCognitoAuth, type CognitoAuth } from "amazon-cognito-identity-js";
import { useSyncExternalStore } from "react";

import { registerAuthHeaderProvider } from "./journeyHistory";

export interface AuthState {
  configured: boolean;
  loading: boolean;
  email: string | null;
  idToken: string | null;
}

const POOL_ID = ((import.meta.env["VITE_COGNITO_USER_POOL_ID"] as string | undefined) ?? "").trim();
const CLIENT_ID = ((import.meta.env["VITE_COGNITO_CLIENT_ID"] as string | undefined) ?? "").trim();

export const isCognitoConfigured = (): boolean => Boolean(POOL_ID && CLIENT_ID);

let authClient: CognitoAuth | null = null;
function getClient(): CognitoAuth | null {
  if (!isCognitoConfigured()) return null;
  if (!authClient) {
    authClient = createCognitoAuth({ userPoolId: POOL_ID, clientId: CLIENT_ID });
  }
  return authClient;
}

let state: AuthState = {
  configured: isCognitoConfigured(),
  loading: false,
  email: null,
  idToken: null,
};

const listeners = new Set<() => void>();
function emit(next: Partial<AuthState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

registerAuthHeaderProvider(() =>
  state.idToken ? { Authorization: `Bearer ${state.idToken}` } : {},
);

async function syncSession(client: CognitoAuth, emailHint?: string): Promise<void> {
  try {
    const session = await client.fetchAuthSession();
    const idToken = session.tokens?.idToken;
    if (!idToken) {
      emit({ email: null, idToken: null, loading: false });
      return;
    }
    const emailClaim = idToken.payload["email"];
    const email = typeof emailClaim === "string" ? emailClaim : (emailHint ?? null);
    emit({ email, idToken: idToken.toString(), loading: false });
  } catch {
    emit({ email: null, idToken: null, loading: false });
  }
}

export async function restoreCognitoSession(): Promise<void> {
  const client = getClient();
  if (!client) return;
  emit({ loading: true });
  try {
    const user = await client.getCurrentUser();
    await syncSession(client, user.username);
  } catch {
    emit({ email: null, idToken: null, loading: false });
  }
}

export async function cognitoSignUp(email: string, password: string): Promise<void> {
  const client = getClient();
  if (!client) throw new Error("Account sign-up is not available right now.");
  await client.signUp({
    username: email.trim(),
    password,
    options: { userAttributes: { email: email.trim() } },
  });
}

export async function cognitoConfirmSignUp(email: string, code: string): Promise<void> {
  const client = getClient();
  if (!client) throw new Error("Account verification is not available right now.");
  await client.confirmSignUp({
    username: email.trim(),
    confirmationCode: code.trim(),
  });
}

export async function cognitoSignIn(email: string, password: string): Promise<void> {
  const client = getClient();
  if (!client) throw new Error("Sign in is not available right now.");
  const result = await client.signIn({ username: email.trim(), password });
  if (!result.isSignedIn) {
    throw new Error("Additional verification is required to sign in.");
  }
  await syncSession(client, email.trim());
}

export function cognitoSignOut(): void {
  const client = getClient();
  if (client) {
    void client.signOut().catch(() => {
      // Ignore network sign-out errors and clear local state.
    });
  }
  emit({ email: null, idToken: null, loading: false });
}

export function useAuthState(): AuthState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}
