import { useState } from "react";
import { postForm } from "./api";
import { AILoader, Breakdown, FileDrop, RequirementList, Reveal, ScoreExplainer, ScoreRing, VerdictPill } from "./ui";

function ListCard({ title, items, empty }) {
  return (
    <div className="ra-card">
      <h3>{title}</h3>
      {items?.length ? <ul className="mi-list">{items}</ul> : <p className="mi-meta">{empty}</p>}
    </div>
  );
}
export default function JobMatcher({ requireLogin }) {
  const [file, setFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!requireLogin()) return;

    setError("");
    setResult(null);

    if (!file) return setError("Please upload your resume first.");
    if (!/\.(pdf|docx)$/i.test(file.name)) return setError("Only PDF and DOCX files are supported.");
    if (file.size > 5 * 1024 * 1024) return setError("Resume file must be 5 MB or smaller.");
    if (!jobDescription.trim()) return setError("Please paste the job description.");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("job_description", jobDescription);

    setLoading(true);
    try {
      setResult(await postForm("/api/job-match", formData));
    } catch (err) {
      setError(err.message || "Job matching failed.");
    } finally {
      setLoading(false);
    }
  };

  const text = (arr) => (arr || []).map((item, i) => <li key={i}>{item}</li>);

  return (
    <Reveal as="section" className="ra-section" id="job-matcher">
      <p className="eyebrow">JOB MATCH · SPECIFIC JOB FIT</p>
      <h2>Find out how well your resume <span className="grad">matches a job.</span></h2>
      <p className="mi-intro">
        Paste one specific job posting. We extract its requirements and check your resume against each one. This is why the score can differ from the Resume Analyzer, which measures general readiness for a role.
      </p>

      <form className="ra-card" onSubmit={handleSubmit}>
        <label className="ra-label" htmlFor="job-resume">Upload Resume (PDF or DOCX)</label>
        <FileDrop id="job-resume" file={file} onFile={(f) => { setFile(f); setResult(null); setError(""); }} />

        <label className="ra-label" htmlFor="job-description">Job Description</label>
        <textarea
          id="job-description"
          className="mi-textarea"
          rows={9}
          maxLength={15000}
          placeholder="Paste the complete job description here..."
          value={jobDescription}
          onChange={(e) => { setJobDescription(e.target.value); setResult(null); }}
        />
        <p className="mi-meta">{jobDescription.length}/15000 characters</p>

        {error && <p className="ra-error" role="alert">{error}</p>}

        <button className="ra-button" type="submit" disabled={loading}>
          {loading ? "Analyzing your match..." : "Analyze Job Match →"}
        </button>

        {loading && (
          <AILoader messages={["Comparing your resume with the job requirements...", "Finding skill gaps...", "Writing your recommendations..."]} />
        )}
      </form>

      {result && (
        <div className="mi-results" style={{ marginTop: 25 }}>
          <div className="ra-card mi-overall-card">
            <p className="eyebrow">YOUR JOB COMPATIBILITY</p>
            <div className="result-head">
              <ScoreRing value={result.match_score} label="job fit" />
              <div>
                <h3 className="result-title">{result.job_title ? `Fit for ${result.job_title}` : "Resume Match Score"}</h3>
                <VerdictPill verdict={result.verdict} />
                <p className="result-summary" style={{ marginTop: 12 }}>{result.summary}</p>
              </div>
            </div>
            <Breakdown data={result.breakdown} />
            <RequirementList items={result.requirements} />
            <ScoreExplainer />
          </div>

          <ListCard
            title="Matched Skills"
            empty="No matched skills returned."
            items={result.matched_skills?.length ? result.matched_skills.map((item, i) => (
              <li key={i}><strong>{item.skill}</strong>{item.evidence && ` — ${item.evidence}`}</li>
            )) : null}
          />
          {result.partial_skills?.length > 0 && (
            <ListCard
              title="Partially Matched"
              empty=""
              items={result.partial_skills.map((item, i) => (
                <li key={i}><strong>{item.skill}</strong>{item.evidence && ` — ${item.evidence}`}</li>
              ))}
            />
          )}
          <ListCard
            title="Missing Skills"
            empty="No missing skills identified."
            items={result.missing_skills?.length ? result.missing_skills.map((item, i) => (
              <li key={i}>
                <strong>{item.skill}</strong>
                {item.priority && <span className={`prio prio-${String(item.priority).toLowerCase()}`}>{item.priority}</span>}
                {item.reason && ` — ${item.reason}`}
              </li>
            )) : null}
          />
          <ListCard title="Transferable Skills" empty="None listed." items={text(result.transferable_skills)} />
          <ListCard title="Experience Gaps" empty="No major gaps found." items={text(result.experience_gaps)} />
          <ListCard title="AI Recommendations" empty="No recommendations." items={text(result.recommendations)} />
        </div>
      )}
    </Reveal>
  );
}
