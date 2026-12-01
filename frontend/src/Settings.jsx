import { useEffect, useState } from "react";
import { request, postJSON } from "./api";
import PasswordInput from "./PasswordInput";

function UsageRow({ item }) {
  const percent = item.unlimited
    ? 0
    : item.limit > 0
      ? Math.min(100, Math.round((item.used / item.limit) * 100))
      : 100;

  return (
    <div className="x-usage-row">
      <div className="x-usage-top">
        <span>{item.label}</span>
        <b>
          {item.unlimited
            ? "Unlimited"
            : `${item.used} / ${item.limit} used`}
        </b>
      </div>
      <div className="ra-bar" aria-hidden="true">
        <div className="ra-bar-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export default function Settings({ user, onSession, onLogout }) {
  const [usage, setUsage] = useState(null);
  const [usageError, setUsageError] = useState("");

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwDone, setPwDone] = useState("");

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteSure, setDeleteSure] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState("");

  useEffect(() => {
    let active = true;
    request("/api/account/usage")
      .then((data) => active && setUsage(data.usage))
      .catch((err) => active && setUsageError(err.message));
    return () => {
      active = false;
    };
  }, []);

  async function changePassword(e) {
    e.preventDefault();
    setPwError("");
    setPwDone("");

    if (next.length < 8) return setPwError("Your new password must be at least 8 characters.");
    if (next !== confirm) return setPwError("The new password and its confirmation do not match.");

    setPwBusy(true);
    try {
      const data = await postJSON("/api/account/change-password", {
        current_password: current,
        new_password: next,
      });
      onSession?.(data); // keeps this device logged in with the new session
      setPwDone(data.message || "Password changed.");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  }

  async function deleteAccount(e) {
    e.preventDefault();
    setDelError("");

    if (!deleteSure) return setDelError("Please tick the box to confirm.");

    setDelBusy(true);
    try {
      await postJSON("/api/account/delete", { password: deletePassword });
      try {
        localStorage.removeItem(`prepmate_learning_progress_${user?.id}`);
        localStorage.removeItem(`prepmate_learning_plan_${user?.id}`);
      } catch {
        /* storage unavailable */
      }
      onLogout?.();
    } catch (err) {
      setDelError(err.message);
      setDelBusy(false);
    }
  }

  return (
    <section className="ra-section x-narrow">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h2>Settings</h2>

      <div className="ra-card">
        <h3>Profile</h3>
        <p className="x-muted">
          {user?.name} · {user?.email}
        </p>
      </div>

      <div className="ra-card x-gap">
        <h3>Today&apos;s AI allowance</h3>
        <p className="x-muted">
          Each AI tool has a daily limit. It uses a rolling 24 hours, so a slot
          comes back 24 hours after you used it.
        </p>
        {usageError && <p className="ra-error" role="alert">{usageError}</p>}
        {!usage && !usageError && <p className="x-muted">Loading...</p>}
        {usage && Object.entries(usage).map(([key, item]) => <UsageRow key={key} item={item} />)}
      </div>

      <form className="ra-card x-gap" onSubmit={changePassword}>
        <h3>Change password</h3>

        <label className="ra-label" htmlFor="pw-current">Current password</label>
        <PasswordInput
          id="pw-current"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          maxLength={128}
          required
        />

        <label className="ra-label" htmlFor="pw-new">New password</label>
        <PasswordInput
          id="pw-new"
          showStrength
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          minLength={8}
          maxLength={128}
          required
        />

        <label className="ra-label" htmlFor="pw-confirm">Confirm new password</label>
        <PasswordInput
          id="pw-confirm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          maxLength={128}
          required
        />

        {pwError && <p className="ra-error" role="alert">{pwError}</p>}
        {pwDone && <p className="x-ok" role="status">{pwDone}</p>}

        <button className="ra-button" type="submit" disabled={pwBusy}>
          {pwBusy ? "Please wait..." : "Update password"}
        </button>
      </form>

      <form className="ra-card x-gap x-danger" onSubmit={deleteAccount}>
        <h3>Delete my account</h3>
        <p className="x-muted">
          This permanently deletes your account, your interview history and your
          usage records. It cannot be undone.
        </p>

        <label className="ra-label" htmlFor="del-pw">Enter your password to confirm</label>
        <PasswordInput
          id="del-pw"
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
          autoComplete="current-password"
          maxLength={128}
          required
        />

        <label className="x-check">
          <input
            type="checkbox"
            checked={deleteSure}
            onChange={(e) => setDeleteSure(e.target.checked)}
          />
          <span>I understand that my data will be deleted permanently.</span>
        </label>

        {delError && <p className="ra-error" role="alert">{delError}</p>}

        <button className="ra-button x-danger-btn" type="submit" disabled={delBusy}>
          {delBusy ? "Deleting..." : "Delete my account"}
        </button>
      </form>
    </section>
  );
}
