import { useEffect, useState } from "react";
import { postJSON } from "./api";
import { AILoader, Reveal, RoleInput, useRoles } from "./ui";
import { downloadText, roadmapToMarkdown, safeName } from "./exportReport";
import { downloadRoadmapPdf } from "./exportPdf";

// Old versions stored everyone's progress under one shared key on the browser.
const OLD_STORAGE_KEY = "prepmate_learning_progress";
const progressKey = (user) => `prepmate_learning_progress_${user?.id ?? "guest"}`;
const planKey = (user) => `prepmate_learning_plan_${user?.id ?? "guest"}`;

function TaskList({ title, items, phaseIndex, kind, completed, toggle }) {
  if (!items?.length) return null;
  return (
    <>
      <h4>{title}</h4>
      {items.map((item, index) => {
        const id = `phase-${phaseIndex}-${kind}-${index}`;
        return (
          <label key={id} className={`task ${completed[id] ? "done" : ""}`}>
            <input type="checkbox" checked={!!completed[id]} onChange={() => toggle(id)} />
            <span className="task-box" />
            <span className="task-text">{item}</span>
          </label>
        );
      })}
    </>
  );
}

export default function LearningRoadmap({ user, requireLogin }) {
  const storageKey = progressKey(user);
  const roles = useRoles();
  const [role, setRole] = useState("AI/ML Engineer");
  const [level, setLevel] = useState("Beginner");
  const [hours, setHours] = useState(2);
  const [skills, setSkills] = useState("Python, Machine Learning");
  // The plan itself is also kept (per user), so a refresh does not lose it
  const [roadmap, setRoadmap] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(planKey(user)) || "null");
      return saved && Array.isArray(saved.phases) ? saved : null;
    } catch {
      return null;
    }
  });
  const [completed, setCompleted] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch { return {}; }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(completed)); } catch { /* storage unavailable */ }
  }, [completed, storageKey]);

  useEffect(() => {
    try {
      if (roadmap) localStorage.setItem(planKey(user), JSON.stringify(roadmap));
      else localStorage.removeItem(planKey(user));
    } catch { /* storage unavailable */ }
  }, [roadmap, user]);

  useEffect(() => {
    try { localStorage.removeItem(OLD_STORAGE_KEY); } catch { /* storage unavailable */ }
  }, []);

