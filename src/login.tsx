import { useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import "./login.css";

interface LoginConfig {
  loginUrl: string;
  homeUrl: string;
  username: string;
  success?: string;
  errors: string[];
}

const configElement = document.getElementById("login-config");
const rootElement = document.getElementById("login-root");

if (configElement && rootElement) {
  const config = JSON.parse(configElement.textContent ?? "{}") as LoginConfig;
  createRoot(rootElement).render(<LoginPage config={config} />);
}

function LoginPage({ config }: { config: LoginConfig }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [username, setUsername] = useState(config.username);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.checkValidity()) {
      event.preventDefault();
      event.currentTarget.reportValidity();
      return;
    }
    setSubmitting(true);
  };

  return (
    <main className="login-shell">
      <section className="login-visual" aria-label="Mawethu Gym">
        <div className="visual-overlay" />
        <a className="login-logo" href={config.homeUrl}>
          <img src="/images/logo.jpg" alt="" />
          <span>MAWETHU <strong>GYM</strong></span>
        </a>
        <div className="visual-copy">
          <motion.p className="login-eyebrow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            STRONGER, TOGETHER
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .08 }}>
            Your fitness.<br />Your progress.<br /><span>Your community.</span>
          </motion.h1>
          <motion.p className="visual-description" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .18 }}>
            A local space to build strength, find your rhythm and keep showing up for yourself.
          </motion.p>
          <div className="visual-rule"><span /><small>MAWETHU GYM ACCESS</small></div>
        </div>
        <p className="visual-footer">Train with purpose. Keep moving forward.</p>
        <div className="visual-badge"><ShieldCheck size={17} /><span>MEMBER &amp; STAFF PORTAL</span></div>
      </section>

      <section className="login-panel">
        <div className="login-panel-top">
          <button type="button" className="theme-toggle" data-theme-toggle aria-label="Toggle light and dark mode" title="Toggle light and dark mode">Theme</button>
          <span className="login-secure"><LockKeyhole size={15} /> SECURE SIGN IN</span>
        </div>
        <motion.div className="login-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }}>
          <a className="login-logo mobile-login-logo" href={config.homeUrl}>
            <img src="/images/logo.jpg" alt="" />
            <span>MAWETHU <strong>GYM</strong></span>
          </a>
          <p className="login-eyebrow">YOUR GYM, ALL IN ONE PLACE</p>
          <h2>Welcome back.</h2>
          <p className="login-intro">Sign in with your staff username or member number/email and password.</p>
          {config.success && <div className="login-success" role="status">{config.success}</div>}

          <form action={config.loginUrl} method="post" className="login-form" onSubmit={handleSubmit}>
            <input type="hidden" name="__RequestVerificationToken" value={document.querySelector<HTMLInputElement>('input[name="__RequestVerificationToken"]')?.value ?? ""} />
            <div className="login-field">
              <label htmlFor="login-username">Username, member number or email</label>
              <input
                autoFocus
                autoComplete="username"
                id="login-username"
                name="username"
                placeholder="Enter your username or member number"
                required
                value={username}
                onChange={(event) => setUsername(event.currentTarget.value)}
              />
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="password-field">
                <input
                  autoComplete="current-password"
                  id="login-password"
                  name="password"
                  placeholder="Enter your password"
                  required
                  type={passwordVisible ? "text" : "password"}
                />
                <button type="button" className="password-toggle" aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(!passwordVisible)}>
                  {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <a className="forgot-password-link" href="/forgot-password">Forgot password?</a>

            {config.errors.length > 0 && (
              <div className="login-errors" role="alert" aria-live="assertive">
                {config.errors.map((error, index) => <p key={`${index}-${error}`}>{error}</p>)}
              </div>
            )}

            <button type="submit" className="login-submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
              {!submitting && <ArrowRight size={18} />}
            </button>
          </form>

          <a className="login-back-link" href={config.homeUrl}><ArrowLeft size={16} /> Back to Mawethu Gym</a>
        </motion.div>
        <p className="login-panel-footer">Need help accessing your account? Visit the gym front desk.</p>
      </section>
    </main>
  );
}
