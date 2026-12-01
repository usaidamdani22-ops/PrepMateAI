import { useEffect, useRef, useState } from "react";
import { postJSON, request, sendJSON } from "./api";
import { AILoader, RoleInput, ScoreRing, useRoles } from "./ui";
import { downloadText, interviewToMarkdown, safeName } from "./exportReport";
import { downloadInterviewPdf } from "./exportPdf";

const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const TOTAL_QUESTIONS = 10;

const post = (path, body) => postJSON(`/api/interview/${path}`, body);

function Dots({ n, cur, set, done = () => false }) {
  return (
    <div className="q-dots" role="tablist" aria-label="Questions">
      {Array.from({ length: n }, (_, i) => (
        <button key={i} type="button" role="tab" aria-selected={i === cur} className={`q-dot ${i === cur ? "on" : ""} ${done(i) ? "done" : ""}`} onClick={() => set(i)}>{i + 1}</button>
      ))}
    </div>
  );
}

function Pager({ cur, set, n, last }) {
  return (
    <div className="pager">
      <button type="button" className="ghost-btn" disabled={cur === 0} onClick={() => set(cur - 1)}>← Previous</button>
      <span>{cur + 1} / {n}</span>
      <button type="button" className="ghost-btn" disabled={cur === n - 1} onClick={() => set(cur + 1)}>{last || "Next →"}</button>
    </div>
  );
}

function FeedbackList({ title, items, className = "" }) {
  if (!Array.isArray(items) || !items.length) return null;
  return (
    <div className={className}>
      <h4>{title}</h4>
      <ul className="mi-list">
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </div>
  );
}

