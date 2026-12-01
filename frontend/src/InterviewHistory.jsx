import { useEffect, useMemo, useState } from "react";
import { request, sendJSON } from "./api";
import { ScoreRing } from "./ui";
import { downloadText, interviewToMarkdown, safeName } from "./exportReport";
import { downloadInterviewPdf } from "./exportPdf";

const fmt = (v) =>
  v ? new Date(v).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

const TABS = [
  ["all", "All"],
  ["completed", "Completed"],
  ["in_progress", "Incomplete"],
];

function Stat({ label, value, tone = "" }) {
  return (
    <div className={`hist-stat ${tone}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Trend({ points }) {
  if (points.length < 2) return null;
  const w = 560, h = 120, p = 14;
  const xs = (i) => p + (i * (w - p * 2)) / (points.length - 1);
  const ys = (v) => h - p - (v / 100) * (h - p * 2);
  const line = points.map((v, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  return (
    <div className="hist-trend">
      <div className="hist-trend-top"><strong>Score trend</strong><span>last {points.length} completed interviews</span></div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Score trend chart">
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b6cff" stopOpacity=".45" />
            <stop offset="1" stopColor="#8b6cff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${xs(points.length - 1)},${h - p} L${xs(0)},${h - p} Z`} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke="#2de2e6" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((v, i) => <circle key={i} cx={xs(i)} cy={ys(v)} r="4" fill="#fff" stroke="#8b6cff" strokeWidth="2" />)}
      </svg>
    </div>
  );
}

function Report({ item, onBack }) {
  const tone = (s) => (s >= 7 ? "good" : s >= 4 ? "mid" : "low");
  return (
    <div className="hist-report">
      <div className="hist-actions">
        <button className="ghost-btn" onClick={onBack}>← Back to history</button>
        <button
          className="ghost-btn"
          onClick={() => downloadInterviewPdf(item).catch(() => window.alert("Could not create the PDF. Please try again."))}
        >
          ⬇ Download PDF
        </button>
        <button
          className="ghost-btn"
          onClick={() => downloadText(`interview-${safeName(item.role)}-${safeName(item.level)}.md`, interviewToMarkdown(item))}
        >
          ⬇ Markdown
        </button>
      </div>

      <div className="ra-card">
        <p className="eyebrow">INTERVIEW REPORT · {fmt(item.completed_at || item.created_at)}</p>
        <div className="result-head">
          <ScoreRing value={item.total_score ?? 0} max={100} suffix="/100" label={`${item.role} · ${item.level}`} size={170} />
          <p className="result-summary">{item.overall_feedback}</p>
        </div>
        {[["Your strengths", item.overall_strengths], ["Areas to improve", item.overall_weaknesses], ["Recommendations", item.recommendations]].map(
          ([t, list]) => list?.length > 0 && (
            <div key={t}><h4>{t}</h4><ul className="mi-list">{list.map((v, i) => <li key={i}>{v}</li>)}</ul></div>
          )
        )}
      </div>

      <h3 className="mi-section-title">Question-by-question</h3>
      {(item.evaluations || []).map((e, i) => (
        <details className="ra-card hist-q" key={i}>
          <summary>
            <span>Q{i + 1}. {e.question}</span>
            <strong className={`score-badge ${tone(e.score ?? 0)}`}>{e.score ?? 0}/10</strong>
          </summary>
          <h4>Your answer</h4><p>{e.candidate_answer || "No answer available."}</p>
          <h4>AI feedback</h4><p>{e.feedback}</p>
          <h4>Ideal answer</h4><p>{e.better_answer}</p>
        </details>
      ))}
    </div>
  );
}

