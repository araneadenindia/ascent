import { useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2, Lock, Shield } from "lucide-react";
import { Link } from "@/components/site/Link";
import { adminFetch, setCsrfToken, type AdminUser } from "@/lib/adminApi";

interface AdminLoginProps {
  onSuccess: (user: AdminUser) => void;
}

export function AdminLogin({ onSuccess }: AdminLoginProps) {
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const data = await adminFetch<{ user: AdminUser; csrfToken: string }>(
        "/api/admin/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }
      );
      setCsrfToken(data.csrfToken);
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const data = await adminFetch<{ message: string }>("/api/admin/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request password reset.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const data = await adminFetch<{ message: string }>("/api/admin/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      setNotice(data.message);
      setMode("login");
      setPassword("");
      setResetToken("");
      setNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#f5f6f5] text-foreground">
      <header className="border-b border-white/10 bg-nocturne text-white">
        <div className="container-x flex h-16 items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/ascent-emblem.svg" alt="Ascent official emblem" className="h-9 w-auto" />
            <div>
              <p className="text-[15px] font-bold text-white">ASCENT Administration</p>
              <p className="text-[11px] text-champagne">Secure Event &amp; Financial Operations</p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-3 py-1.5 text-[13px] font-medium text-white hover:border-champagne hover:text-champagne"
          >
            <ArrowLeft className="size-3.5" />
            <span>Public Website</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-lg border border-hairline bg-white p-7 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-emerald">
            <Shield className="size-4" aria-hidden />
            <span className="text-[12px] font-bold tracking-wider uppercase">
              Authorized Staff Access Only
            </span>
          </div>

          <h1 className="mt-2.5 text-[24px] font-bold text-nocturne">
            {mode === "login"
              ? "Administrator Sign In"
              : mode === "forgot"
              ? "Request Password Reset"
              : "Complete Password Reset"}
          </h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground">
            {mode === "login"
              ? "Sign in with your provisioned ASCENT administrator email and password."
              : mode === "forgot"
              ? "Enter your administrator email address to initiate a password reset."
              : "Enter the reset token provided to you along with a new strong password."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-medium text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mt-4 flex items-start gap-2 rounded-md border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-medium text-emerald">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{notice}</span>
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-[13.5px] font-semibold text-nocturne">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@ascentecoresorts.in"
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[14.5px] text-nocturne"
                />
              </div>
              <div>
                <label htmlFor="admin-password" className="block text-[13.5px] font-semibold text-nocturne">
                  Password
                </label>
                <input
                  id="admin-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[14.5px] text-nocturne"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                data-testid="admin-login-submit"
                className="btn-primary h-11 w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <Lock className="size-4" />
                    <span>Sign In to Admin Console</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-2 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("forgot");
                  }}
                  className="font-medium text-emerald hover:underline"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("reset");
                  }}
                  className="font-medium text-muted-foreground hover:text-nocturne"
                >
                  Have a reset token?
                </button>
              </div>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="mt-6 space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-[13.5px] font-semibold text-nocturne">
                  Administrator Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[14.5px]"
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary h-11 w-full">
                {loading ? "Submitting..." : "Request Reset"}
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="w-full text-center text-[13px] font-medium text-muted-foreground hover:text-nocturne"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {mode === "reset" && (
            <form onSubmit={handleReset} className="mt-6 space-y-4">
              <div>
                <label htmlFor="reset-token" className="block text-[13.5px] font-semibold text-nocturne">
                  Reset Token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 font-mono text-[13.5px]"
                />
              </div>
              <div>
                <label htmlFor="reset-new-pw" className="block text-[13.5px] font-semibold text-nocturne">
                  New Password (min 8 chars)
                </label>
                <input
                  id="reset-new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[14.5px]"
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary h-11 w-full">
                <KeyRound className="size-4" />
                <span>{loading ? "Updating..." : "Update Password"}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="w-full text-center text-[13px] font-medium text-muted-foreground hover:text-nocturne"
              >
                Back to Sign In
              </button>
            </form>
          )}

          <p className="mt-6 border-t border-hairline pt-4 text-[12px] text-muted-foreground">
            Protected by HTTP-only session cookies, CSRF validation, IP rate limiting, account lockout, and immutable audit logging. No public registration is permitted.
          </p>
        </div>
      </main>
    </div>
  );
}