export default function MockInterview({ requireLogin }) {
  const roles = useRoles();
  const [role, setRole] = useState("AI/ML Engineer");
  const [activeRole, setActiveRole] = useState("AI/ML Engineer");
  const [level, setLevel] = useState("Beginner");

  const [stage, setStage] = useState("setup");
  const [cur, setCur] = useState(0);
  const [interviewId, setInterviewId] = useState(null);
  const [draft, setDraft] = useState("");
  const [rcur, setRcur] = useState(0);
  const sectionRef = useRef(null);
  const questionRefs = useRef([]);

  const [showValidation, setShowValidation] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [savingInterview, setSavingInterview] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState([]);
  const [error, setError] = useState("");

  async function startInterview() {
    if (!requireLogin()) return;

    const chosen = role.trim();
    if (chosen.length < 2) return setError("Please enter the role you are interviewing for.");

    setShowValidation(false);
    setLoading(true);
    setLoadingMessages([
      `Researching what ${chosen} interviews look like...`,
      `Preparing 10 ${level.toLowerCase()}-level questions...`,
      "Almost ready...",
    ]);
    setError("");
    setResult(null);
    setSaveMessage("");
    setSavingInterview(false);
    setAnswers({});
    setCur(0);

    try {
      const data = await post("questions", { role: chosen, level });
      setActiveRole(data.role || chosen);
      setQuestions(data.questions);
      setInterviewId(data.interview_id || null);  
      setAnswers(Object.fromEntries(data.questions.map((_, index) => [index, ""])));
      setStage("interview");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMessages([]);
    }
  }

  function updateAnswer(index, value) {
    setAnswers((prev) => ({ ...prev, [index]: value }));
  }

  async function submitAllAnswers() {
    if (!requireLogin()) return;

    const missingIndexes = questions.map((_, i) => i).filter((i) => !(answers[i] || "").trim());

    setShowValidation(true);
    setError("");

    if (questions.length !== TOTAL_QUESTIONS) {
      setError("The interview questions are incomplete. Please start a new interview.");
      return;
    }

    if (missingIndexes.length > 0) {
      const first = missingIndexes[0];
      setCur(first);
      questionRefs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" });
      questionRefs.current[first]?.querySelector("textarea")?.focus({ preventScroll: true });
      setError(`${missingIndexes.length} question(s) still need an answer. Please complete all questions.`);
      return;
    }

    if (!interviewId) {
      setError("This interview could not be found on the server. Please start a new interview.");
      return;
    }

    // Only the answers are sent. The server keeps the questions, scores the answers and saves the result.
    const answerList = questions.map((_, index) => answers[index].trim());

    questionRefs.current[0]?.scrollIntoView({ behavior: "smooth", block: "start" });

    setLoading(true);
    setLoadingMessages([
      "Reading all 10 of your answers...",
      "Scoring each answer against ideal responses...",
      "Writing your personalised feedback...",
    ]);

    try {
      const data = await post("evaluate-batch", { interview_id: interviewId, answers: answerList });

      if (!data || !Array.isArray(data.evaluations) || data.evaluations.length !== TOTAL_QUESTIONS) {
        throw new Error("The evaluation was incomplete. Please try again.");
      }

      setResult(data);
      setRcur(0);
      setStage("results");
      setSavingInterview(false);
      setSaveMessage(data.saved ? "Interview saved successfully!" : "");

    } catch (err) {
      setError(err.message || "Could not evaluate your answers.");
    } finally {
      setLoading(false);
      setLoadingMessages([]);
    }
  }

  function restart() {
    setQuestions([]);
    setAnswers({});
    setResult(null);
    setError("");
    setSaveMessage("");
    setSavingInterview(false);
    setShowValidation(false);
    setCur(0); setRcur(0);
    setInterviewId(null);
    setDraft("");
    setStage("setup");
  }

  // Reopen an unfinished interview from My History
  useEffect(() => {
    const id = sessionStorage.getItem("prepmate_resume_interview");
    if (!id) return;
    sessionStorage.removeItem("prepmate_resume_interview");
    setLoading(true);
    setLoadingMessages(["Loading your unfinished interview..."]);
    request(`/api/interview/history/${id}`)
      .then((d) => {
        if (d.status === "completed" || !Array.isArray(d.questions) || d.questions.length !== TOTAL_QUESTIONS) {
          throw new Error("This interview can no longer be resumed.");
        }
        setRole(d.role);
        setActiveRole(d.role);
        setLevel(d.level);
        setQuestions(d.questions);
        setAnswers(Object.fromEntries(d.questions.map((_, i) => [i, (d.answers || [])[i] || ""])));
        setCur(Math.min(d.current_question || 0, TOTAL_QUESTIONS - 1));
        setInterviewId(d.id);
        setStage("interview");
      })
      .catch((err) => setError(err.message))
      .finally(() => { setLoading(false); setLoadingMessages([]); });
  }, []);

  const payloadAnswers = () => questions.map((_, i) => answers[i] || "");

  // Answers are saved automatically
  useEffect(() => {
    // Not while the answers are being scored: the server locks the interview then.
    if (stage !== "interview" || !interviewId || loading) return;
    setDraft("saving");
    const t = setTimeout(async () => {
      try {
        await sendJSON("PUT", `/api/interview/progress/${interviewId}`, { answers: payloadAnswers(), current_question: cur });
        setDraft("saved");
      } catch {
        setDraft("error");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [answers, cur, stage, interviewId, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Warn before closing the tab while an interview with unsaved typing is open
  useEffect(() => {
    if (stage !== "interview" || draft !== "saving") return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stage, draft]);

  async function saveAndExit() {
    try {
      if (interviewId) await sendJSON("PUT", `/api/interview/progress/${interviewId}`, { answers: payloadAnswers(), current_question: cur });
      window.location.hash = "/history";
    } catch (err) {
      setError(err.message || "Could not save your progress.");
    }
  }

  const answeredCount = Object.values(answers).filter((a) => a.trim().length > 0).length;

  const previousStage = useRef(stage);
  useEffect(() => {
    if (stage === "setup" && previousStage.current !== "setup") {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    previousStage.current = stage;
  }, [stage]);

  return (
    <section ref={sectionRef} className="ra-section" id="mock-interview">
      <p className="eyebrow">AI MOCK INTERVIEW</p>
      <h2>Practice with an <span className="grad">AI interviewer.</span></h2>
      <p className="mi-intro">
        Pick any role and level. You get 10 questions made for that exact job and a detailed assessment.
      </p>

      {stage === "setup" && (
        <div className="ra-card">
          <label className="ra-label" htmlFor="mi-role">Target role</label>
          <RoleInput id="mi-role" value={role} onChange={(v) => { setRole(v); setError(""); }} roles={roles} />

          <label className="ra-label">Experience level</label>
          <div className="level-picker" role="radiogroup" aria-label="Experience level">
            {LEVELS.map((item) => (
              <button
                type="button"
                key={item}
                role="radio"
                aria-checked={level === item}
                className={`level-pill ${level === item ? "on" : ""}`}
                onClick={() => setLevel(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="mi-interview-info">
            <strong>10 questions · 100 total marks</strong>
            <span>Answer all questions and submit once for a complete evaluation.</span>
          </div>

          <button className="ra-button" onClick={startInterview} disabled={loading}>
            {loading ? "Preparing..." : "Start Mock Interview →"}
          </button>

          {loading && <AILoader messages={loadingMessages} />}
          {error && <p className="ra-error" role="alert">{error}</p>}
        </div>
      )}

      {stage === "interview" && (
        <div className="mi-interview">
          <div className="ra-card mi-sticky-summary">
            <div className="mi-progress-heading">
              <strong>Your interview</strong>
              <span>{answeredCount}/{TOTAL_QUESTIONS} answered</span>
            </div>
            <div className="ra-bar"><div className="ra-bar-fill" style={{ width: `${answeredCount * 10}%` }} /></div>
            <span className="mi-meta">{activeRole} · {level} · 10 questions{draft && ` · ${draft === "saving" ? "Saving draft…" : draft === "saved" ? "Draft saved ✓" : "Draft not saved"}`}</span>
            <Dots n={questions.length} cur={cur} set={setCur} done={(i) => !!answers[i]?.trim()} />
          </div>

          {questions.map((question, index) => (
            <div
              ref={(el) => (questionRefs.current[index] = el)}
              style={{ display: index === cur ? "" : "none" }}
              className={`ra-card mi-question-card ${showValidation && !answers[index]?.trim() ? "mi-question-invalid" : ""}`}
              key={index}
            >
              <div className="mi-question-top">
                <span>QUESTION {String(index + 1).padStart(2, "0")}</span>
                <span>10 MARKS</span>
              </div>
              <h3>{question}</h3>
              <textarea
                className="mi-textarea"
                placeholder="Write your interview answer here..."
                value={answers[index] || ""}
                maxLength={3000}
                disabled={loading}
                onChange={(e) => {
                  updateAnswer(index, e.target.value);
                  if (e.target.value.trim()) setError("");
                }}
              />
              {showValidation && !answers[index]?.trim() && (
                <p className="mi-required-error"><span>!</span> This answer is required. Please answer this question.</p>
              )}
              <div className="mi-answer-footer">
                <span>{(answers[index] || "").length}/3000 characters</span>
                {!answers[index]?.trim() && <span>Not answered yet</span>}
              </div>
            </div>
          ))}

          <Pager cur={cur} set={setCur} n={questions.length} />

          <div className="ra-card mi-submit-card">
            <strong>{answeredCount} of 10 answers completed</strong>
            <p>Review your answers before submitting. Every question will be evaluated and your complete report prepared.</p>
            <button className="ra-button" onClick={submitAllAnswers} disabled={loading || answeredCount === 0}>
              {loading ? "Evaluating all answers..." : "Submit All Answers →"}
            </button>
            <button type="button" className="ghost-btn save-exit" onClick={saveAndExit} disabled={loading}>Save &amp; continue later</button>
            {loading && <AILoader messages={loadingMessages} />}
            {error && <p className="ra-error" role="alert">{error}</p>}
          </div>
        </div>
      )}

      {stage === "results" && result && (
        <div className="mi-results">
          <div className="ra-card mi-overall-card">
            {saveMessage && (
              <p className={`mi-save-status ${savingInterview ? "saving" : ""}`} role="status" aria-live="polite">
                <span className="mi-save-status-dot" />
                {saveMessage}
              </p>
            )}
            <p className="eyebrow">INTERVIEW PERFORMANCE REPORT</p>
            <h3 className="result-title">Here is your assessment.</h3>

            <div className="result-head">
              <ScoreRing value={result.total_score} max={100} suffix="/100" label={`${activeRole} · ${level}`} size={190} />
              <p className="result-summary">{result.overall_feedback}</p>
            </div>

            <FeedbackList title="Your strengths" items={result.overall_strengths} />
            <FeedbackList title="Areas to improve" items={result.overall_weaknesses} />
            <FeedbackList title="Recommended learning topics" items={result.recommendations} />
          </div>

          <h3 className="mi-section-title">Question-by-question evaluation</h3>
          <Dots n={result.evaluations.length} cur={rcur} set={setRcur} done={(i) => result.evaluations[i].score >= 7} />

          {result.evaluations.map((item, index) => (
            <article className="ra-card mi-result-card" key={index} style={{ display: index === rcur ? "" : "none" }}>
              <div className="mi-question-top">
                <span>QUESTION {String(index + 1).padStart(2, "0")}</span>
                <strong className={`score-badge ${item.score >= 7 ? "good" : item.score >= 4 ? "mid" : "low"}`}>{item.score}/10</strong>
              </div>
              <h3>{item.question}</h3>

              <div className="mi-answer-block">
                <h4>Your answer</h4>
                <p>{item.candidate_answer || "No answer submitted."}</p>
              </div>
              <div className="mi-feedback-note">
                <h4>AI feedback</h4>
                <p>{item.feedback}</p>
              </div>

              <FeedbackList title="What you did well" items={item.strengths} />
              <FeedbackList title="What was missing / needs improvement" items={item.improvements} />
              <FeedbackList title="Key points you should have mentioned" items={item.key_points} />

              <div className="mi-better">
                <h4>Ideal interview answer</h4>
                <p>{item.better_answer}</p>
              </div>
            </article>
          ))}

          <Pager cur={rcur} set={setRcur} n={result.evaluations.length} />
          <div className="ra-card mi-submit-card">
            <button
              type="button"
              className="ghost-btn save-exit"
              onClick={() => downloadInterviewPdf({ ...result, role: activeRole, level }).catch(() => window.alert("Could not create the PDF. Please try again."))}
            >
              ⬇ Download my report (PDF)
            </button>
            <button
              type="button"
              className="ghost-btn save-exit"
              onClick={() => downloadText(`interview-${safeName(activeRole)}.md`, interviewToMarkdown({ ...result, role: activeRole, level }))}
            >
              ⬇ Markdown (.md)
            </button>
            <button className="ra-button" onClick={restart}>Start Another Interview ↻</button>
          </div>
        </div>
      )}
    </section>
  );
}