async function generateRoadmap(e) {
  e.preventDefault();

  if (!requireLogin()) return;

  if (role.trim().length < 2) return setError("Please enter the role you want to become.");
    setLoading(true);
    setError("");
    setRoadmap(null);

    try {
      const data = await postJSON("/api/learning-roadmap", {
        target_role: role.trim(),
        current_level: level,
        available_hours: Math.max(1, Math.min(12, Number(hours) || 2)),
        current_skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
      });
      setRoadmap(data);
      setCompleted({});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const toggleTask = (id) => setCompleted((prev) => ({ ...prev, [id]: !prev[id] }));

  const tasks = roadmap?.phases?.flatMap((phase, p) => [
    ...(phase.topics || []).map((_, i) => `phase-${p}-topic-${i}`),
    ...(phase.projects || []).map((_, i) => `phase-${p}-project-${i}`),
  ]) || [];
  const total = tasks.length;
  const done = tasks.filter((id) => completed[id]).length;
  const percentage = total ? Math.round((done / total) * 100) : 0;

  return (
    <Reveal as="section" id="learning-roadmap" className="ra-section">
      <p className="eyebrow">CAREER PLANNING</p>
      <h2>AI Learning <span className="grad">Roadmap</span></h2>
      <p className="mi-intro">Tell us the role you want. Get a personalized step-by-step plan, then tick off your progress.</p>

      <div className="ra-card">
        <form onSubmit={generateRoadmap}>
          <label className="ra-label" htmlFor="rm-role">Target Career Role</label>
          <RoleInput id="rm-role" value={role} onChange={(v) => { setRole(v); setError(""); }} roles={roles} />

          <div className="form-row">
            <div>
              <label className="ra-label" htmlFor="rm-level">Current Level</label>
              <select id="rm-level" className="ra-input" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
            <div>
              <label className="ra-label" htmlFor="rm-hours">Daily Study Hours</label>
              <input id="rm-hours" className="ra-input" type="number" min="1" max="12" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
          </div>

          <label className="ra-label" htmlFor="rm-skills">Current Skills (comma separated)</label>
          <textarea id="rm-skills" className="mi-textarea" value={skills} onChange={(e) => setSkills(e.target.value)} />

          <button className="ra-button" disabled={loading}>
            {loading ? "Generating..." : "Generate My Roadmap →"}
          </button>
          {loading && <AILoader messages={[`Designing your ${role.trim() || "career"} roadmap...`, "Sequencing phases and projects...", "Adding resources and milestones..."]} />}
        </form>

        {error && <p className="ra-error" role="alert">{error}</p>}
      </div>

      {roadmap && (
        <div className="mi-results">
          <div className="ra-card progress-card-rm">
            <button
              type="button"
              className="ghost-btn"
              style={{ float: "right", marginLeft: 8 }}
              onClick={() => downloadText(`roadmap-${safeName(roadmap.target_role)}.md`, roadmapToMarkdown(roadmap, completed))}
            >
              ⬇ Markdown
            </button>
            <button
              type="button"
              className="ghost-btn"
              style={{ float: "right", marginLeft: 8 }}
              onClick={() => downloadRoadmapPdf(roadmap, completed).catch(() => window.alert("Could not create the PDF. Please try again."))}
            >
              ⬇ Download PDF
            </button>
            <button
              type="button"
              className="ghost-btn"
              style={{ float: "right" }}
              onClick={() => {
                if (window.confirm("Remove this roadmap and its progress from this device?")) {
                  setRoadmap(null);
                  setCompleted({});
                }
              }}
            >
              Clear roadmap
            </button>
            <span className="ra-label">YOUR LEARNING PROGRESS</span>
            <h3 className="result-title">{percentage}% Completed</h3>
            <p className="mi-meta">{done} of {total} tasks completed</p>
            <div className="ra-bar"><div className="ra-bar-fill" style={{ width: `${percentage}%` }} /></div>
          </div>

          <div className="ra-card mi-overall-card">
            <p className="eyebrow">YOUR PATH</p>
            <h3 className="result-title">{roadmap.target_role}</h3>
            <p className="result-summary">{roadmap.overview}</p>
            <span className="duration-pill">⏱ Estimated duration: {roadmap.duration}</span>
          </div>

          <div className="timeline">
            {roadmap.phases?.map((phase, phaseIndex) => (
              <div className="ra-card phase-card" key={phaseIndex}>
                <span className="phase-dot">{phaseIndex + 1}</span>
                <span className="ra-label">{phase.phase} · {phase.duration}</span>
                <h3>{phase.title}</h3>

                <TaskList title="Topics to Learn" items={phase.topics} phaseIndex={phaseIndex} kind="topic" completed={completed} toggle={toggleTask} />
                <TaskList title="Practice Projects" items={phase.projects} phaseIndex={phaseIndex} kind="project" completed={completed} toggle={toggleTask} />

                {phase.resources?.length > 0 && (
                  <>
                    <h4>Resources</h4>
                    <div className="ra-chips">{phase.resources.map((r, i) => <span key={i} className="ra-chip">{r}</span>)}</div>
                  </>
                )}
                {phase.milestone && <p className="milestone"><strong>🏁 Milestone:</strong> {phase.milestone}</p>}
              </div>
            ))}
          </div>

          <div className="ra-card">
            <h3>Final Projects</h3>
            <ul className="mi-list">{roadmap.final_projects?.map((item, i) => <li key={i}>{item}</li>)}</ul>
            <h3>Career Tips</h3>
            <ul className="mi-list">{roadmap.career_tips?.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </div>
        </div>
      )}
    </Reveal>
  );
}
