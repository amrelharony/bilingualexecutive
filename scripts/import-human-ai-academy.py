"""Build the Academy's local study files from the reviewed chapter exports.

Run python scripts/import-human-ai-academy.py "path/to/Leading Human AI Teams".
The HTML contains executable chapter exercises. Review new source files before
importing them. This importer only handles the known export format.
"""

import argparse
import csv
import json
import re
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / "human-ai" / "study"

# Keep the supplied exercises independent of the notebook host. State belongs
# to one chapter in this tab, and exports are generated entirely in the browser.
BRIDGE = """
<script>
  window.notebookAppApi = {
    getAppState() {
      return JSON.parse(sessionStorage.getItem('human-ai:briefing:CHAPTER'));
    },
    setAppState(state) {
      sessionStorage.setItem('human-ai:briefing:CHAPTER', JSON.stringify(state));
    },
    triggerFileDownload({ content, filename }) {
      const file = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
  };
</script>"""

POLICY = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">"""


# The CSV exporter spliced figure descriptions into a few cards, often
# revealing the answer. Match exact fragments so edits survive row reordering.
QUESTIONS = {
    "agent framework below": "Which loop starts with a goal and operating limits, repeatedly chooses a permitted step and inspects evidence, then finishes or hands work back?",
    "Agency and Authority matrix below": "Which quadrant of the Agency and Authority matrix combines high process discretion with restricted external authority?",
    "Diagram showing workflow from released investigation": "In the investigation workflow, what happens when a pack requires revision during review?",
    "Flowchart showing the Four Gates": "Which four gates must a team pass before selecting an operating route?",
    "Diagram illustrating four responsibility lanes": "What are the four responsibility lanes in the decision chain, in order?",
    "According to this decision chain diagram": "Why can’t the AI agent close a case in Meridian’s decision chain?",
    "In the workflow decision chain shown above": "Which role in the workflow decision chain verifies and records the final outcome?",
    "execution flow diagram below": "When a request times out after dispatch, which state must be resolved before retrying?",
    "execution flowchart below": "What must stay the same when retrying a dispatched intent?",
    "Flowchart mapping a proposed permission": "In the consequence map for a proposed permission, which step follows ‘Recipient and use’?",
    "boundary consequence map below": "Which decisions are available at the final step of the boundary consequence map?",
    "Diagram showing the Outcome Dependency Ladder": "Which method prioritises improvements by working backwards from a useful recipient decision to the available inputs?",
    "Diagram showing the 5-step Decision Handoff Loop": "What are the five steps of the Decision Handoff Loop?",
    "specific question does the 'Output acceptance' box": "What question does output acceptance address on the Acceptance Evidence Ladder?",
    "question does the 'Capability evaluation' box": "What question does capability evaluation address on the Acceptance Evidence Ladder?",
    "core question separates 'Operational readiness'": "What question distinguishes operational readiness from capability evaluation?",
    "required to validate the 'Outcome evidence' box": "What counts as outcome evidence on the Acceptance Evidence Ladder?",
    "Diagram showing the FACTS shield": "Which five steps connect a material trust concern to a reviewable decision?",
}

ANSWER_EDITS = {
    "is a outcome": "is an outcome",
    "Diagram contrasting accepted pack as investigation finish line with downstream operational decision. ": "",
    " Flowchart showing the five connected layers of a delegation brief: Purpose, Inputs and meaning, Discretion and limits, Evidence and handoff, Acceptance.": "",
    " A two-by-two capability and capacity map for changed work showing Resource decision, Bounded assignment, Redesign the role, and Supported practice.": "",
    " An illustrative daily review plan diagram showing gross protected time minus calibration time yielding available case-review time.": "",
    "Diagram showing Detect and preserve branching into Technical pause and Operational hold, then converging for Reconcile exposure, Demonstrate repair, and Scoped restart. ": "",
    "Flowchart illustrating reconciliation after authority changes, showing service validation of no effect or operator verification of release/expiry. ": "",
    "The four levels progress from generated outputs to financial commitment: Flowchart displaying the four levels of the value realization ladder: ": "",
    "They consume a significant portion of gross effort savings, as shown in this constructed effort bridge: Waterfall chart showing gross preparation savings of 800 USD equivalent offset by review, monitoring, and recovery additions to yield 300 USD net capacity.": "They consume part of the gross savings. In the worked example, USD 800 in preparation savings falls to USD 300 in net capacity after review, monitoring, and recovery.",
    "The 5 decision gates connect problem selection to final continuation: Flowchart showing 5 Lighthouse evidence gates: ": "",
}


