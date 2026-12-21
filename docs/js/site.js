(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const THEME_KEY = "rc-theme";

  const toast = (message) => {
    if (window.ZKSonner?.toast) window.ZKSonner.toast(message);
    else document.dispatchEvent(new CustomEvent("zk:toast", { detail: { message } }));
  };

  const copyText = async (text, button) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard");
      if (!button) return;
      const previous = button.textContent;
      button.dataset.copied = "true";
      button.textContent = "Copied";
      window.setTimeout(() => {
        button.dataset.copied = "false";
        button.textContent = previous;
      }, 1400);
    } catch {
      toast("Copy failed");
      if (!button) return;
      button.textContent = "Copy failed";
    }
  };

  /* Theme: light default, persist to localStorage */
  const root = document.documentElement;
  const themeToggle = document.querySelector("[data-theme-toggle]");

  const applyTheme = (theme) => {
    const dark = theme === "dark";
    root.classList.toggle("dark", dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
    if (themeToggle) {
      themeToggle.setAttribute(
        "aria-label",
        dark ? "Switch to light mode" : "Switch to dark mode"
      );
    }
    const metaLight = document.querySelector('meta[name="theme-color"][media*="light"]');
    const metaDark = document.querySelector('meta[name="theme-color"][media*="dark"]');
    if (metaLight) metaLight.setAttribute("content", dark ? "#0f0f0e" : "#f7f6f2");
    if (metaDark) metaDark.setAttribute("content", dark ? "#0f0f0e" : "#f7f6f2");
  };

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      applyTheme(root.classList.contains("dark") ? "light" : "dark");
    });
    applyTheme(root.classList.contains("dark") ? "dark" : "light");
  }

  /* Header scroll state */
  const header = document.querySelector("[data-site-header]");
  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* Mobile drawer */
  const menuToggle = document.querySelector("[data-menu-toggle]");
  const drawer = document.querySelector("[data-mobile-drawer]");

  const setDrawer = (open) => {
    if (!menuToggle || !drawer) return;
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    drawer.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", open ? "false" : "true");
    document.body.classList.toggle("drawer-open", open);
  };

  if (menuToggle && drawer) {
    menuToggle.addEventListener("click", () => {
      setDrawer(menuToggle.getAttribute("aria-expanded") !== "true");
    });
    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setDrawer(false));
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") setDrawer(false);
    });
  }

  /* Reveal on scroll */
  const reveals = document.querySelectorAll("[data-reveal], .reveal");
  if (reduceMotion) {
    reveals.forEach((node) => node.classList.add("is-in"));
  } else if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );
    reveals.forEach((node) => io.observe(node));
  } else {
    reveals.forEach((node) => node.classList.add("is-in"));
  }

  /* Hero .reveal uses same class as data-reveal visibility */
  document.querySelectorAll(".reveal").forEach((node) => {
    if (!node.hasAttribute("data-reveal")) {
      /* already covered above when selecting .reveal */
    }
  });

  /* Citation check demo — grounded in tests/fixtures/citation-draft.md + README */
  const CHECKS = [
    {
      id: "identity",
      label: "Source identity",
      hint: "DOI vs author / year",
      claim:
        "Reference [1] was written by Marco G. Rigamonti and colleagues and published in 2022. DOI: https://doi.org/10.1038/s41467-018-03793-w",
      highlight: "Rigamonti",
      findingTitle: "Identity mismatch",
      finding:
        "The DOI belongs to Gomez et al. (2018), Nature Communications. The draft attributes another paper's author and year to that DOI.",
      statuses: [
        { label: "Bibliographic identity", tone: "contradicted" },
        { label: "Link access", tone: "supported" },
        { label: "Claim support", tone: "unverified" }
      ]
    },
    {
      id: "support",
      label: "Claim support",
      hint: "FeNi vs NiPt selectivity",
      claim:
        "FeNi/CeO2 and NiPt/CeO2 are equally selective catalysts for producing propylene through CO2-assisted oxidative dehydrogenation of propane, rather than dry reforming [1].",
      highlight: "equally selective",
      findingTitle: "Pathways diverge",
      finding:
        "Under the studied conditions, FeNi favors propylene while NiPt favors dry reforming. The draft's equal-selectivity claim is not supported by the source.",
      statuses: [
        { label: "Supported", tone: "qualified" },
        { label: "Contradicted", tone: "contradicted" },
        { label: "Unsupported", tone: "unsupported" }
      ]
    },
    {
      id: "revision",
      label: "Revision",
      hint: "What to fix next",
      claim:
        "Keep claim IDs when checking. Correct citation identity, describe the distinct catalyst pathways, and leave unresolved or inaccessible items labelled unverified.",
      highlight: "claim IDs",
      findingTitle: "Correction path",
      finding:
        "Correct the citation identity and describe the distinct catalyst pathways. A resolving DOI identifies a source; checking the source determines whether it supports the nearby claim.",
      statuses: [
        { label: "Identity", tone: "contradicted" },
        { label: "Support", tone: "qualified" },
        { label: "Unverified DOI", tone: "unverified" }
      ]
    }
  ];

  const checkRoot = document.querySelector("[data-check-demo]");
  if (checkRoot) {
    const filters = Array.from(checkRoot.querySelectorAll("[data-check-filter]"));
    const claimEl = checkRoot.querySelector("[data-check-claim]");
    const titleEl = checkRoot.querySelector("[data-check-title]");
    const bodyEl = checkRoot.querySelector("[data-check-body]");
    const statusEl = checkRoot.querySelector("[data-check-status]");
    const prevBtn = checkRoot.querySelector("[data-check-prev]");
    const nextBtn = checkRoot.querySelector("[data-check-next]");
    let index = 0;

    const renderCheck = () => {
      const item = CHECKS[index];
      filters.forEach((btn, i) => {
        btn.setAttribute("aria-selected", i === index ? "true" : "false");
      });
      const safe = item.claim.replace(
        item.highlight,
        `<mark>${item.highlight}</mark>`
      );
      claimEl.innerHTML = safe;
      titleEl.textContent = item.findingTitle;
      bodyEl.textContent = item.finding;
      statusEl.innerHTML = item.statuses
        .map(
          (status) =>
            `<span class="status-pill" data-tone="${status.tone}">${status.label}</span>`
        )
        .join("");
      prevBtn.disabled = index === 0;
      nextBtn.disabled = index === CHECKS.length - 1;
    };

    filters.forEach((btn, i) => {
      btn.addEventListener("click", () => {
        index = i;
        renderCheck();
      });
    });
    prevBtn.addEventListener("click", () => {
      index = Math.max(0, index - 1);
      renderCheck();
    });
    nextBtn.addEventListener("click", () => {
      index = Math.min(CHECKS.length - 1, index + 1);
      renderCheck();
    });
    renderCheck();
  }

  /* Workflow explorer — README table + prompt examples */
  const WORKFLOWS = [
    {
      id: "researchcomb",
      command: "researchcomb",
      title: "General research",
      receive:
        "A cited brief with an evidence record and unresolved questions across several research stages.",
      prompt: `Use ResearchComb to research when retrieval-augmented
generation improves factual accuracy and when it fails.
Find primary sources, compare their findings, and
produce a cited brief with an evidence record and
unresolved questions.`
    },
    {
      id: "comb-paper",
      command: "/comb-paper",
      title: "Sourced literature review draft",
      receive:
        "A cited draft with verification records and disclosure note for you to revise and complete.",
      prompt: `Use comb-paper to draft a 3,000–3,500-word sourced
literature review on CO2-assisted propane dehydrogenation.
Search primary studies, record what you could read,
compare catalyst pathways, and synthesize the findings.
Critique the draft, verify claims and citations, and
append a disclosure note. Save paper.md, evidence.json,
and checks.md for me to revise. If evidence is
insufficient, label it partial and name the gaps.`
    },
    {
      id: "comb-sweep",
      command: "/comb-sweep",
      title: "Find the literature",
      receive:
        "A thematic synthesis with source-coverage records and deduplicated bibliography.",
      prompt: `Use comb-sweep to review research on CO2-assisted
propane dehydrogenation published during the past five
years. Record search terms and screening criteria,
distinguish primary studies from reviews and preprints,
and deliver a literature matrix, thematic synthesis,
gaps, and linked bibliography.`
    },
    {
      id: "comb-investigate",
      command: "/comb-investigate",
      title: "Investigate a question",
      receive:
        "A documented investigation with claim-verification records and remaining gaps.",
      prompt: `Use comb-investigate to examine whether CO2-assisted
propane dehydrogenation can reduce emissions under
industrial conditions. Find evidence supporting and
challenging the claim, separate laboratory results from
life-cycle estimates, and save a research brief and
evidence.json.`
    },
    {
      id: "comb-digest",
      command: "/comb-digest",
      title: "Understand a source",
      receive:
        "A focused reading with methods, findings, constraints, and location references.",
      prompt: `Use comb-digest to summarize paper.pdf in about 300
words. Cover its question, method, main findings,
important numerical conditions, and limitations, with
page or section references. State whether you inspected
the full text or only part of it.`
    },
    {
      id: "comb-part",
      command: "/comb-part",
      title: "Compare findings",
      receive:
        "A cited matrix showing which conclusions agree, conflict, or aren't comparable.",
      prompt: `Use comb-part to compare paper-a.pdf and paper-b.pdf.
Build a cited matrix covering study design, datasets,
baselines, results, and limitations. Explain agreements
and disagreements, and identify results that cannot be
compared directly.`
    },
    {
      id: "comb-trace",
      command: "/comb-trace",
      title: "Connect paper and code",
      receive:
        "Claim-to-code audits, implementation plans, or reproduction records with deviations.",
      prompt: `Use comb-trace to audit paper.pdf against its companion
repository in ./paper-code. Check data splits,
hyperparameters, and evaluation metrics. Cite paper
sections and code locations, grade mismatches by
severity, and inspect without running the code.`
    },
    {
      id: "comb-weave",
      command: "/comb-weave",
      title: "Write a manuscript",
      receive:
        "A measured-length draft with inline citations and completion verification.",
      prompt: `Use comb-weave to turn findings.md and
evidence.json into a 6,000–6,500-word review, excluding
the bibliography. Include an abstract, introduction,
thematic comparison, limitations, research priorities,
and conclusion. Preserve source IDs, use linked
references, save manuscript.md, and report its measured
word count.`
    },
    {
      id: "comb-snag",
      command: "/comb-snag",
      title: "Challenge the reasoning",
      receive:
        "Graded weaknesses with concrete revisions and supporting locations.",
      prompt: `Use comb-snag to review draft.md with evidence.json.
Check methods, controls, baselines, uncertainty, and
whether the conclusions follow from the evidence. Give
critical, major, and minor findings with source
locations and a prioritized revision plan. Leave the
draft unchanged.`
    },
    {
      id: "comb-check",
      command: "/comb-check",
      title: "Verify claims and citations",
      receive:
        "A correction table with identity checks, support statuses, and unverified items.",
      prompt: `Use comb-check to verify draft.md against evidence.json
and the underlying sources. Check citation identities,
numerical claims, quotations, and attribution. Return a
correction table and updated verification statuses,
distinguish inaccessible sources from broken links, and
leave the draft unchanged.`
    },
    {
      id: "comb-cycle",
      command: "/comb-cycle",
      title: "Try measured improvements",
      receive:
        "[Experimental] An attempt ledger showing which changes improved the metric and which didn't.",
      prompt: `Use comb-cycle to optimize validation F1 in ./benchmark
using my existing local .venv. You may run the benchmark
and change only the decision threshold. Keep the
validation data fixed, use at most three trials and
fifteen minutes, preserve the original configuration,
and record which measured changes you keep or reject.`
    },
    {
      id: "comb-update",
      command: "/comb-update",
      title: "Check for an update",
      receive:
        "Current and available versions with the appropriate update command.",
      prompt: `Use comb-update to check whether my installed ResearchComb
version is current. If an update is available, show me the
right step for this AI client and ask before installing it.`
    }
  ];

  const workflowRoot = document.querySelector("[data-workflow-explorer]");
  if (workflowRoot) {
    const list = workflowRoot.querySelector("[data-workflow-list]");
    const title = workflowRoot.querySelector("[data-workflow-title]");
    const receive = workflowRoot.querySelector("[data-workflow-receive]");
    const command = workflowRoot.querySelector("[data-workflow-command]");
    const prompt = workflowRoot.querySelector("[data-workflow-prompt]");
    const copyBtn = workflowRoot.querySelector("[data-copy-prompt]");

    list.innerHTML = WORKFLOWS.map(
      (item, index) => `
      <button type="button" class="workflow-item" data-workflow-item="${item.id}" aria-selected="${index === 0 ? "true" : "false"}">
        <strong>${item.command}</strong>
        <span>${item.title}</span>
      </button>`
    ).join("");

    let active = WORKFLOWS[0];

    const renderWorkflow = (item) => {
      active = item;
      list.querySelectorAll("[data-workflow-item]").forEach((btn) => {
        btn.setAttribute(
          "aria-selected",
          btn.getAttribute("data-workflow-item") === item.id ? "true" : "false"
        );
      });
      title.textContent = item.title;
      receive.textContent = item.receive;
      command.textContent = item.command;
      prompt.textContent = item.prompt;
    };

    list.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-workflow-item]");
      if (!btn) return;
      const item = WORKFLOWS.find((entry) => entry.id === btn.dataset.workflowItem);
      if (item) renderWorkflow(item);
    });

    document.querySelectorAll("[data-skill]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const item = WORKFLOWS.find((entry) => entry.id === chip.dataset.skill);
        if (!item) return;
        renderWorkflow(item);
        workflowRoot.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
      });
    });

    copyBtn.addEventListener("click", () => copyText(active.prompt, copyBtn));
    renderWorkflow(active);
  }

  /* Install host switcher — exact pins from README / plugin.json */
  const VERSION = "v0.6.0";
  const COMMIT = "faab1fa6f6a81fb6e13ba09517d39b4472b52a3a";
  const ASK_PROMPT = `Install ResearchComb version ${VERSION} at commit
${COMMIT} from
https://github.com/diaznakh/ResearchComb for my account.
Check out that exact commit before copying or installing.
Use your native plugin installer if it accepts this
GitHub repository; otherwise copy every complete skill
folder under skills/, including supporting files, into
your user skills directory. Install skill folders side by
side (relative ../ links between skills). Confirm
researchcomb and all eleven comb-* commands are available
(plus deprecated aliases). Do not execute repository code
during installation.`;

  const CODEX_COMMANDS = `codex plugin marketplace add https://github.com/diaznakh/ResearchComb.git --ref ${COMMIT}
codex plugin add researchcomb@researchcomb`;

  const installRoot = document.querySelector("[data-install]");
  if (installRoot) {
    const tabs = Array.from(installRoot.querySelectorAll("[data-host-tab]"));
    const panels = Array.from(installRoot.querySelectorAll("[data-host-panel]"));

    const showHost = (host) => {
      tabs.forEach((tab) => {
        tab.setAttribute(
          "aria-selected",
          tab.dataset.hostTab === host ? "true" : "false"
        );
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.hostPanel !== host;
      });
    };

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => showHost(tab.dataset.hostTab));
    });

    installRoot.querySelectorAll("[data-copy]").forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.dataset.copy;
        if (kind === "ask") copyText(ASK_PROMPT, button);
        if (kind === "codex") copyText(CODEX_COMMANDS, button);
        if (kind === "commit") copyText(COMMIT, button);
        if (kind === "version") copyText(VERSION, button);
      });
    });

    showHost("ask");
  }

  /* FAQ: only one open at a time for cleaner accordion pacing */
  const faq = document.querySelector("[data-faq]");
  if (faq) {
    faq.querySelectorAll("details").forEach((details) => {
      details.addEventListener("toggle", () => {
        if (!details.open) return;
        faq.querySelectorAll("details[open]").forEach((other) => {
          if (other !== details) other.open = false;
        });
      });
    });
  }
})();
