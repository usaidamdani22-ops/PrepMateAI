"""Role helpers: users can type ANY career role; the AI adapts to it."""
import re

from fastapi import HTTPException

# Suggestions only - NOT a restriction. Users may type any role they want.
POPULAR_ROLES = [
    "AI/ML Engineer", "Data Scientist", "Data Analyst", "Data Engineer",
    "Python Developer", "Frontend Developer", "Backend Developer",
    "Full Stack Developer", "Mobile App Developer", "DevOps Engineer",
    "Cloud Engineer", "Cybersecurity Analyst", "QA / Test Engineer",
    "UI/UX Designer", "Graphic Designer", "Product Manager", "Project Manager",
    "Business Analyst", "Digital Marketing Specialist", "SEO Specialist",
    "Content Writer", "HR Executive", "Accountant", "Financial Analyst",
    "Sales Executive", "Customer Support Specialist", "Civil Engineer",
    "Mechanical Engineer", "Electrical Engineer", "Teacher", "Nurse",
]

_ALLOWED = re.compile(r"^[\w\s/&+#.,()'’\-]{2,100}$", re.UNICODE)


def clean_role(role: str) -> str:
    """Normalise whitespace and reject obviously unsafe / empty role text."""
    value = re.sub(r"\s+", " ", role or "").strip()
    if not _ALLOWED.match(value):
        raise HTTPException(
            400,
            "Please enter a valid job role (2-100 characters), "
            "for example 'Cybersecurity Analyst' or 'Product Manager'.",
        )
    return value


INVALID_ROLE_MESSAGE = (
    "We couldn't recognise that as a real job role. "
    "Please enter a specific role, e.g. 'Data Analyst' or 'Civil Engineer'."
)
