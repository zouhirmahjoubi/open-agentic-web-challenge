# Devpost submission text — Paper Agent

Copy each section into the matching field on the submission form. English, as the rules
require. The Devpost fields are: Inspiration, What it does, How we built it, Challenges we
ran into, Accomplishments that we're proud of, What we learned, What's next, Built with,
and the links.

- **Project name:** Paper Agent
- **Tagline (one line):** Any document becomes an agent other agents can talk to.
- **Live site:** https://zouhirmahjoubi.github.io/open-agentic-web-challenge/
- **Agent network URL:** https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent
- **Source:** https://github.com/zouhirmahjoubi/open-agentic-web-challenge
- **Video:** _to be recorded in the entrant's own voice, under two minutes, public on YouTube_

---

## Inspiration

An agent is only useful if what it reads is the real thing and what it says can be checked.
The documents every business already has — invoices, contracts, tickets, receipts — are the
hardest case for that: they are private, they are PDFs, and "upload it to our server" is
exactly what people do not want to do with them.

The Open Agentic Web brief points at the same gap from the other side: a page whose content
other agents can query. So we built the smallest honest version of that: one document, read
in the browser, answered with the page each fact came from, and a network another agentic
website can call to get the same answer as JSON.

## What it does

Drop a PDF — or a photo of a page, or a `.txt` — and the site reads it in the browser. Then
a two-agent network answers questions about it: the total, the dates, the parties, the line
items, the cancellation and payment terms.

**Every answer carries the page and a quote from it.** Ask "what is the total on this
invoice, and when is it due?" and the answer is `Total: 1 728,00 EUR (page 1 — "Total
......... 1 728,00 EUR")` and `Due date: 15/02/2027 (page 1 — "Due date: 15/02/2027")`. Ask
what the cancellation terms are, on a document that has none, and it says the document does
not state them instead of inventing a clause.

- **Scanned pages are read with OCR**, in the same tab, with the engine, its worker and its
  model served from this site. On a 200 dpi scan-like page the measured accuracy is **97.4%
  of words**, with the engine's own confidence shown per page (94% on the bundled scan
  fixture). A page that reads badly says so.
- **Two documents can be compared.** Load an invoice and a purchase order, or two versions
  of a contract, and ask whether they match or what changed. The page aligns both documents'
  candidate facts field by field — each value with the page it is on in each document, and
  what differs or what only one document states — and the agents explain the differences
  with citations from both.
- **Nothing is uploaded.** The file is parsed in the tab; there is no server, no storage and
  no account. The visitor brings their own model key and it goes only to their provider.
- **Another agentic website can call the network.** A caller lists the network URL in its
  agent's tools and this origin in its `allowed_peers`; its visitor sees one consent card
  naming the origin and an estimated token cost, and after they allow it this network runs
  in their browser on their key. The repository ships a second agentic website (`peer/`, a
  school front desk holding a fee agreement) that does exactly that: its agent reads its own
  document, asks Paper Agent to read it, and passes back the cancellation terms with page 1
  and the quote. No human in the loop.

## How we built it

The spec's own toolchain, used rather than approximated:

