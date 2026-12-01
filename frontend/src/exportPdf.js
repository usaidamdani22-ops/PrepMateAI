/* PDF downloads (interview report + roadmap). jsPDF is loaded only when a person clicks Download,
   so it does not make the normal pages heavier. The PDF has real, selectable text. */
import { safeName } from "./exportReport";

// The built-in PDF fonts only know Latin characters, so typographic symbols are swapped for
// plain equivalents and anything the font cannot draw (emoji, other scripts) is dropped.
export function pdfSafe(value) {
  return String(value ?? "")
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2022\u25CF\u25AA\u00B7]/g, "-")
    .replace(/\r/g, "")
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF]/g, "")
    .replace(/[ \t]{2,}/g, " ");
}

const COLORS = {
  ink: [24, 28, 52], body: [55, 62, 92], muted: [120, 128, 160], brand: [124, 92, 255],
  good: [16, 150, 100], mid: [200, 140, 10], low: [210, 60, 85], line: [222, 225, 240],
};

class Writer {
  constructor(jsPDF) {
    this.doc = new jsPDF({ unit: "pt", format: "a4" });
    this.W = this.doc.internal.pageSize.getWidth();
    this.H = this.doc.internal.pageSize.getHeight();
    this.M = 48;
    this.y = this.M;
    this.maxW = this.W - this.M * 2;
  }
  need(h) {
    if (this.y + h > this.H - this.M - 14) {
      this.doc.addPage();
      this.y = this.M;
    }
  }
  gap(h = 8) { this.y += h; }
  text(str, { size = 10.5, bold = false, color = COLORS.body, indent = 0, lead = 1.38, after = 4 } = {}) {
    const d = this.doc;
    d.setFont("helvetica", bold ? "bold" : "normal");
    d.setFontSize(size);
    d.setTextColor(...color);
    const lines = d.splitTextToSize(pdfSafe(str), this.maxW - indent);
    const lh = size * lead;
    lines.forEach((line) => {
      this.need(lh);
      d.text(line, this.M + indent, this.y + size);
      this.y += lh;
    });
    this.y += after;
  }
  h1(str) { this.text(str, { size: 20, bold: true, color: COLORS.ink, after: 6 }); }
  h2(str) {
    this.gap(8);
    this.need(30);
    this.text(str, { size: 14, bold: true, color: COLORS.brand, after: 3 });
    this.rule();
  }
  h3(str, color = COLORS.ink) { this.gap(4); this.need(28); this.text(str, { size: 11.5, bold: true, color, after: 3 }); }
  label(str) { this.text(str, { size: 9.5, bold: true, color: COLORS.muted, after: 1 }); }
  rule() {
    this.doc.setDrawColor(...COLORS.line);
    this.doc.setLineWidth(0.8);
    this.doc.line(this.M, this.y, this.W - this.M, this.y);
    this.y += 8;
  }
  bullets(items, mark = "-") {
    (items || []).filter(Boolean).forEach((it) => {
      const d = this.doc;
      this.need(16);
      const startY = this.y;
      this.text(it, { indent: 14, after: 2 });
      d.setFont("helvetica", "bold");
      d.setFontSize(10.5);
      d.setTextColor(...COLORS.brand);
      d.text(mark, this.M + 2, startY + 10.5);
    });
    this.gap(3);
  }
  header(subtitle) {
    const d = this.doc;
    d.setFillColor(...COLORS.brand);
    d.rect(0, 0, this.W, 6, "F");
    d.setFont("helvetica", "bold");
    d.setFontSize(10);
    d.setTextColor(...COLORS.brand);
    d.text("PrepMate AI", this.M, this.y + 8);
    d.setFont("helvetica", "normal");
    d.setTextColor(...COLORS.muted);
    d.text(pdfSafe(subtitle), this.W - this.M, this.y + 8, { align: "right" });
    this.y += 26;
  }
  finish() {
    const n = this.doc.getNumberOfPages();
    for (let i = 1; i <= n; i += 1) {
      this.doc.setPage(i);
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(...COLORS.muted);
      this.doc.text(`PrepMate AI  |  Page ${i} of ${n}`, this.W / 2, this.H - 24, { align: "center" });
    }
    return this.doc;
  }
}

