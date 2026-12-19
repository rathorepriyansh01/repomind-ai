"""Select extra evidence for common questions and explain it without an API key."""
import re


def intent(question):
    q = question.lower()
    if q.strip(" ?.!)") in {"what is this", "what is it", "ye kya hai", "explain this", "tell me more", "explain"}:
        return "overview"
    if re.search(r'\b(dependencies|packages|libraries|requirements|dependency|tech stack|technologies)\b', q):
        return "stack"
    if re.search(r'\b(entry|bootstrap|start|launch|run|setup|install|chalau|chalaun|chalaye)\b', q):
        return "start"
    if re.search(r'\b(readme|purpose|overview|summary|summari[sz]e|karta|karti)\b', q) or re.search(
        r'(what|explain|describe|about|kya|understand).{0,32}(project|repo|codebase|app)|(project|repo|app).{0,12}kya', q
    ):
        return "overview"
    return "specific"


def search_text(question, history):
    kind = intent(question)
    hints = {
        "overview": "readme main app",
        "start": "main app createRoot uvicorn start readme scripts",
        "stack": "requirements package dependencies pyproject",
    }
    if kind in hints:
        return hints[kind] + " " + question
    if re.search(r'\b(it|this|that|these|its|there|isko|iska|isme|uska|aur|why|kyu)\b', question.lower()):
        previous = next((m["content"] for m in reversed(history) if m["role"] == "user"), "")
        return (previous[:120] + " " + question).strip()
    return question


def preferred_paths(report, question):
    entries = [v["path"] for v in report.get("entry_points", []) if v.get("path")]
    manifests = [v["file"] for v in report.get("dependencies", {}).get("ecosystems", []) if v.get("file")]
    return {"start": entries[:3] + manifests[:1], "stack": manifests[:4],
            "overview": entries[:2]}.get(intent(question), [])


def local_answer(chunks, question, report):
    if not chunks:
        return "I couldn’t match that question to the indexed files. Try a filename, function or route, or check the Files tab for coverage."
    kind = intent(question)
    paths = {c["path"] for c in chunks}
    if kind == "overview":
        readme = next((c for c in chunks if c["path"].lower().split("/")[-1].startswith("readme")), None)
        line = next((s.strip() for s in (readme or {}).get("content", "").splitlines()
                     if s.strip() and not s.lstrip().startswith(("#", "!", "[!", "<", chr(96)))), "")
        overview = report.get("summary") or report.get("purpose") or ""
        if line or overview:
            return (overview + ("\n\n**From the README**\n\n" + line[:350] if line else "")).strip()
    if kind == "stack":
        groups = []
        for group in report.get("dependencies", {}).get("ecosystems", []):
            packages = [p["name"] for p in group.get("declared", []) if p.get("name")]
            if packages and group["file"] in paths:
                groups.append("- **" + group["file"] + "** — " + ", ".join(packages[:18]))
        if groups:
            return "The indexed manifests declare these packages.\n\n" + "\n".join(groups)
    if kind == "start":
        entries = ["- **" + v["path"] + "** — " + v["reason"] for v in report.get("entry_points", []) if v["path"] in paths]
        if entries:
            return "Likely entry points in this snapshot\n\n" + "\n".join(entries[:4])
    # Show the actual matching line instead of a long dump from the start of a file.
    terms = set(re.findall(r'\w{3,}', question.lower())) - set("the how what does where this that from which hai kya explain".split())
    matches = []
    for chunk in chunks:
        lines = chunk["content"].splitlines()
        if not lines:
            continue
        score, idx = max((sum(word in line.lower() for word in terms), -i) for i, line in enumerate(lines))
        if score:
            matches.append((score, chunk["path"], chunk["start_line"] - idx, lines[-idx].strip()[:240]))
    if matches:
        _, path, number, line = max(matches, key=lambda m:m[0])
        return f"The closest match is **{path}**, line {number}.\n\n" + chr(96)*3 + "\n" + line + "\n" + chr(96)*3
    return "I found related files, but couldn’t verify a direct answer. Open the sources below to check the implementation."
