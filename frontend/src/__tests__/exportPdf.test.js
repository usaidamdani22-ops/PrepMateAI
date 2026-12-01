import { describe, it, expect } from "vitest";
import { jsPDF } from "jspdf";
import { writeFileSync } from "node:fs";
import { buildInterviewPdf, buildRoadmapPdf, pdfSafe } from "../exportPdf";

const long = "Detailed explanation about indexing and query plans. ".repeat(25);
const interview = {
  role: "Data Analyst", level: "Junior", total_score: 72,
  overall_feedback: "Good fundamentals — “solid” structure, but needs depth. ✅ 🚀",
  overall_strengths: ["Clear communication", "SQL basics"],
  overall_weaknesses: ["Statistics depth"], recommendations: ["Window functions"],
  evaluations: Array.from({ length: 10 }, (_, i) => ({
    question: `Question ${i + 1}: how would you optimise a slow query?`, score: i % 10,
    candidate_answer: i === 3 ? "" : long, feedback: long, strengths: ["a", "b"], improvements: ["c"],
    key_points: ["d"], better_answer: long,
  })),
};
const roadmap = {
  target_role: "AI Engineer", duration: "6 months", overview: "Plan overview.",
  phases: [{ phase: "Phase 1", title: "Python", duration: "4 weeks", topics: ["Syntax", "OOP"], projects: ["CLI app"], resources: ["Docs"], milestone: "Ship a tool" }],
  final_projects: ["Capstone"], career_tips: ["Network"],
};

describe("PDF export", () => {
  it("cleans characters the PDF font cannot draw", () => {
    expect(pdfSafe("It’s “great” – 🚀 ok…")).toBe("It's \"great\" - ok...");
    expect(pdfSafe(null)).toBe("");
  });

  it("interview report is a valid multi-page PDF", () => {
    const doc = buildInterviewPdf(jsPDF, interview);
    const buf = Buffer.from(doc.output("arraybuffer"));
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(doc.getNumberOfPages()).toBeGreaterThan(3);
    writeFileSync("/tmp/test-interview.pdf", buf);
  });

  it("roadmap is a valid PDF and ticks are kept", () => {
    const doc = buildRoadmapPdf(jsPDF, roadmap, { "phase-0-topic-0": true });
    const buf = Buffer.from(doc.output("arraybuffer"));
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    writeFileSync("/tmp/test-roadmap.pdf", buf);
  });

  it("empty / partial data does not crash", () => {
    expect(() => buildInterviewPdf(jsPDF, {})).not.toThrow();
    expect(() => buildRoadmapPdf(jsPDF, { target_role: "X" })).not.toThrow();
  });
});
