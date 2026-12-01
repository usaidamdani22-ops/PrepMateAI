import { useState } from "react";
import { postForm } from "./api";
import { AILoader, Breakdown, FileDrop, RequirementList, Reveal, RoleInput, ScoreExplainer, ScoreRing, VerdictPill, useRoles } from "./ui";

export default function ResumeAnalyzer({ requireLogin }) {
  const roles = useRoles();
  const [role, setRole] = useState("AI/ML Engineer");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function handleAnalyze() {
    if (!requireLogin()) return;

    if (role.trim().length < 2) return setError("Please enter the role you are targeting.");
    if (!file) return setError("Please choose a PDF or DOCX file first.");
    if (!/\.(pdf|docx)$/i.test(file.name)) return setError("Only PDF and DOCX files are supported.");
    if (file.size > 5 * 1024 * 1024) return setError("Resume file must be 5 MB or smaller.");

    setLoading(true);
    setError("");
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("target_role", role.trim());

    try {
      setResult(await postForm("/api/analyze-resume", formData));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Reveal as="section" className="ra-section" id="resume-analyzer">
      <p className="eyebrow">RESUME ANALYZER · ROLE READINESS</p>
      <h2>See how your resume fits <span className="grad">your target role.</span></h2>
      <p className="mi-intro">Enter any role and upload your resume. We measure how well it covers the skills employers <em>generally</em> expect for that role. To check one specific job posting, use the Job Match tool below.</p>

      <div className="ra-card">
        <label className="ra-label" htmlFor="ra-role">Target role</label>
        <RoleInput id="ra-role" value={role} onChange={(v) => { setRole(v); setError(""); }} roles={roles} />

        <label className="ra-label" htmlFor="ra-file">Resume (PDF or DOCX)</label>
        <FileDrop id="ra-file" file={file} onFile={(f) => { setFile(f); setError(""); setResult(null); }} />

        <button className="ra-button" onClick={handleAnalyze} disabled={loading}>
          {loading ? "Analyzing..." : "Analyze my resume →"}
        </button>

        {loading && <AILoader messages={[`Reading your resume...`, `Mapping skills for ${role.trim() || "your role"}...`, "Preparing your report..."]} />}
        {error && <p className="ra-error" role="alert">{error}</p>}
      </div>

      {result && (
        <div className="ra-card ra-result mi-results">
          <div className="result-head">
            <ScoreRing value={result.match_score} label="role readiness" />
            <div>
              <p className="eyebrow">YOUR RESULT</p>
              <h3 className="result-title">{result.match_score}% ready for {result.role}</h3>
              <VerdictPill verdict={result.verdict} />
              <p className="ra-meta">{result.filename} · {result.word_count} words</p>
            </div>
          </div>

          <Breakdown data={result.breakdown} />

          <h3>Matched skills</h3>
          <div className="ra-chips">
            {result.matched_skills.length === 0 && <span className="ra-none">None found</span>}
            {result.matched_skills.map((s) => <span key={s} className="ra-chip ra-good">{s}</span>)}
          </div>

          {result.partial_skills?.length > 0 && (
            <>
              <h3>Partially matched</h3>
              <div className="ra-chips">
                {result.partial_skills.map((sk) => <span key={sk} className="ra-chip ra-warn">{sk}</span>)}
              </div>
            </>
          )}

          <h3>Missing skills</h3>
          <div className="ra-chips">
            {result.missing_skills.length === 0 && <span className="ra-none">Nothing missing. Great!</span>}
            {result.missing_skills.map((s) => <span key={s} className="ra-chip ra-bad">{s}</span>)}
          </div>

          <RequirementList items={result.requirements} />

          <h3>All skills detected in your resume</h3>
          <div className="ra-chips">
            {result.skills_found.length === 0 && <span className="ra-none">No skills detected</span>}
            {result.skills_found.map((s) => <span key={s} className="ra-chip">{s}</span>)}
          </div>

          <ScoreExplainer>
            <p>
              This is a <b>general role score</b>. It can differ from the Job Match score because that tool uses
              the exact requirements written in one specific job posting.
            </p>
          </ScoreExplainer>
        </div>
      )}
    </Reveal>
  );
}
