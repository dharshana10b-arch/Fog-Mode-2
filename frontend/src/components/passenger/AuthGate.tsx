import { KeyRound, MailCheck, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { pixelButton } from "@/components/site/pixelButton";
import {
  cognitoConfirmSignUp,
  cognitoSignIn,
  cognitoSignUp,
} from "@/services/cognitoAuth";

const FIELD =
  "w-full min-h-11 rounded-lg border-2 border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-link";
const LABEL = "flex flex-col gap-1 text-xs font-medium text-muted-foreground";

type Mode = "signin" | "signup" | "verify";

/** Pixel-styled Cognito sign-in / create-account / email verification screen. */
export function AuthGate({
  onAuthenticated,
  onTryDemo,
}: {
  onAuthenticated: () => void;
  onTryDemo: () => void;
}) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "signin") {
        await cognitoSignIn(email, password);
        onAuthenticated();
      } else if (mode === "signup") {
        if (password.length < 8) {
          setError("Password must be at least 8 characters.");
          setBusy(false);
          return;
        }
        await cognitoSignUp(email, password);
        setNotice("We sent a verification code to your email.");
        setMode("verify");
      } else {
        await cognitoConfirmSignUp(email, code);
        setNotice("Email verified. You can sign in now.");
        setMode("signin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const heading =
    mode === "signin"
      ? "Sign in to your journeys"
      : mode === "signup"
        ? "Create your account"
        : "Verify your email";
  const Icon = mode === "signin" ? KeyRound : mode === "signup" ? UserPlus : MailCheck;

  return (
    <section className="pixel-panel mx-auto flex w-full max-w-md flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <Icon className="h-9 w-9 text-link" aria-hidden="true" />
        <h2 className="font-pixel text-2xl text-foreground sm:text-3xl">{heading}</h2>
        <p className="text-sm text-muted-foreground">
          {mode === "verify"
            ? "Enter the code we emailed to you."
            : "Save and check your connecting journeys across visits."}
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={FIELD}
          />
        </label>

        {mode !== "verify" ? (
          <label className={LABEL}>
            Password
            <input
              type="password"
              required
              minLength={mode === "signup" ? 8 : undefined}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              className={FIELD}
            />
          </label>
        ) : (
          <label className={LABEL}>
            Verification code
            <input
              type="text"
              inputMode="numeric"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="123456"
              className={`${FIELD} font-num tracking-widest`}
            />
          </label>
        )}

        {notice && (
          <p role="status" className="text-sm text-risk-safe">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-risk-critical">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className={pixelButton({ variant: "cyan", className: "min-h-11 w-full justify-center" })}
        >
          {busy
            ? "Please wait…"
            : mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : "Verify email"}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
        {mode === "signin" ? (
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setMode("signup");
            }}
            className="min-h-11 text-link underline"
          >
            Create account
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setMode("signin");
            }}
            className="min-h-11 text-link underline"
          >
            Already have an account? Sign in
          </button>
        )}

        <button
          type="button"
          onClick={onTryDemo}
          className="min-h-11 text-muted-foreground underline hover:text-foreground"
        >
          Just looking? Try a demo journey
        </button>
      </div>
    </section>
  );
}
