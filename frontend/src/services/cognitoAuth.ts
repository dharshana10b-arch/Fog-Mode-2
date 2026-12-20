import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
  type CognitoUserSession,
} from "amazon-cognito-identity-js";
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

let pool: CognitoUserPool | null = null;
function getPool(): CognitoUserPool | null {
  if (!isCognitoConfigured()) return null;
  if (!pool) {
    pool = new CognitoUserPool({ UserPoolId: POOL_ID, ClientId: CLIENT_ID });
  }
  return pool;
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

function applySession(session: CognitoUserSession, emailHint?: string) {
  const payload = session.getIdToken().decodePayload() as { email?: string };
  const email = payload.email ?? emailHint ?? null;
  emit({
    email,
    idToken: session.getIdToken().getJwtToken(),
    loading: false,
  });
}

export function restoreCognitoSession(): Promise<void> {
  const userPool = getPool();
  if (!userPool) return Promise.resolve();
  const current = userPool.getCurrentUser();
  if (!current) return Promise.resolve();

  emit({ loading: true });
  return new Promise((resolve) => {
    current.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) {
        emit({ email: null, idToken: null, loading: false });
        resolve();
        return;
      }
      applySession(session, current.getUsername());
      resolve();
    });
  });
}

export function cognitoSignUp(email: string, password: string): Promise<void> {
  const userPool = getPool();
  if (!userPool) return Promise.reject(new Error("Account sign-up is not available right now."));
  const attrs = [new CognitoUserAttribute({ Name: "email", Value: email.trim() })];
  return new Promise((resolve, reject) => {
    userPool.signUp(email.trim(), password, attrs, [], (err) => {
      if (err) {
        reject(new Error(err.message || "Could not create account."));
        return;
      }
      resolve();
    });
  });
}

export function cognitoConfirmSignUp(email: string, code: string): Promise<void> {
  const userPool = getPool();
  if (!userPool) return Promise.reject(new Error("Account verification is not available right now."));
  const user = new CognitoUser({ Username: email.trim(), Pool: userPool });
  return new Promise((resolve, reject) => {
    user.confirmRegistration(code.trim(), true, (err) => {
      if (err) {
        reject(new Error(err.message || "Invalid verification code."));
        return;
      }
      resolve();
    });
  });
}

export function cognitoSignIn(email: string, password: string): Promise<void> {
  const userPool = getPool();
  if (!userPool) return Promise.reject(new Error("Sign in is not available right now."));
  const user = new CognitoUser({ Username: email.trim(), Pool: userPool });
  const details = new AuthenticationDetails({ Username: email.trim(), Password: password });
  return new Promise((resolve, reject) => {
    user.authenticateUser(details, {
      onSuccess: (session) => {
        applySession(session, email.trim());
        resolve();
      },
      onFailure: (err: Error) => {
        reject(new Error(err.message || "Could not sign in."));
      },
    });
  });
}

export function cognitoSignOut(): void {
  const userPool = getPool();
  userPool?.getCurrentUser()?.signOut();
  emit({ email: null, idToken: null, loading: false });
}

export function useAuthState(): AuthState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}