export default function InterviewHistory({ user, requireLogin }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("new");
  const [report, setReport] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await request("/api/interview/history");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) { requireLogin(); setLoading(false); return; }
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const done = items.filter((i) => i.status === "completed");
  const open = items.filter((i) => i.status !== "completed");
  const scores = done.map((i) => i.percentage ?? i.total_score ?? 0);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const best = scores.length ? Math.max(...scores) : 0;
  const trend = useMemo(
    () => [...done].sort((a, b) => new Date(a.completed_at || a.created_at) - new Date(b.completed_at || b.created_at)).slice(-10).map((i) => i.percentage ?? 0),
    [items] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const shown = useMemo(() => {
    let list = items.filter((i) => (tab === "all" ? true : tab === "completed" ? i.status === "completed" : i.status !== "completed"));
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((i) => `${i.role} ${i.level}`.toLowerCase().includes(q));
    return [...list].sort((a, b) =>
      sort === "score" ? (b.percentage ?? -1) - (a.percentage ?? -1) : new Date(b.created_at) - new Date(a.created_at)
    );
  }, [items, tab, query, sort]);

  async function openReport(id) {
    setBusyId(id);
    try { setReport(await request(`/api/interview/history/${id}`)); }
    catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  }

  function resume(id) {
    sessionStorage.setItem("prepmate_resume_interview", String(id));
    window.location.hash = "/interview";
  }

  async function remove(item) {
    if (!window.confirm(`Delete this ${item.role} interview? This cannot be undone.`)) return;
    setBusyId(item.id);
    try {
      await sendJSON("DELETE", `/api/interview/history/${item.id}`);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="hist-page">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h2>My <span className="grad">Interview History.</span></h2>

      {report ? (
        <Report item={report} onBack={() => setReport(null)} />
      ) : (
        <>
          {error && (
            <div className="ra-card"><p className="ra-error" role="alert">{error}</p><button className="ghost-btn" onClick={load}>Try again</button></div>
          )}

          {loading ? (
            <div className="ra-card"><h3>Loading your interviews...</h3></div>
          ) : (
            <>
              <div className="hist-stats">
                <Stat label="Total interviews" value={items.length} />
                <Stat label="Completed" value={done.length} tone="ok" />
                <Stat label="Incomplete" value={open.length} tone="warn" />
                <Stat label="Average score" value={`${avg}%`} />
                <Stat label="Best score" value={`${best}%`} tone="ok" />
              </div>

              <Trend points={trend} />

              {open.length > 0 && (
                <div className="hist-banner">
                  <span>⏸ You have <b>{open.length}</b> unfinished interview{open.length > 1 ? "s" : ""}.</span>
                  <button className="ghost-btn" onClick={() => setTab("in_progress")}>Show them</button>
                </div>
              )}

              <div className="hist-toolbar">
                <div className="hist-tabs" role="tablist">
                  {TABS.map(([k, label]) => (
                    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                      {label} <i>{k === "all" ? items.length : k === "completed" ? done.length : open.length}</i>
                    </button>
                  ))}
                </div>
                <input className="ra-input hist-search" placeholder="Search role or level…" value={query} onChange={(e) => setQuery(e.target.value)} />
                <select className="ra-input hist-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                  <option value="new">Newest first</option>
                  <option value="score">Highest score</option>
                </select>
              </div>

              {items.length === 0 ? (
                <div className="ra-card">
                  <h3>No interviews yet</h3>
                  <p>Start your first AI mock interview. Finished and unfinished interviews will both appear here.</p>
                  <a className="ra-button" href="#/interview">Start Mock Interview →</a>
                </div>
              ) : shown.length === 0 ? (
                <div className="ra-card"><p className="mi-meta">Nothing matches this filter.</p></div>
              ) : (
                <div className="hist-list">
                  {shown.map((item) => {
                    const complete = item.status === "completed";
                    const pct = complete ? item.percentage ?? 0 : Math.round((item.answered / (item.total_questions || 10)) * 100);
                    return (
                      <article className={`ra-card hist-item ${complete ? "is-done" : "is-open"}`} key={item.id}>
                        <div className="hist-item-top">
                          <div>
                            <h3>{item.role}</h3>
                            <p className="mi-meta">{item.level} · started {fmt(item.created_at)}</p>
                          </div>
                          <span className={`status-badge ${complete ? "ok" : "warn"}`}>{complete ? "Completed" : "Incomplete"}</span>
                        </div>

                        <div className="hist-progress">
                          <div className="ra-bar"><div className="ra-bar-fill" style={{ width: `${pct}%` }} /></div>
                          <span>
                            {complete
                              ? `Score ${item.percentage ?? 0}/100 · finished ${fmt(item.completed_at)}`
                              : `${item.answered}/${item.total_questions || 10} answered · last saved ${fmt(item.updated_at)}`}
                          </span>
                        </div>

                        {complete && item.overall_feedback && <p className="hist-snippet">{item.overall_feedback}</p>}

                        <div className="hist-actions">
                          {complete ? (
                            <button className="ra-button" disabled={busyId === item.id} onClick={() => openReport(item.id)}>
                              {busyId === item.id ? "Opening..." : "View full report"}
                            </button>
                          ) : (
                            <button className="ra-button" onClick={() => resume(item.id)}>Continue interview →</button>
                          )}
                          <button className="ghost-btn danger" disabled={busyId === item.id} onClick={() => remove(item)}>Delete</button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}