def plain_text(text):
    # Four formulas and a few emphasis marks in the original CSV exports.
    text = re.sub(r"\*{1,2}([^*]+)\*{1,2}", r"\1", text.strip())
    text = re.sub(r"\$([^$]+)\$", r"\1", text)
    text = text.replace(r"\times", "×").replace(r"\ ", " ")
    return re.sub(r"\\text\{([^}]+)\}", r"\1", text)


def flashcards(source):
    with source.open(encoding="utf-8-sig", newline="") as file:
        cards = [[plain_text(cell) for cell in row] for row in csv.reader(file)]
    if not cards or any(len(pair) != 2 or not all(pair) for pair in cards):
        raise ValueError(f"Expected question and answer on every row of {source}")
    for card in cards:
        for fragment, question in QUESTIONS.items():
            if fragment in card[0]:
                card[0] = question
                break
        for fragment, replacement in ANSWER_EDITS.items():
            card[1] = card[1].replace(fragment, replacement)
    return cards


def briefing(source, chapter):
    page = source.read_text(encoding="utf-8-sig")
    # Some downloads include injected extension scripts with private URLs.
    page = re.sub(r'<script [^>]*src="//local\.adguard\.org\?[^"]*"></script>', "", page)
    page = re.sub(r' *<link [^>]*href="https://fonts\.(?:googleapis|gstatic)\.com[^>]*>\n?', "", page)
    if re.search(r"https?://|local\.adguard|<link\b|\bsrc\s*=|<iframe\b", page, re.I):
        raise ValueError(f"Review unexpected dependencies in {source}")
    if page.count("<script>") != 1 or page.count("</script>") != 1 or "</head>" not in page:
        raise ValueError(f"Review unexpected document structure in {source}")
    # Keep native font fallbacks with similar metrics when offline.
    for name in ("Source Serif 4", "Libre Caslon Text"):
        page = page.replace(f"'{name}', serif", f"'{name}', Georgia, serif")
    for name in ("Plus Jakarta Sans", "Inter"):
        page = page.replace(f"'{name}', sans-serif", f"'{name}', system-ui, sans-serif")
    page = page.replace("in your notebook session", "in this tab")
    page = page.replace("Progress saved to notebook state.", "Progress saved in this tab.")
    page = page.replace("Persists Automatically", "Saved in this tab")
    page = page.replace("Persists automatically", "Saved in this tab")
    page = page.replace("persists automatically", "saved in this tab")
    page = page.replace("Your entries persist automatically.", "Entries are saved in this tab.")
    page = page.replace("Preview updated (export available inside Notebook host).", "Download unavailable. Copy the preview to keep a record.")
    page = page.replace("Export prepared in-session (file download requires Notebook host).", "Download unavailable. Copy the record to keep it.")
    page = page.replace("Saved automatically", "Saved in this tab")
    page = page.replace("Saved Automatically", "Saved in This Tab")
    page = page.replace("saved automatically", "saved in this tab")
    page = page.replace("ACTION WORKSPACE · PERSISTED", "ACTION WORKSPACE · THIS TAB")
    page = page.replace("<head>", f"<head>\n  {POLICY}", 1)
    if "window.notebookAppApi" in page:
        page = page.replace("</head>", BRIDGE.replace("CHAPTER", chapter) + "\n</head>")
    return "\n".join(line.rstrip() for line in page.splitlines()).strip() + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    files = {}
    total = 0
    for i in range(1, 14):
        chapter = f"{i:02d}"
        folder = args.source / f"ch{chapter}"
        (html_file,) = folder.glob("*.html")
        cards = flashcards(folder / "flashcards.csv")
        files[f"{chapter}.json"] = json.dumps(cards, ensure_ascii=False, indent=2) + "\n"
        files[f"{chapter}.html"] = briefing(html_file, chapter)
        total += len(cards)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for filename, data in files.items():
        (OUTPUT / filename).write_bytes(data.encode("utf-8"))
    print(f"Imported {total} flashcards and 13 briefings into {OUTPUT}")


if __name__ == "__main__":
    main()
