import { useState, useEffect } from "react";
import { API_URL } from "./api";
import PasswordInput from "./PasswordInput";

export default function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [otpStep, setOtpStep] = useState(false);
  const [verified, setVerified] = useState(false);
  // Forgot password: "" (not resetting) -> "email" (ask email) -> "code" (code + new password)
  const [resetStep, setResetStep] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [resendCountdown, setResendCountdown] = useState(0);

  const resetting = resetStep !== "";
  const codeStep = otpStep || resetStep === "code";

  useEffect(() => {
    if (!codeStep || resendCountdown <= 0) return;

    const timer = setInterval(() => {
      setResendCountdown((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [codeStep, resendCountdown]);

  async function apiRequest(endpoint, body) {
    const response = await fetch(`${API_URL}/api/auth/${endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      /* non-JSON response */
    }

    if (!response.ok) {
      let detail = "Something went wrong. Please try again.";
      if (data && typeof data.detail === "string") {
        detail = data.detail;
      } else if (data && Array.isArray(data.detail)) {
        const first = data.detail.map((d) => d.msg).filter(Boolean)[0];
        if (first) detail = first.replace(/^Value error, /, "");
      }
      const failure = new Error(detail);
      failure.status = response.status;
      throw failure;
    }

    return data;
  }

  function leaveReset(nextMessage = "") {
    setResetStep("");
    setOtp("");
    setNewPassword("");
    setError("");
    setMessage(nextMessage);
    setResendCountdown(0);
    setMode("login");
  }

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      // FORGOT PASSWORD - step 1: send the code
      if (resetStep === "email") {
        const data = await apiRequest("forgot-password", {
          email: email.trim().toLowerCase()
        });

        setResetStep("code");
        setResendCountdown(60);
        setMessage(
          data.message ||
            "If an account exists for this email, a reset code has been sent."
        );
        return;
      }

      // FORGOT PASSWORD - step 2: code + new password
      if (resetStep === "code") {
        const data = await apiRequest("reset-password", {
          email: email.trim().toLowerCase(),
          code: otp.trim(),
          new_password: newPassword
        });

        setPassword("");
        leaveReset(
          data.message ||
            "Password updated. Please login with your new password."
        );
        return;
      }

      // VERIFY EMAIL OTP
      if (otpStep) {
        await apiRequest("verify-otp", {
          email: email.trim().toLowerCase(),
          code: otp.trim()
        });

        setOtpStep(false);
        setVerified(true);
        setOtp("");
        setPassword("");
        setResendCountdown(0);
        return;
      }

      // REGISTER
      if (mode === "register") {
        if (password !== confirmPassword) {
          setError("The two passwords do not match. Please type them again.");
          return;
        }

        const data = await apiRequest("register", {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password
        });

        setOtpStep(true);
        setConfirmPassword("");
        setResendCountdown(60);

        setMessage(
          data.message || "Verification code sent to your email."
        );
        return;
      }

      // LOGIN
      const data = await apiRequest("login", {
        email: email.trim().toLowerCase(),
        password
      });

      onLogin(data);

    } catch (err) {
      if (mode === "login" && !otpStep && !resetting && err.status === 403 && /verify your email/i.test(err.message)) {
        await continueVerification();
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  // The password was right but the email was never verified: do not leave the person stuck.
  // Open the code screen and send a fresh code (if one was sent a moment ago, the old one still works).
  async function continueVerification() {
    const address = email.trim().toLowerCase();
    setOtpStep(true);
    setOtp("");
    setError("");

    try {
      await apiRequest("resend-otp", { email: address });
      setResendCountdown(60);
      setMessage("Your email is not verified yet. We sent a new 6-digit code to your inbox.");
    } catch (err) {
      setMessage(
        err.status === 429
          ? "Your email is not verified yet. Enter the code we sent you a moment ago."
          : ""
      );
      if (err.status !== 429) setError(err.message);
    }
  }

  // RESEND CODE (email verification or password reset)
  async function resendCode() {
    if (loading || resendCountdown > 0) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const endpoint = resetStep === "code" ? "forgot-password" : "resend-otp";
      const data = await apiRequest(endpoint, {
        email: email.trim().toLowerCase()
      });

      setResendCountdown(60);

      setMessage(
        data.message || "A new verification code has been sent."
      );

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // EMAIL VERIFICATION SUCCESS SCREEN
  if (verified) {
    return (
      <section
        className="ra-section"
        style={{ display: "block", maxWidth: 520 }}
      >
        <div className="ra-card">
          <span className="ra-label">PREPMATE AI ACCOUNT</span>

          <h2>Email Verified Successfully!</h2>

          <p>
            Your email address has been verified successfully.
            Your account is now ready. Please login to continue.
          </p>

          <button
            className="ra-button"
            type="button"
            onClick={() => {
              setVerified(false);
              setMode("login");
              setError("");
              setMessage(
                "Email verified successfully! Please login to continue."
              );
            }}
          >
            Go to Login
          </button>
        </div>
      </section>
    );
  }

  const heading = resetStep === "email"
    ? "Forgot Your Password?"
    : resetStep === "code"
      ? "Reset Your Password"
      : otpStep
        ? "Verify Your Email"
        : mode === "login"
          ? "Welcome Back"
          : "Create Your Account";

  const subheading = resetStep === "email"
    ? "Enter your account email and we will send you a 6-digit reset code."
    : resetStep === "code"
      ? `Enter the 6-digit code sent to ${email} and choose a new password.`
      : otpStep
        ? `Enter the 6-digit verification code sent to ${email}.`
        : mode === "login"
          ? "Login to continue your career preparation."
          : "Create your personal career preparation account.";

  const submitLabel = loading
    ? "Please wait..."
    : resetStep === "email"
      ? "Send Reset Code"
      : resetStep === "code"
        ? "Update Password"
        : otpStep
          ? "Verify Email"
          : mode === "login"
            ? "Login"
            : "Create Account";

  const submitDisabled =
    loading ||
    (mode === "register" && !codeStep && !resetting && password.length > 0 && password.length < 8) ||
    (codeStep && otp.length !== 6) ||
    (resetStep === "code" && newPassword.length < 8);

  // MAIN LOGIN / SIGNUP / OTP / RESET SCREEN
  return (
    <section
      className="ra-section"
      style={{ display: "block", maxWidth: 520 }}
    >
      <div className="ra-card">
        <span className="ra-label">PREPMATE AI ACCOUNT</span>

        <h2>{heading}</h2>

        <p>{subheading}</p>

        <form onSubmit={submit}>
          {/* FULL NAME */}
          {!codeStep && !resetting && mode === "register" && (
            <>
              <label className="ra-label" htmlFor="auth-name">Full Name</label>

              <input
                id="auth-name"
                className="ra-input"
                type="text"
                autoComplete="name"
                value={name}
                onChange={e => setName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            </>
          )}

          {/* EMAIL (login / register / forgot-password) */}
          {!codeStep && (
            <>
              <label className="ra-label" htmlFor="auth-email">Email Address</label>

              <input
                id="auth-email"
                className="ra-input"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </>
          )}

          {/* PASSWORD (login / register only) */}
          {!codeStep && !resetting && (
            <>
              <label className="ra-label" htmlFor="auth-password">Password</label>

              <PasswordInput
                id="auth-password"
                showStrength={mode === "register"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={mode === "register" ? 8 : 1}
                maxLength={128}
                autoComplete={
                  mode === "login"
                    ? "current-password"
                    : "new-password"
                }
                required
              />

              {mode === "register" && (
                <>
                  <label className="ra-label" htmlFor="auth-confirm">Confirm Password</label>

                  <PasswordInput
                    id="auth-confirm"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    maxLength={128}
                    autoComplete="new-password"
                    required
                  />

                  {confirmPassword.length > 0 && password !== confirmPassword && (
                    <p className="pw-caps" role="status">Passwords do not match yet.</p>
                  )}
                </>
              )}

              {mode === "login" && (
                <p style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => {
                      setResetStep("email");
                      setError("");
                      setMessage("");
                    }}
                  >
                    Forgot password?
                  </button>
                </p>
              )}
            </>
          )}

          {/* 6-DIGIT CODE */}
          {codeStep && (
            <>
              <label className="ra-label" htmlFor="auth-code">6-Digit Code</label>

              <input
                id="auth-code"
                className="ra-input"
                autoFocus
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter the code from your email"
                value={otp}
                onChange={e =>
                  setOtp(
                    e.target.value.replace(/\D/g, "").slice(0, 6)
                  )
                }
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </>
          )}

          {/* NEW PASSWORD (reset only) */}
          {resetStep === "code" && (
            <>
              <label className="ra-label" htmlFor="auth-new-password">New Password</label>

              <PasswordInput
                id="auth-new-password"
                showStrength
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                required
              />
            </>
          )}

          {/* ERROR AND SUCCESS MESSAGES */}
          {error && (
            <p className="ra-error" role="alert">
              {error}
            </p>
          )}

          {message && (
            <p className="x-ok" role="status">
              {message}
            </p>
          )}

          {/* TERMS (sign-up only) */}
          {mode === "register" && !codeStep && !resetting && (
            <p className="x-terms">
              By creating an account you agree to our{" "}
              <a href="#/terms">Terms</a> and{" "}
              <a href="#/privacy">Privacy Policy</a>.
            </p>
          )}

          {/* SUBMIT BUTTON */}
          <button
            className="ra-button"
            type="submit"
            disabled={submitDisabled}
          >
            {submitLabel}
          </button>
        </form>

        {/* CODE ACTIONS */}
        {codeStep && (
          <div style={{ marginTop: 20 }}>
            <button
              type="button"
              className="button button-quiet"
              onClick={resendCode}
              disabled={loading || resendCountdown > 0}
            >
              {loading
                ? "Please wait..."
                : resendCountdown > 0
                  ? `Resend code (${resendCountdown}s)`
                  : "Resend code"}
            </button>

            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                if (resetStep === "code") {
                  setResetStep("email");
                } else {
                  setOtpStep(false);
                }
                setOtp("");
                setNewPassword("");
                setError("");
                setMessage("");
                setResendCountdown(0);
              }}
              disabled={loading}
            >
              Back
            </button>
          </div>
        )}

        {/* BACK TO LOGIN (reset email step) */}
        {resetStep === "email" && (
          <p style={{ marginTop: 20 }}>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => leaveReset()}
              disabled={loading}
            >
              ← Back to login
            </button>
          </p>
        )}

        {/* LOGIN / SIGNUP SWITCH */}
        {!codeStep && !resetting && (
          <p style={{ marginTop: 20 }}>
            {mode === "login"
              ? "New to PrepMate AI? "
              : "Already have an account? "}

            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setConfirmPassword("");
                setError("");
                setMessage("");
              }}
            >
              {mode === "login" ? "Sign Up" : "Login"}
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
