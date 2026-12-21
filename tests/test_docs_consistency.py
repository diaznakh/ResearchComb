"""Keep skill counts, vocabulary, and version pins consistent across docs."""

import json
import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SKILLS = ROOT / "skills"
README = (ROOT / "README.md").read_text(encoding="utf-8")
TESTS_README = (ROOT / "tests/README.md").read_text(encoding="utf-8")
RESULTS = (ROOT / "tests/RESULTS.md").read_text(encoding="utf-8")
REMAINING = (ROOT / "tests/remaining_cases.md").read_text(encoding="utf-8")
SEARCH_SOURCES = (ROOT / "skills/researchcomb/references/search-sources.md").read_text(encoding="utf-8")
SCHEMA = json.loads((ROOT / "skills/researchcomb/references/evidence.schema.json").read_text(encoding="utf-8"))
CHECKER = (ROOT / "skills/researchcomb/scripts/check_completion.py").read_text(encoding="utf-8")

FOCUSED_WORKFLOWS = {
    "comb-check", "comb-cycle", "comb-digest", "comb-investigate", "comb-paper",
    "comb-part", "comb-snag", "comb-sweep", "comb-trace", "comb-weave",
}
UPDATE_COMMAND = "comb-update"
DEPRECATED_ALIASES = {
    "comb-align", "comb-blueprint", "comb-critique", "comb-manuscript",
    "comb-rerun", "comb-survey",
}
GENERAL_SKILL = "researchcomb"


class DocsConsistencyTests(unittest.TestCase):
    def test_skill_folder_inventory_matches_package(self):
        folders = {path.name for path in SKILLS.iterdir() if path.is_dir()}
        expected = FOCUSED_WORKFLOWS | DEPRECATED_ALIASES | {UPDATE_COMMAND, GENERAL_SKILL}
        self.assertEqual(folders, expected)
        # README: eleven research workflows = general skill + ten focused comb-* skills
        self.assertEqual(len(FOCUSED_WORKFLOWS | {GENERAL_SKILL}), 11)
        self.assertEqual(len(DEPRECATED_ALIASES), 6)
        self.assertEqual(len(folders), 18)

    def test_readme_and_test_docs_use_current_workflow_counts(self):
        self.assertIn("Eleven research workflows", README)
        self.assertRegex(TESTS_README, r"all eleven research workflows")
        self.assertNotRegex(TESTS_README, r"all twelve research workflows")
        self.assertRegex(RESULTS, r"eleven (research )?workflow")
        self.assertNotRegex(RESULTS, r"thirteen workflow")
        self.assertRegex(REMAINING, r"all eleven research workflows")
        self.assertNotRegex(REMAINING, r"all thirteen research workflows")
        self.assertIn("v0.7.0", README)
        self.assertIn("Which command", README)
        self.assertIn(".claude/skills/", README)
        self.assertIn("Cursor", README)

    def test_search_sources_vocabulary_matches_checker_and_schema(self):
        outcomes = set(SCHEMA["$defs"]["direct_attempt"]["properties"]["outcome"]["enum"])
        self.assertEqual(outcomes, {"searched", "inaccessible", "unavailable", "out_of_scope"})
        for outcome in outcomes:
            self.assertIn(f'"{outcome}"', CHECKER)
            self.assertIn(outcome, SEARCH_SOURCES)
        self.assertEqual(SCHEMA["$defs"]["search"]["properties"]["method"]["const"], "api")
        self.assertIn('"method": "api"', SEARCH_SOURCES)
        self.assertIn('method != "api"', CHECKER)
        self.assertIn("comb-sweep", SEARCH_SOURCES)
        self.assertNotIn("`comb-survey`", SEARCH_SOURCES)

    def test_version_pins_are_consistent(self):
        version = (ROOT / "skills/researchcomb/VERSION").read_text(encoding="utf-8").strip()
        manifest = json.loads((ROOT / "plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(version, manifest["version"])
        self.assertEqual(version, "0.6.0")
        self.assertIn(f"v{version}", README)
        self.assertRegex(README, rf"version v{re.escape(version)} at commit\n[0-9a-f]{{40}}")
        user_agent = re.search(
            r'USER_AGENT = "ResearchComb/([^"\s]+)',
            (ROOT / "skills/researchcomb/scripts/safe_fetch.py").read_text(encoding="utf-8"),
        )
        self.assertIsNotNone(user_agent)
        self.assertEqual(user_agent.group(1), version)


if __name__ == "__main__":
    unittest.main()
