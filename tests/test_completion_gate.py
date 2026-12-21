"""Regression checks for the installed, offline completion gate."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "skills/researchcomb/scripts/check_completion.py"
SOURCES = {
    "Google Scholar": "site:scholar.google.com",
    "ResearchGate": "site:researchgate.net/publication",
    "Crossref": "site:search.crossref.org",
    "OpenAlex": "site:openalex.org",
    "Semantic Scholar": "site:semanticscholar.org/paper",
}


class CompletionGateTests(unittest.TestCase):
    def run_gate(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *map(str, args)], capture_output=True, text=True)

    def test_short_manuscript_fails_and_revised_body_passes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "manuscript.md"
            path.write_text("one two three\n## References\n" + "reference " * 100, encoding="utf-8")
            result = self.run_gate("manuscript", path, 5, 7)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("3 body words", result.stderr)
            path.write_text("one two three four five six\n## References\n" + "reference " * 100, encoding="utf-8")
            result = self.run_gate("manuscript", path, 5, 7)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("6 body words", result.stdout)
            self.assertNotEqual(self.run_gate("manuscript", path, 7, 9).returncode, 0)
            self.assertEqual(self.run_gate("manuscript", path, 6, 6).returncode, 0)

    def test_utf8_sig_manuscript_and_evidence_with_non_ascii(self):
        with tempfile.TemporaryDirectory() as directory:
            manuscript = Path(directory) / "manuscript.md"
            text = "Müller–Lévy found that “quotes” work.\n## References\n" + "reference " * 100
            manuscript.write_text(text, encoding="utf-8-sig")
            result = self.run_gate("manuscript", manuscript, 5, 7)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("5 body words", result.stdout)

            path = Path(directory) / "evidence.json"
            searches = [
                {"source": name, "direct": {"url": "https://" + suffix.removeprefix("site:").split("/", 1)[0] + "/search", "outcome": "searched"}}
                for name, suffix in SOURCES.items()
            ]
            papers = [
                {"id": f"S{i}", "title": f"Paper {i} — Müller", "url": f"https://example.org/paper/{i}"}
                for i in range(5)
            ]
            path.write_text(json.dumps({"searches": searches, "sources": papers}, ensure_ascii=False), encoding="utf-8-sig")
            result = self.run_gate("search", path)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_out_of_scope_and_method_api_accepted(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            names = ["PubMed", "Europe PMC", "alphaXiv", "arXiv", "bioRxiv", "medRxiv"]
            suffixes = [
                "site:pubmed.ncbi.nlm.nih.gov", "site:europepmc.org", "site:alphaxiv.org",
                "site:arxiv.org", "site:biorxiv.org", "site:medrxiv.org",
            ]
            searches = []
            for name, suffix in list(SOURCES.items()) + list(zip(names, suffixes)):
                domain = suffix.removeprefix("site:").split("/", 1)[0]
                if name == "bioRxiv":
                    searches.append({
                        "source": name,
                        "direct": {
                            "url": f"https://{domain}/",
                            "outcome": "out_of_scope",
                            "reason": "Physical chemistry topic; preprint server is a poor fit",
                        },
                    })
                elif name == "Crossref":
                    searches.append({
                        "source": name,
                        "method": "api",
                        "direct": {"url": "https://api.crossref.org/works?query=test", "outcome": "searched"},
                    })
                else:
                    searches.append({
                        "source": name,
                        "direct": {"url": f"https://{domain}/search", "outcome": "searched"},
                    })
            record = {
                "searches": searches,
                "sources": [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(5)],
                "citation_trails": [
                    {"source_id": f"S{i}", "kind": kind, "outcome": "screened"}
                    for i in range(5) for kind in ("references", "cited_by")
                ],
                "trail_leads": [{"title": "Paper 1", "status": "included", "source_id": "S1"}],
                "search_rounds": [{"new_relevant": 0}],
            }
            path.write_text(json.dumps(record), encoding="utf-8")
            result = self.run_gate("paper-search", path)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("out_of_scope", result.stdout)
            record["searches"] = [dict(entry) for entry in searches]
            for entry in record["searches"]:
                if entry["source"] == "Crossref":
                    entry["method"] = "browser"
            path.write_text(json.dumps(record), encoding="utf-8")
            self.assertIn("method must be", self.run_gate("paper-search", path).stderr)

    def test_missing_sources_and_fallback_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            searches = [
                {"source": name, "direct": {"url": "https://" + suffix.removeprefix("site:").split("/", 1)[0] + "/search", "outcome": "searched"}}
                for name, suffix in SOURCES.items()
            ]
            papers = [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(6)]
            path.write_text(json.dumps({"searches": searches[:2], "sources": papers}), encoding="utf-8")
            self.assertIn("missing search attempt", self.run_gate("search", path).stderr)
            searches[0]["direct"]["outcome"] = "inaccessible"
            path.write_text(json.dumps({"searches": searches, "sources": papers}), encoding="utf-8")
            self.assertIn("fallback query", self.run_gate("search", path).stderr)
            searches[0]["fallback"] = {"query": "topic " + SOURCES["Google Scholar"], "outcome": "no results"}
            path.write_text(json.dumps({"searches": searches, "sources": []}), encoding="utf-8")
            self.assertIn("only 0 source(s)", self.run_gate("search", path).stderr)
            path.write_text(json.dumps({"searches": searches, "sources": papers}), encoding="utf-8")
            result = self.run_gate("search", path)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("6 discovered paper(s)", result.stdout)
            searches[0]["direct"]["url"] = "https://example.org/search"
            path.write_text(json.dumps({"searches": searches, "sources": papers}), encoding="utf-8")
            self.assertIn("direct URL must belong", self.run_gate("search", path).stderr)

    def test_paper_search_requires_all_indexes_and_screened_trails(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            names = ["PubMed", "Europe PMC", "alphaXiv", "arXiv", "bioRxiv", "medRxiv"]
            suffixes = ["site:pubmed.ncbi.nlm.nih.gov", "site:europepmc.org", "site:alphaxiv.org", "site:arxiv.org", "site:biorxiv.org", "site:medrxiv.org"]
            searches = [
                {"source": name, "direct": {"outcome": "unavailable", "reason": "No direct browser"},
                 "fallback": {"query": "topic " + suffix, "outcome": "no results"}}
                for name, suffix in list(SOURCES.items()) + list(zip(names, suffixes))
            ]
            record = {
                "searches": searches,
                "sources": [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(5)],
                "citation_trails": [{"source_id": f"S{i}", "kind": kind, "outcome": "screened"}
                                    for i in range(5) for kind in ("references", "cited_by")],
                "trail_leads": [{"title": "Paper 1", "status": "included", "source_id": "S1"}],
                "search_rounds": [{"new_relevant": 1}, {"new_relevant": 0}],
            }
            def run():
                path.write_text(json.dumps(record), encoding="utf-8")
                return self.run_gate("paper-search", path)
            self.assertEqual(run().returncode, 0, run().stderr)
            record["searches"] = searches[:-1]
            self.assertIn("missing search attempt: medRxiv", run().stderr)
            record["searches"] = searches
            record["citation_trails"].pop()
            stderr = run().stderr
            self.assertIn("backward references", stderr)
            self.assertTrue("S0" in stderr or "S1" in stderr or "S2" in stderr or "S3" in stderr or "S4" in stderr)
            record["citation_trails"].append({"source_id": "S4", "kind": "related", "outcome": "screened"})
            record["trail_leads"][0]["status"] = "pending"
            self.assertIn("screening outcome", run().stderr)
            record["trail_leads"][0]["status"] = "included"
            record["search_rounds"].pop()
            self.assertIn("final search round", run().stderr)
    
    def test_api_domains_accepted(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            papers = [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(5)]
            api_searches = [
                {"source": "Crossref", "direct": {"url": "https://api.crossref.org/works?query=test", "outcome": "searched"}},
                {"source": "OpenAlex", "direct": {"url": "https://api.openalex.org/works?search=test", "outcome": "searched"}},
                {"source": "Europe PMC", "direct": {"url": "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=test", "outcome": "searched"}},
                {"source": "PubMed", "direct": {"url": "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?term=test", "outcome": "searched"}},
                {"source": "Semantic Scholar", "direct": {"url": "https://api.semanticscholar.org/graph/v1/paper/search?query=test", "outcome": "searched"}},
            ]
            site_searches = [
                {"source": "Google Scholar", "direct": {"outcome": "unavailable", "reason": "No browser"}, 
                 "fallback": {"query": "test site:scholar.google.com", "outcome": "results"}},
                {"source": "ResearchGate", "direct": {"outcome": "unavailable", "reason": "No browser"},
                 "fallback": {"query": "test site:researchgate.net/publication", "outcome": "results"}},
            ]
            path.write_text(json.dumps({"searches": api_searches + site_searches, "sources": papers}), encoding="utf-8")
            result = self.run_gate("search", path)
            self.assertEqual(result.returncode, 0, result.stderr)
    
    def test_europe_pmc_path_prefix_required(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            papers = [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(5)]
            
            # For paper-search mode, need all 11 sources
            names = ["PubMed", "Europe PMC", "alphaXiv", "arXiv", "bioRxiv", "medRxiv"]
            suffixes = ["site:pubmed.ncbi.nlm.nih.gov", "site:europepmc.org", "site:alphaxiv.org", 
                       "site:arxiv.org", "site:biorxiv.org", "site:medrxiv.org"]
            searches = [
                {"source": name, "direct": {"outcome": "unavailable", "reason": "No browser"},
                 "fallback": {"query": "topic " + suffix, "outcome": "no results"}}
                for name, suffix in [("Google Scholar", "site:scholar.google.com"),
                                    ("ResearchGate", "site:researchgate.net/publication"),
                                    ("Crossref", "site:search.crossref.org"),
                                    ("OpenAlex", "site:openalex.org"),
                                    ("Semantic Scholar", "site:semanticscholar.org/paper")] + list(zip(names, suffixes))
            ]
            
            record = {
                "searches": searches,
                "sources": papers,
                "citation_trails": [{"source_id": f"S{i}", "kind": kind, "outcome": "screened"}
                                    for i in range(5) for kind in ("references", "cited_by")],
                "trail_leads": [{"title": "Paper 1", "status": "included", "source_id": "S1"}],
                "search_rounds": [{"new_relevant": 1}, {"new_relevant": 0}],
            }
            
            # Test rejection of non-europepmc paths
            for bad_path in ["/ena/browser", "/europepmcfake/x"]:
                for search in searches:
                    if search["source"] == "Europe PMC":
                        search["direct"] = {"url": f"https://www.ebi.ac.uk{bad_path}?query=test", "outcome": "searched"}
                path.write_text(json.dumps(record), encoding="utf-8")
                result = self.run_gate("paper-search", path)
                self.assertNotEqual(result.returncode, 0, f"Should reject {bad_path}")
                self.assertIn("must belong to", result.stderr)
            
            # Test acceptance of valid paths
            for search in searches:
                if search["source"] == "Europe PMC":
                    search["direct"] = {"url": "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=test", "outcome": "searched"}
            path.write_text(json.dumps(record), encoding="utf-8")
            result = self.run_gate("paper-search", path)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_bibliography_aliases_and_substantive_sources_heading(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "paper.md"
            for heading in ("## Sources", "## 8. Sources: ##", "## Bibliography", "## References", "## Works Cited"):
                with self.subTest(heading=heading):
                    path.write_text("one two three\n" + heading + "\n" + "reference " * 100, encoding="utf-8")
                    self.assertIn("3 body words", self.run_gate("manuscript", path, 100, 110).stderr)
            text = "one two three\n## Sources of uncertainty\nmore evidence"
            path.write_text(text, encoding="utf-8")
            self.assertEqual(self.run_gate("manuscript", path, len(text.split()), len(text.split())).returncode, 0)
            table_text = "one two three | four | five\n| col | col |\n## References\nref"
            path.write_text(table_text, encoding="utf-8")
            result = self.run_gate("manuscript", path, 7, 7)
            self.assertEqual(result.returncode, 0, f"Table pipes should not count as words: {result.stderr}")

    def test_api_domains_accepted_and_pass_line_separates_outcomes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            searches = [
                {"source": "Crossref", "direct": {"url": "https://api.crossref.org/works", "outcome": "searched"}},
                {"source": "OpenAlex", "direct": {"url": "https://api.openalex.org/works", "outcome": "inaccessible"},
                 "fallback": {"query": "topic site:openalex.org", "outcome": "no results"}},
                {"source": "Semantic Scholar", "direct": {"url": "https://api.semanticscholar.org/graph/v1/paper/search", "outcome": "searched"}},
                {"source": "Google Scholar", "direct": {"outcome": "unavailable", "reason": "No browser"},
                 "fallback": {"query": "topic site:scholar.google.com", "outcome": "no results"}},
                {"source": "ResearchGate", "direct": {"url": "https://researchgate.net/publication/search", "outcome": "searched"}},
            ]
            papers = [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(6)]
            path.write_text(json.dumps({"searches": searches, "sources": papers}), encoding="utf-8")
            result = self.run_gate("search", path)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("3 searched, 1 inaccessible, 1 unavailable", result.stdout)

    def test_distinct_paper_validation_and_unavailable_browser(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            searches = [
                {"source": name, "direct": {"outcome": "unavailable", "reason": "Host only offers web search"},
                 "fallback": {"query": "topic " + suffix, "outcome": "results found"}}
                for name, suffix in SOURCES.items()
            ]
            papers = [{"id": f"S{i}", "title": f"Paper {i}", "url": f"https://example.org/paper/{i}"} for i in range(5)]
            def run(entries=papers):
                path.write_text(json.dumps({"searches": searches, "sources": entries}), encoding="utf-8")
                return self.run_gate("search", path)
            result = run()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("0 searched, 0 inaccessible, 5 unavailable", result.stdout)
            for entries in ([{}] * 5, [papers[0]] * 5, papers[:4]):
                self.assertNotEqual(run(entries).returncode, 0)
            for replacement in (
                {"url": "http://EXAMPLE.org/paper/0#section"},
                {"id": "S0"}, {"title": " "}, {"url": None}, {"url": "not a URL"}, {"doi": []},
            ):
                with self.subTest(replacement=replacement):
                    entries = [dict(paper) for paper in papers]
                    entries[1].update(replacement)
                    self.assertNotEqual(run(entries).returncode, 0)
            for unsafe_url in (
                "http://127.0.0.1:8080/private", "http://127.1/private", "http://169.254.169.254/latest/meta-data/",
                "http://[::1]/private", "http://localhost/private", "http://papers.local/private",
                "http://records.home.arpa/private", "http://intranet.internal/private",
            ):
                with self.subTest(unsafe_url=unsafe_url):
                    entries = [dict(paper) for paper in papers]
                    entries[1]["url"] = unsafe_url
                    self.assertIn("public hostname", run(entries).stderr)
            for alias in ("https://doi.org/10.1234/ABC", "doi:10.1234/abc"):
                entries = [dict(paper) for paper in papers]
                entries[0]["doi"] = "10.1234/abc"
                entries[1]["doi"] = alias
                self.assertIn("duplicate paper", run(entries).stderr)
            entries[1].pop("doi")
            entries[1]["url"] = "https://dx.doi.org/10.1234/ABC"
            self.assertIn("duplicate paper", run(entries).stderr)
            for paper in entries:
                paper["url"] = None
                paper["doi"] = "10.1234/" + paper["id"]
            self.assertEqual(run(entries).returncode, 0)
            searches[0]["direct"].pop("reason")
            self.assertIn("needs a reason", run().stderr)
            searches[0]["direct"]["reason"] = "No direct browser"
            searches[0]["direct"]["url"] = "https://scholar.google.com/"
            self.assertIn("no attempted URL", run().stderr)
            searches[0]["direct"].pop("url")
            searches[0].pop("fallback")
            self.assertIn("fallback query", run().stderr)

    def test_body_word_count_excludes_disclosure_keeps_normal_headings(self):
        sys.path.insert(0, str(SCRIPT.parent))
        from check_completion import body_word_count
        
        text = "one two three\n## Normal Heading\nfour five six\n## References\nseven eight"
        self.assertEqual(body_word_count(text), 9)
        
        text = "one two three\n## AI Assistance Disclosure\nfour five six\n## References\nseven eight"
        self.assertEqual(body_word_count(text), 3)
        
        text = "one two three\n## Author Note\nfour five\n"
        self.assertEqual(body_word_count(text), 8)


if __name__ == "__main__":
    unittest.main()
