/* Download helpers: turn a result into a readable Markdown file (opens in any text editor). */

export function downloadText(filename, text, type = "text/markdown;charset=utf-8") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeName = (value) =>
  String(value || "report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "report";

const list = (items) =>
  Array.isArray(items) && items.length ? items.map((item) => `- ${item}`).join("\n") + "\n" : "";

const section = (title, items) => {
  const body = list(items);
  return body ? `\n### ${title}\n${body}` : "";
};

export function interviewToMarkdown(data) {
  const evaluations = data.evaluations || [];
  const score = data.total_score ?? 0;

  let out = `# PrepMate AI: Interview Report\n\n`;
  out += `**Role:** ${data.role || "-"}  \n**Level:** ${data.level || "-"}  \n**Score:** ${score}/100\n`;
  if (data.overall_feedback) out += `\n## Overall feedback\n${data.overall_feedback}\n`;
  out += section("Strengths", data.overall_strengths);
  out += section("Areas to improve", data.overall_weaknesses);
  out += section("Recommended topics", data.recommendations);

  out += `\n## Question by question\n`;
  evaluations.forEach((item, index) => {
    out += `\n### Q${index + 1}. ${item.question}  (${item.score ?? 0}/10)\n`;
    out += `\n**Your answer:** ${item.candidate_answer || "No answer submitted."}\n`;
    if (item.feedback) out += `\n**Feedback:** ${item.feedback}\n`;
    if (item.strengths?.length) out += `\n**Did well**\n${list(item.strengths)}`;
    if (item.improvements?.length) out += `\n**Missing / improve**\n${list(item.improvements)}`;
    if (item.key_points?.length) out += `\n**Key points**\n${list(item.key_points)}`;
    if (item.better_answer) out += `\n**Ideal answer:** ${item.better_answer}\n`;
  });
  return out;
}

export function roadmapToMarkdown(roadmap, completed = {}) {
  let out = `# PrepMate AI: Learning Roadmap for ${roadmap.target_role}\n\n`;
  if (roadmap.duration) out += `**Estimated duration:** ${roadmap.duration}\n\n`;
  if (roadmap.overview) out += `${roadmap.overview}\n`;

  (roadmap.phases || []).forEach((phase, p) => {
    out += `\n## ${phase.phase}: ${phase.title} (${phase.duration})\n`;
    const box = (kind, i) => (completed[`phase-${p}-${kind}-${i}`] ? "[x]" : "[ ]");
    if (phase.topics?.length) {
      out += `\n**Topics**\n` + phase.topics.map((t, i) => `- ${box("topic", i)} ${t}`).join("\n") + "\n";
    }
    if (phase.projects?.length) {
      out += `\n**Projects**\n` + phase.projects.map((t, i) => `- ${box("project", i)} ${t}`).join("\n") + "\n";
    }
    if (phase.resources?.length) out += `\n**Resources**\n${list(phase.resources)}`;
    if (phase.milestone) out += `\n**Milestone:** ${phase.milestone}\n`;
  });

  out += section("Final projects", roadmap.final_projects);
  out += section("Career tips", roadmap.career_tips);
  return out;
}