- The browser runtime is copied **unchanged** from
  [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
  (`skills/agentify-website/runtime/`).
- The network is written in **Neuro SAN HOCON** (`paper_agent.hocon`) and built with that
  repository's `build_network.mjs`, which emits the resolved `paper_agent.network.json`, the
  discovery files and the bridge page, and validates the network against the runtime's own
  parser and rules. Generated files are never edited by hand.
- The site's operations are registered as site actions and offered to the model as
  `website_*` tools: `get_document_state`, `search_document`, `read_page`, `extract_facts`,
  `compare_documents`, `record_fact` (write), `forget_document` (irreversible, behind the
  browser's own confirmation dialog), plus `get_capabilities` and `analyse_text`, the two
  stateless reads shared over the bridge with other agentic sites.
- The document engine (`js/doc-core.js`, `js/doc-facts.js`) is plain JavaScript with no DOM
  and no network: pages, search, snippets, and candidate facts for amounts, dates, parties,
  identifiers, line items and term sentences, each with the page and the line it came from.
  The page and the bridge share it, and the Node tests run it directly.
- PDF text comes from a self-hosted **pdf.js**; scanned pages are drawn at about 200 dpi and
  read by **tesseract.js** in a Web Worker with WebAssembly. Both are vendored, so no
  third-party script runs at runtime and no page content leaves the tab.
- `conformance/check_site.mjs` from the spec repository, the script judges run, passes on
  the live URL: **PASS, 28 checks, no warnings**, including a real model request
  (`api.groq.com`, `openai/gpt-oss-120b`, HTTP 200), the grounded-capability check, the
  confirmation-before-irreversible check, and the check that the visitor's key goes only to
  the model router.

## Challenges we ran into

- **Page numbers have to survive.** A PDF's text has no notion of pages once extracted, so
  the reader keeps the page breaks explicitly and everything downstream carries them. Text
  files use `--- page N ---` markers; a caller's text is read the same way.
- **"Not stated" is a result.** The extractor proposes candidates; the agents must check them
  against the text and report what is missing as missing. Keeping that rule in the
  instructions, and making the page's own reads say it, was most of the prompt work.
- **Scanned pages.** A PDF with no text layer returns nothing, so the page has to detect that
  (fewer than about 40 characters on a page), render the page itself and OCR it — and then
  be honest that OCR is not perfect.
- **Comparison without inventing a diff.** We made the alignment deterministic on the page
  and left the model only the explanation and the citations, so it cannot fabricate a change
  that is not in either document.
- **The free tier.** Groq's free tier allows 8,000 tokens a minute, and one turn costs two to
  four model calls, so a long conversation can pause with the provider's rate-limit message.
  The runtime reports that honestly; we turned CRUSE off because `render_cruse` adds about a
  thousand tokens to every call, and we made a typical question a two-call turn.

## Accomplishments that we're proud of

- A grounded answer you can check: page number and an exact quote, every time, from a
  document that never left the browser.
- 97.4% word accuracy from OCR running entirely in the page, with per-page confidence shown
  rather than hidden.
- A second agentic website really calls the first one: consent card, then the peer's network
  running on the caller's key, then an answer with a page and a quote.
- Citations you can check without a click: numbered pills under each answer, each one jumping
  to its page and highlighting the quote, and showing the quote with the two lines around it
  on hover. No citation reaches the page unless the document holds the words.
- A French or Arabic page is read with the right model, not the English one: the site says
  "Read as French." and extracts the French facts. A tilted page is straightened first, and
  says so.
- Three published networks, not one: `paper_agent`, `paper_agent_invoice` and
  `paper_agent_contract`, so a caller can ask for the invoice reader by name.
- Pass/fail conformance with zero warnings, using the judges' own script, on the public URL.

## What we learned

- The hard part of an agentic web is not the model call; it is the grounding contract — what
  the agent may say, where each fact came from, and what it must refuse to say.
- Deterministic work belongs on the page and judgement belongs to the model. Splitting them
  that way made both easier to test and much easier to trust.
- A per-page confidence number is worth more than a promise: it tells a visitor which page to
  check by hand.

## What's next

- **More OCR languages.** English, French and Arabic ship today (three models in
  `lib/tesseract/`); Spanish, German and Portuguese are one pack each.
- **Clause-level comparison.** The diff is field-level today; a clause that was reworded
  without changing a field is found by the agents' search, not by the diff. Aligning
  paragraphs, not only fields, is the next step.
- **A paid or Otari-funded default router** so a visitor can try the site without a key of
  their own, and so a demo is not limited by a free tier's per-minute budget.
- **An A2A agent card** and a listing in the community agentic-websites list, so other sites
  can discover the network.

## What is honest about the limits

- **OCR reads three languages** (English, French, Arabic: the Arabic fixture reads at 79%,
  which is visibly worse than the 88% French and 94% English reads, and the badge says so) and printed text: handwriting,
  decorative or very small type, ruled tables and faint photocopies fail. Each OCR page shows
  its confidence, and a page whose language is unclear is read as English rather than
  guessed at. The French fixture reads at 88% and extracts the right total; that is a clean
  synthetic page, not a phone photo.
- **Comparison is field-level.** It aligns what the reader extracted, with both pages; a
  reworded clause is found by the agents' search, not by the diff.
- **Free tiers are metered.** On Groq's free tier a long conversation can pause with the
  provider's rate-limit message; a paid key or Otari credits remove that.
- **Two documents, one tab.** Nothing is kept between visits, by design — the privacy
  property and the limit are the same design decision.
- **No Word or Excel files**, and no OCR of a scan too faint to read.

## Built with

`Neuro SAN HOCON` · the `nsdeploy` browser runtime from the agentic-web spec repository ·
`JavaScript` (ES modules, no framework, no build step) · `pdf.js` (Apache-2.0) ·
`tesseract.js` + WebAssembly (Apache-2.0) · `Web Workers` · `JSON Schema` · `CORS` ·
`GitHub Pages` · `OpenAI-compatible` model APIs (Groq by default; Otari, Google AI Studio,
OpenRouter and others selectable) · `Node.js` for the build, the tests and the conformance
run.

## Try it out

1. Open https://zouhirmahjoubi.github.io/open-agentic-web-challenge/ — a sample invoice is
   already loaded.
2. In **⚙ AI model settings**, choose a provider, paste your own key, **Save and start**.
3. Ask: *what is the total on this invoice, and when is it due?* Then *what are the
   cancellation and payment terms?*
4. Drop a scanned PDF, or click **Use the contract sample** under "Second document" and ask
   *what changed between the two?*
5. To see the callable side, open
   https://zouhirmahjoubi.github.io/open-agentic-web-challenge/peer/ — the school desk — and
   ask *Ask Paper Agent what the cancellation terms are, and give me the page.* Allow the
   consent card.

The site needs a key because the host pays for no model calls; without one it says so and
sends nothing.

---

## Screenshots to upload (chosen, not attached)

Three stills, in this order. All are of the live site, captured 27 December 2026. The
files are in this agent's downloads folder; nothing has been uploaded to Devpost yet.

1. **`cloud-browser-20261227-010559.png` — the product, above the fold.**
   Why: it shows the headline ("Any document becomes an agent other agents can talk to"),
   the three promises (nothing uploaded, you bring the key, callable), and the document
   panel with the sample invoice's ten facts each carrying its page. It answers "what is
   this?" in one look, and the facts table with page numbers is the claim that matters.

2. **`cloud-browser-20261227-012418.png` — a scanned PDF read with OCR.**
   Why: it is the hardest gap closed, and the still shows the evidence rather than asserting
   it: `scan-page.pdf · PDF · 1 page · 502 characters` with the facts table filled from a
   document that has no text layer at all, next to the drop zone that says scanned pages are
   read with OCR in the tab. Use the status line under the facts (it reads "1 page read with
   OCR (confidence 94%)") when cropping, or mention the 94% in the caption.

3. **`cloud-browser-20261227-012422.png` — document against document.**
4. **`docs/screenshots/french-read.png` — a French page read with the French model**
   ("Read as French.", 88%), and `docs/screenshots/comparison.png` — two documents compared.
5. **`docs/screenshots/citation-pills.png` — the pills under an answer, and
   `docs/screenshots/citation-hover.png` — the quote with the lines around it on hover.**
   These two are the clearest picture of what the product is for: a claim you can check in
   one gesture. They are in the repo so they survive a wiped downloads folder.
   Why: it shows the comparison table with both documents' values and both page numbers —
   `TOTAL 1 728,00 p. 1` against `24 000,00 p. 2`, `ISSUE DATE 12/01/2027 p. 1` against
   `03/02/2027 p. 1`, and `not stated` where one document has no such field. That is the
   difference between a toy and something a company would use, and the "not stated" cells
   are the honest part.

What these stills cannot show, and the video should: the **consent card** before another
site's network is contacted, and an **answer with its page and quote** in the chat. Both
need a model key and a live turn, so they belong in the recording: ask one question, show
the answer's page and quote, then open `/peer/` and show the card, Allow, and the desk's
answer with page 1.
