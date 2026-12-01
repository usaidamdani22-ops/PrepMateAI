"""One shared, transparent scoring engine for Resume Analyzer and Job Matcher.

The AI only judges each requirement (matched / partial / missing).
The percentage is calculated here, so the same inputs give the same score.
"""

WEIGHTS = {"must": 3, "important": 2, "nice": 1}
CREDIT = {"matched": 1.0, "partial": 0.5, "missing": 0.0}

_IMPORTANCE_ALIASES = {
    "must": "must", "must-have": "must", "must have": "must", "required": "must",
    "critical": "must", "core": "must", "high": "must",
    "important": "important", "preferred": "important", "medium": "important",
    "nice": "nice", "nice-to-have": "nice", "nice to have": "nice", "bonus": "nice", "low": "nice",
}
_STATUS_ALIASES = {
    "matched": "matched", "match": "matched", "yes": "matched", "present": "matched", "met": "matched",
    "partial": "partial", "partially": "partial", "partially matched": "partial", "related": "partial",
    "missing": "missing", "absent": "missing", "no": "missing", "not found": "missing", "unmet": "missing",
}


def norm_importance(value) -> str:
    return _IMPORTANCE_ALIASES.get(str(value or "").strip().lower(), "important")


def norm_status(value) -> str:
    return _STATUS_ALIASES.get(str(value or "").strip().lower(), "missing")


def weighted_score(items) -> int:
    total = sum(WEIGHTS[i["importance"]] for i in items)
    if not total:
        return 0
    got = sum(WEIGHTS[i["importance"]] * CREDIT[i["status"]] for i in items)
    return round(got / total * 100)


def breakdown(items) -> dict:
    out = {}
    for level in ("must", "important", "nice"):
        group = [i for i in items if i["importance"] == level]
        out[level] = {
            "total": len(group),
            "matched": sum(1 for i in group if i["status"] == "matched"),
            "partial": sum(1 for i in group if i["status"] == "partial"),
            "missing": sum(1 for i in group if i["status"] == "missing"),
        }
    return out


def verdict(score: int) -> str:
    if score >= 80:
        return "Strong match"
    if score >= 60:
        return "Good match"
    if score >= 40:
        return "Partial match"
    return "Needs work"
