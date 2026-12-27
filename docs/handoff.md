# State of the work, for whoever picks this up

Written on 27 December 2026. This is the honest state, not the plan.

## Where it stands

- **Live:** https://zouhirmahjoubi.github.io/open-agentic-web-challenge/ — GitHub Pages serves
  `main`, path `/`.
- **Repo:** https://github.com/zouhirmahjoubi/open-agentic-web-challenge — `main` at the commit
  this document arrived on.
- **Gate:** `conformance/check_site.mjs` from the spec repo, run against the public URL, PASS
  28/28, no failures or skips, as of this document. The command is at the bottom.
- **Tests:** 104 Node tests (`node --test tests/*.test.mjs`), no browser needed.
- **What is left for a human:** the sub-two-minute video in the owner's voice, the Devpost form,
  and the Otari sentence in the write-up. Everything else is in the repo.

## What conforms to the spec

The runtime in `runtime/` is the spec repository's, byte-identical, and was not modified. That
is deliberate and worth keeping: a checker comparing the runtime to the published one finds it
unchanged. Everything this site adds is outside it — `site.js`, `js/`, `site-actions.js`, the
network HOCON and its built JSON.

Conforming today: the manifest and its three networks (`paper_agent`, `paper_agent_invoice`,
`paper_agent_contract`); the discovery files under `.well-known/`; the bridge page; BYOK with no
publisher-funded router; the peer call with a consent card; the network files public and
resolvable; `agent-mcp.json`; the runtime's own HOCON validation.

The two named networks are derived, not hand-written: `scripts/build_named_networks.mjs` builds
them from `paper_agent.network.json`, because the spec's `build_network.mjs` builds one network
per manifest. `README.md` says plainly that a named network is an entry point for a *kind* of
document and that a dropped PDF cannot have a published network of its own.

## What works against a real model

Verified with a real key against a real provider, not mocked:

- A question about the loaded document gets an answer with a page and a quote, and the
  citation is checked against the page before it is shown (`checkQuote` refuses a quote the
  document does not hold).
- Numbered pills under the answer, jumping to the page and highlighting, with the quote and
  the two lines around it on hover. **Caveat:** the screenshots in `docs/screenshots/` were
  taken with a citation recorded through the page's own code and a question and answer added
  the way the runtime adds them, because the free tier returned 429 on a real turn at that
  moment. The mechanism is verified; a photographed live answer is not.
- A peer site (`/peer/`) calls this network: consent card, Allow, answer with a page.
- OCR on a scan with no text layer: 94% confidence on the shipped fixture.
- French: 88% confidence, "Read as French.", French facts extracted.
- Arabic: 79% confidence, "Read as Arabic.", Arabic line items extracted.
- A tilted page is straightened before reading: 75% → 93% confidence on the six-degree
  fixture, and the page says so.

## What is a stub or partial

- **A3, page triage:** the per-page route is text-layer or OCR. There is no vision-model route,
  because that needs a paid model and the standing rule is no spending.
- **Comparison:** field-level and deterministic. A reworded clause is found by the agents'
  search, not by the diff.
- **I3:** the hover card shows the quote and the surrounding lines; it does not show a crop of
  the page image.
- **Arabic at 79%:** it works and it is visibly weaker than English or French. The badge shows
  the number rather than hiding it.
- **Language:** three models ship (eng, fra, ara). A page below 60% confidence tries the other
  two and keeps the best read. More languages is one pack each.

## What could not be verified

- **Word accuracy before and after straightening.** The measurement script returned zero for
  both reads, so it was broken and no accuracy figure is quoted. Confidence and character count
  are the measured facts.
- **A live model answer with pills, photographed.** Blocked by the provider's free-tier rate
  limit, see above.
- **Arabic from a phone photograph.** The fixture is a clean synthetic page.
- **A judge's own run of the gate.** Ours passes; theirs may use a different Chrome or a
  different key.

## The next step

Run the gate against the public URL. If it passes, nothing needs doing before the deadline
except the video. If it fails, fix that first and do not add features until it is green.

After that, in order: `docs/demo-path.md` is the video script, `docs/devpost-submission.md` is
the write-up with its limits section kept true, and the ranked list of 139 items lives outside
this repo. Most of that list was deliberately skipped: retrieval, citation-contract and
comparison refinements that change a deep read but not what a judge sees in two minutes. If
someone wants to continue, the honest next items are the ones named under "stub or partial".

## How to check it yourself

```sh
# the gate, against the public URL, with a real key so the page check runs
CONFORMANCE_GROQ_API_KEY="$(cat <key file>)" \
  node <spec repo>/conformance/check_site.mjs https://zouhirmahjoubi.github.io/open-agentic-web-challenge/ \
  --chrome /usr/bin/google-chrome

# the tests
node --test tests/*.test.mjs

# the page checks: OCR, pills, comparison, the French read
node tools/dev/ocrcheck.mjs http://localhost:8099/ http://localhost:8099/tests/fixtures/scan-page.pdf
node tools/dev/pillshot-static.mjs http://localhost:8099/ /dev/null x 1
node tools/dev/demoshot.mjs <url> <french fixture url>
```

Fixtures regenerate: `python3 scripts/make-skewed-fixture.py`, `python3
scripts/make-arabic-fixture.py`, `python3 tools/dev/make_scan.py`. The Arabic one needs Pillow
with the RAQM layout engine and the Amiri font that is committed beside it.
