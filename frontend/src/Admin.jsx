import { useCallback, useEffect, useRef, useState } from "react";
import { request, postJSON } from "./api";
import "./admin.css";

const PAGE_SIZE = 25;

const FEATURE_LABELS = {
  interview: "Mock interviews",
  resume: "Resume analyses",
  job_match: "Job matches",
  roadmap: "Roadmaps",
};

const FILTERS = [
  ["all", "All"],
  ["active", "Active"],
  ["unverified", "Unverified"],
  ["disabled", "Disabled"],
];

const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString(undefined, { dateStyle: "medium" });
};

const fmtDay = (iso) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

function Stat({ label, value, tone }) {
  return (
    <div className={`adm-stat ${tone ? `adm-stat-${tone}` : ""}`}>
      <b>{value ?? "-"}</b>
      <span>{label}</span>
    </div>
  );
}

function Bars({ title, series }) {
  const max = Math.max(1, ...series.map((point) => point.count));
  const total = series.reduce((sum, point) => sum + point.count, 0);
  const first = series[0];
  const last = series[series.length - 1];

  return (
    <div className="ra-card adm-card">
      <div className="adm-card-top">
        <h3>{title}</h3>
        <span>
          {total} in {series.length} days
        </span>
      </div>
      <div className="adm-bars" role="img" aria-label={`${title}: ${total} in the last ${series.length} days`}>
        {series.map((point) => (
          <div key={point.date} className="adm-bar-col" title={`${fmtDay(point.date)}: ${point.count}`}>
            <i style={{ height: `${Math.max(4, (point.count / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      {first && last && (
        <div className="adm-axis" aria-hidden="true">
          <span>{fmtDay(first.date)}</span>
          <span>Peak {max === 1 && total === 0 ? 0 : max}</span>
          <span>{fmtDay(last.date)}</span>
        </div>
      )}
    </div>
  );
}

function UsageList({ title, data }) {
  const entries = Object.entries(FEATURE_LABELS).map(([key, label]) => [label, data?.[key] || 0]);
  return (
    <div className="ra-card adm-card">
      <h3>{title}</h3>
      <ul className="adm-list">
        {entries.map(([label, count]) => (
          <li key={label}>
            <span>{label}</span>
            <b>{count}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusTag({ user }) {
  if (!user.is_active) return <span className="adm-tag adm-tag-bad">disabled</span>;
  if (!user.is_email_verified) return <span className="adm-tag adm-tag-warn">unverified</span>;
  return <span className="adm-tag adm-tag-ok">active</span>;
}

export default function Admin({ user }) {
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState("");
  const [statsLoading, setStatsLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState({ users: [], total: 0 });
  const [listError, setListError] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const alive = useRef(true);
  const statsReq = useRef(0);
  const listReq = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadStats = useCallback(async () => {
    const id = ++statsReq.current;
    setStatsLoading(true);
    setStatsError("");
    try {
      const data = await request("/api/admin/stats");
      if (alive.current && id === statsReq.current) setStats(data);
    } catch (err) {
      if (alive.current && id === statsReq.current) setStatsError(err.message);
    } finally {
      if (alive.current && id === statsReq.current) setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // wait a moment after typing before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setOffset(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const loadUsers = useCallback(async () => {
    const id = ++listReq.current; // only the newest request may update the screen
    setListLoading(true);
    setListError("");
    try {
      const params = new URLSearchParams({ limit: PAGE_SIZE, offset });
      if (query) params.set("q", query);
      if (status !== "all") params.set("status", status);
      const data = await request(`/api/admin/users?${params}`);
      if (!alive.current || id !== listReq.current) return;
      if (data.users.length === 0 && offset > 0 && data.total > 0) {
        setOffset(Math.max(0, (Math.ceil(data.total / PAGE_SIZE) - 1) * PAGE_SIZE)); // page no longer exists
        return;
      }
      setList(data);
    } catch (err) {
      if (alive.current && id === listReq.current) setListError(err.message);
    } finally {
      if (alive.current && id === listReq.current) setListLoading(false);
    }
  }, [query, status, offset]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function toggle(target) {
    const disabling = target.is_active;
    const ok = window.confirm(
      disabling
        ? `Disable ${target.email}? They will be logged out immediately.`
        : `Enable ${target.email} again?`
    );
    if (!ok) return;

    setBusyId(target.id);
    setListError("");
    try {
      await postJSON(`/api/admin/users/${target.id}/status`, { is_active: !disabling });
      await Promise.all([loadUsers(), loadStats()]);
    } catch (err) {
      if (alive.current) setListError(err.message);
    } finally {
      if (alive.current) setBusyId(null);
    }
  }

  function changeStatus(next) {
    setStatus(next);
    setOffset(0);
  }

  function refreshAll() {
    loadStats();
    loadUsers();
  }

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const from = list.total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, list.total);

  return (
    <section className="ra-section adm">
      <div className="adm-wrap">
        <header className="adm-head">
          <div>
            <p className="eyebrow">OWNER ONLY</p>
            <h2>Admin dashboard</h2>
            <p className="adm-muted">Signed in as {user?.email}</p>
          </div>
          <button
            type="button"
            className="button button-quiet adm-small"
            onClick={refreshAll}
            disabled={statsLoading || listLoading}
          >
            {statsLoading || listLoading ? "Refreshing..." : "Refresh"}
          </button>
        </header>

        {statsError && (
          <div className="adm-alert" role="alert">
            <span>{statsError}</span>
            <button type="button" className="button button-quiet adm-small" onClick={loadStats}>
              Try again
            </button>
          </div>
        )}

        {!stats && statsLoading && <p className="adm-muted" aria-live="polite">Loading dashboard...</p>}

        {stats && (
          <>
            <div className="adm-stats">
              <Stat label="Total users" value={stats.users.total} />
              <Stat label="Verified" value={stats.users.verified} />
              <Stat label="Active accounts" value={stats.users.active} />
              <Stat label="New today" value={stats.users.new_today} />
              <Stat label="New (7 days)" value={stats.users.new_7d} />
              <Stat label="Interviews done" value={stats.interviews.completed} />
              <Stat label="In progress" value={stats.interviews.in_progress} />
              <Stat
                label="Average score"
                value={stats.interviews.average_score === null ? "-" : `${stats.interviews.average_score}%`}
              />
            </div>

            <div className="adm-grid-2">
              <Bars title="Sign-ups per day" series={stats.signups_by_day} />
              <Bars title="Interviews completed per day" series={stats.interviews_by_day} />
            </div>

            <div className="adm-grid-3">
              <UsageList title="AI calls, last 24 hours" data={stats.ai_usage.last_24h} />
              <UsageList title="AI calls, last 7 days" data={stats.ai_usage.last_7d} />
              <div className="ra-card adm-card">
                <h3>Most practised roles</h3>
                {stats.top_roles.length === 0 ? (
                  <p className="adm-muted">No interviews yet.</p>
                ) : (
                  <ul className="adm-list">
                    {stats.top_roles.map((item) => (
                      <li key={item.role}>
                        <span>{item.role}</span>
                        <b>{item.count}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}

        <div className="ra-card adm-card adm-users">
          <div className="adm-users-top">
            <h3>Users</h3>
            <span className="adm-muted" aria-live="polite">
              {listLoading ? "Loading..." : `${list.total} found`}
            </span>
          </div>

          <div className="adm-tools">
            <input
              className="ra-input adm-search"
              type="search"
              placeholder="Search by name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={100}
              aria-label="Search users"
            />
            <div className="adm-filters" role="group" aria-label="Filter users">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={status === value ? "on" : ""}
                  aria-pressed={status === value}
                  onClick={() => changeStatus(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {listError && (
            <div className="adm-alert" role="alert">
              <span>{listError}</span>
              <button type="button" className="button button-quiet adm-small" onClick={loadUsers}>
                Try again
              </button>
            </div>
          )}

          <div className={`adm-table-wrap ${listLoading ? "is-loading" : ""}`}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Interviews</th>
                  <th scope="col">AI (24h)</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="adm-sr">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.users.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Name" className="adm-name">
                      {u.name} {u.is_admin && <span className="adm-tag">admin</span>}
                    </td>
                    <td data-label="Email" className="adm-email">{u.email}</td>
                    <td data-label="Joined">{fmtDate(u.created_at)}</td>
                    <td data-label="Interviews">{u.interviews}</td>
                    <td data-label="AI (24h)">{u.ai_uses_24h}</td>
                    <td data-label="Status">
                      <StatusTag user={u} />
                    </td>
                    <td className="adm-action">
                      {!u.is_admin && (
                        <button
                          type="button"
                          className={`button button-quiet adm-small ${u.is_active ? "adm-danger" : ""}`}
                          onClick={() => toggle(u)}
                          disabled={busyId === u.id}
                          aria-label={`${u.is_active ? "Disable" : "Enable"} ${u.email}`}
                        >
                          {busyId === u.id ? "..." : u.is_active ? "Disable" : "Enable"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!listLoading && list.users.length === 0 && (
                  <tr className="adm-empty">
                    <td colSpan={7}>No users found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="adm-pager">
            <span className="adm-muted">
              {from}-{to} of {list.total} &middot; page {page} of {pages}
            </span>
            <div>
              <button
                type="button"
                className="button button-quiet adm-small"
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                disabled={offset === 0 || listLoading}
              >
                Previous
              </button>
              <button
                type="button"
                className="button button-quiet adm-small"
                onClick={() => setOffset(offset + PAGE_SIZE)}
                disabled={offset + PAGE_SIZE >= list.total || listLoading}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
