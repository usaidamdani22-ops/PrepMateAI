import re

ROLE_SKILLS = {
    "AI/ML Engineer": [
        "python", "numpy", "pandas", "scikit-learn", "pytorch", "tensorflow",
        "machine learning", "deep learning", "nlp", "sql", "git", "docker",
        "fastapi", "statistics", "transformers",
    ],
    "Python Developer": [
        "python", "fastapi", "django", "flask", "sql", "postgresql",
        "git", "docker", "rest api", "testing", "linux",
    ],
    "Data Analyst": [
        "sql", "excel", "python", "pandas", "power bi", "tableau",
        "statistics", "data visualization", "data cleaning",
    ],
    "Frontend Developer": [
        "html", "css", "javascript", "react", "typescript", "git",
        "responsive design", "rest api", "tailwind",
    ],
}

EXTRA_SKILLS = [
    "java", "c++", "node.js", "mongodb", "aws", "azure", "kubernetes",
    "opencv", "keras", "matplotlib", "seaborn", "jupyter", "agile",
]


def _all_known_skills():
    skills = set(EXTRA_SKILLS)
    for role_list in ROLE_SKILLS.values():
        skills.update(role_list)
    return sorted(skills)


def _contains(text: str, skill: str) -> bool:
    pattern = r"(?<![a-z0-9+#])" + re.escape(skill) + r"(?![a-z0-9+#])"
    return re.search(pattern, text) is not None


def extract_skills(text: str):
    text = text.lower()
    return [s for s in _all_known_skills() if _contains(text, s)]


def analyze_for_role(text: str, role: str):
    required = ROLE_SKILLS[role]
    found_all = extract_skills(text)
    matched = [s for s in required if s in found_all]
    missing = [s for s in required if s not in found_all]
    score = round(len(matched) / len(required) * 100)
    return {
        "role": role,
        "skills_found": found_all,
        "matched_skills": matched,
        "missing_skills": missing,
        "match_score": score,
    }