const tone = (s) => (s >= 7 ? COLORS.good : s >= 4 ? COLORS.mid : COLORS.low);
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function buildInterviewPdf(jsPDF, data) {
  const w = new Writer(jsPDF);
  const score = data.total_score ?? 0;
  w.header(today());
  w.h1("Interview Report");
  w.text(`${data.role || "-"}  |  ${data.level || "-"}`, { size: 12, color: COLORS.muted, after: 6 });
  w.text(`Overall score: ${score} / 100`, { size: 16, bold: true, color: tone(score / 10), after: 6 });

  if (data.overall_feedback) { w.h2("Overall feedback"); w.text(data.overall_feedback); }
  [["Strengths", data.overall_strengths], ["Areas to improve", data.overall_weaknesses], ["Recommended topics", data.recommendations]]
    .forEach(([title, items]) => { if (items?.length) { w.h3(title); w.bullets(items); } });

  w.h2("Question by question");
  (data.evaluations || []).forEach((item, i) => {
    w.gap(6);
    w.need(60);
    w.h3(`Q${i + 1}. ${item.question}`);
    w.text(`Score: ${item.score ?? 0} / 10`, { size: 10.5, bold: true, color: tone(item.score ?? 0) });
    w.label("YOUR ANSWER");
    w.text(item.candidate_answer || "No answer submitted.");
    if (item.feedback) { w.label("FEEDBACK"); w.text(item.feedback); }
    if (item.strengths?.length) { w.label("DID WELL"); w.bullets(item.strengths); }
    if (item.improvements?.length) { w.label("MISSING / IMPROVE"); w.bullets(item.improvements); }
    if (item.key_points?.length) { w.label("KEY POINTS"); w.bullets(item.key_points); }
    if (item.better_answer) { w.label("IDEAL ANSWER"); w.text(item.better_answer); }
    w.rule();
  });
  return w.finish();
}

export function buildRoadmapPdf(jsPDF, roadmap, completed = {}) {
  const w = new Writer(jsPDF);
  w.header(today());
  w.h1("Learning Roadmap");
  w.text(roadmap.target_role || "", { size: 13, bold: true, color: COLORS.muted, after: 4 });
  if (roadmap.duration) w.text(`Estimated duration: ${roadmap.duration}`, { bold: true });
  if (roadmap.overview) w.text(roadmap.overview);

  (roadmap.phases || []).forEach((phase, p) => {
    w.h2(`${phase.phase}: ${phase.title}${phase.duration ? ` (${phase.duration})` : ""}`);
    const mark = (kind, i) => (completed[`phase-${p}-${kind}-${i}`] ? "[x]" : "[ ]");
    const withBox = (kind, arr) => (arr || []).map((t, i) => `${mark(kind, i)} ${t}`);
    if (phase.topics?.length) { w.label("TOPICS"); w.bullets(withBox("topic", phase.topics), ">"); }
    if (phase.projects?.length) { w.label("PROJECTS"); w.bullets(withBox("project", phase.projects), ">"); }
    if (phase.resources?.length) { w.label("RESOURCES"); w.bullets(phase.resources); }
    if (phase.milestone) { w.label("MILESTONE"); w.text(phase.milestone); }
  });

  if (roadmap.final_projects?.length) { w.h2("Final projects"); w.bullets(roadmap.final_projects); }
  if (roadmap.career_tips?.length) { w.h2("Career tips"); w.bullets(roadmap.career_tips); }
  return w.finish();
}

async function save(build, filename) {
  const { jsPDF } = await import("jspdf");
  build(jsPDF).save(filename);
}

export const downloadInterviewPdf = (data) =>
  save((J) => buildInterviewPdf(J, data), `interview-${safeName(data.role)}-${safeName(data.level)}.pdf`);

export const downloadRoadmapPdf = (roadmap, completed) =>
  save((J) => buildRoadmapPdf(J, roadmap, completed), `roadmap-${safeName(roadmap.target_role)}.pdf`);
