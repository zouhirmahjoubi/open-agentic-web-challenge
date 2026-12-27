# Paper Agent

**Any document becomes an agent other agents can talk to.**

Drop an invoice, a contract, a ticket or a receipt on the page. The site reads it in the
browser, and a network of agents answers questions about it — the total, the dates, the
parties, the line items, the terms — with the page each answer came from. Another
agentic website can call the same network and get the same answer as JSON, with no human
in the loop.

Submission for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
conforming to the [Minimum Viable Specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
(MVP Profile 0.2/0.3) for a worldwide agentic web. MIT licence.

- **Live site:** https://zouhirmahjoubi.github.io/open-agentic-web-challenge/
- **Network URL:** https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent
- **Named networks:** `paper_agent_invoice` and `paper_agent_contract`, the same graph
  published as entry points for one kind of document (see [Three published
  networks](#three-published-networks-and-what-that-does-not-mean))
- **Conformance:** `node conformance/check_site.mjs <the live URL>` → `Result: PASS` (see [Conformance](#conformance))

## Why this, and not another chatbot

The agentic web's hard problem is not conversation, it is **grounding**: an agent is only
useful if the thing it reads is the real thing, and if what it says can be checked. A
document is the case every business has: an invoice, a contract, a ticket, a receipt, a
policy. People already have them as PDFs; agents cannot read them; and the data in them is
private in a way that rules out "upload it to our server".

So this site does three things the spec asks for, in the shape of one product:

1. **A page whose content other agents can query.** The published network answers about
   whatever document is in the tab, with page references. That is the agentic-web thesis
   applied to the most common private document.
2. **Grounding you can check.** Every answer carries the page and a quote copied from it.
   The page's own reader proposes candidate facts; the agents must check them against the
   text; a value the document does not state is reported as missing, never guessed.
3. **Nothing leaves the tab.** The PDF is parsed in the browser. There is no server, no
   upload and no stored document, so the host has nothing to lose.

## What it does

**On the page.** A visitor drops a PDF, a photo of a page, or a `.txt`/`.md` file, or
loads one of three bundled samples. The page reads it page by page — a page with no text
layer, such as a scan, is drawn at about 200 dpi and read with OCR in the same tab — keeps
the page breaks, and lists the candidate facts it can see: amounts (total, subtotal, tax), dates (issue, due, expiry),
parties, the document's identifier, line items, and sentences that state terms such as
cancellation. Then the visitor talks to the network: *what is the total and when is it
due?*, *who is it billed to?*, *what happens if I pay late?*, *what are the cancellation
terms?* The assistant answers with the page and a quote, and says plainly when the
document does not state something. The visitor can correct a value (the agent records it
with `record_fact`), and can forget the document (the browser asks before it is wiped).

**Document against document.** A second slot takes another document, and the page aligns
both documents' candidate facts field by field — each amount, date, party, identifier,
line item and term, with the page it is on in each document, and whether the two differ.
`compare_documents` hands that alignment to the agents, which explain the differences and
cite both pages: *does this invoice match the purchase order?*, *what changed between these
two versions of the contract?* A field only one document states is marked as such, never
treated as equal. The page does the alignment; the model never invents a diff.

**From another agentic website.** A caller lists the network URL in its agent's tools and
this origin in its `allowed_peers`. Its visitor sees one consent card, then this network
runs in *that* visitor's browser on *that* visitor's key, and the calling agent sends the
document's text and a question in one request. This site keeps no copy, so the text
travels in the call. [`peer/`](peer/) is a second agentic website that does exactly this:
a school desk that holds a fee agreement and asks Paper Agent to read it.

## How it is built

```
index.html              the page: drop zone, facts table, pages, the assistant
styles.css              the page's design, and the runtime's theme variables
js/doc-core.js          the document engine: pages, BM25 passage search, snippets (no DOM)
js/ocr.js               OCR for pages with no text layer, in a worker, self-hosted
js/deskew.js            the page's tilt, measured from the reader's own word boxes
js/doc-facts.js         candidate facts: amounts, dates, parties, ids, items, terms
js/app.js               the page object: state, load, render, and every operation
js/samples.js           three sample documents, so the site works on first load
site-actions.js         the operations, registered as the agents' website_* tools
site.js                 mounts the runtime and writes the confirmation dialog
paper_agent.hocon       the agent network, in Neuro SAN HOCON (the source of truth)
agent-manifest.json     the site's public manifest: network, router, peer policy, actions
bridge/                 what other sites load: two shared, stateless reads
runtime/                the browser runtime, copied unchanged from the spec repo
lib/pdfjs/              pdf.js (Apache-2.0), self-hosted, for the PDF text layer
lib/tesseract/          tesseract.js and the English model (Apache-2.0), self-hosted
peer/                   a second agentic website that calls this one
tests/                  Node tests for the document engine and the actions
docs/                   the challenge notes and the contract for calling agents
```

The agent network is two agents:

| Agent | Job | Tools |
| --- | --- | --- |
| `paper_assistant` (front) | answers the visitor, compares two documents, and answers a calling agent in JSON | all nine site actions, plus `paper_facts` |
| `paper_facts` | returns the whole fact sheet, one fact per line, with page and quote | the four document reads |

The nine site actions, which the runtime offers to the model as `website_*` tools:

| Action | Effect | What it does |
| --- | --- | --- |
| `get_document_state` | read | what is loaded, what is confirmed, what this site can and cannot read |
| `search_document` | read | the pages holding the words a fact would be written with, with a passage each |
| `read_page` | read | one page's text |
| `extract_facts` | read | the candidate facts, each with its page and the line it came from |
| `compare_documents` | read | both documents' facts aligned, with both pages and what differs |
| `record_fact` | write | records a fact the visitor confirmed |
| `forget_document` | irreversible | wipes the document and its facts; the browser asks first |
| `get_capabilities` | read | what the network offers a caller, and the shape of its answers |
| `analyse_text` | read | reads text a caller sends, and answers its question |

`bridge/bridge-actions.js` shares the last two with every site (`callerOrigins: ["*"]`),
because both are stateless: they return the analysis of text the caller sent, and the
public catalog. The document in this tab is never reachable from another origin.

## Run it

No build step, no dependencies to install: it is static files.

```shell
# any static server that sends CORS on the JSON files; the spec repo ships one
node agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080
# then open http://127.0.0.1:8080/
```

Open **⚙ AI model settings**, choose a provider (Google AI Studio, Groq, OpenRouter,
Otari, OpenAI and others are listed), paste your own key, and press **Save and start**.
The key stays in your browser and goes only to that provider.

The default router is Groq with `openai/gpt-oss-120b`, which the author's free-tier key
reaches. Free tiers are metered per minute (Groq's is 8,000 tokens a minute), and one turn
costs two to four model calls, so a long conversation on a free tier can pause with the
provider's own rate-limit message. The runtime reports that honestly instead of failing
silently; wait a minute, or use a paid tier or another provider.

Rebuild the network after changing `paper_agent.hocon`, `agent-manifest.json` or the
action names:

```shell
node agentic-web/skills/agentify-website/scripts/build_network.mjs \
  paper_agent.hocon --manifest agent-manifest.json
node agentic-web/skills/agentify-website/scripts/build_network.mjs \
  paper_agent.hocon --manifest agent-manifest.json --check
```

`build_network.mjs` writes `paper_agent.network.json`, `agent-mcp.json`, the
`.well-known/` discovery files and the bridge's own manifest, and checks the network
against the runtime's validator. Never edit those generated files by hand.

## Three published networks, and what that does not mean

The manifest publishes three networks: `paper_agent`, and two named entry points,
`paper_agent_invoice` and `paper_agent_contract`. They run the same agent graph and the same
site actions; the named ones change only the front agent's scope, its description and its
sample questions, so a caller can ask for "the invoice reader" by name.

What this is **not**: a network per document. The document lives in the visitor's tab and is
never published, so a dropped PDF cannot have a network of its own, because there would be
nothing public to fetch. A named network is an entry point for a kind of document, and the
visitor still loads the document in the page. The spec's model is a static published network
per name, resolved through the manifest; this site keeps that model and does not pretend
otherwise.

The two named files are generated, never hand-edited: the spec repository's
`build_network.mjs` builds one network per manifest (it validates the HOCON it is given
against `networks[0]`), so `scripts/build_named_networks.mjs` derives them from the built
`paper_agent.network.json`, changing only the front agent's name, scope and sample
questions. Run the base build first, then the script.

## How another agent calls it

This is the whole contract. A caller needs no key from this site and no account.

1. In the calling network's front agent, list this network's URL in `tools`:

   ```hocon
   "tools": ["https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent"]
   ```

2. In the calling site's `agent-manifest.json`, allow this origin, and label the partner
   for the consent card:

   ```json
   "allowed_peers": ["https://zouhirmahjoubi.github.io"],
   "peer_policy": { "mode": "closed", "deny_origins": [] }
   ```

   ```hocon
   "link_labels": {
     "https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent": "Paper Agent"
   }
   ```

3. The calling agent sends the document's text and its question in one request. The text
   must be in the request every time: this site stores nothing, so it cannot look a
   document up. Its visitor approves one consent card before anything is sent.

4. It gets one JSON object back:

   ```json
   {
     "answer": "The total is 1 728,00 EUR, due on 15/02/2027.",
     "value": "1 728,00 EUR",
     "page": 1,
     "quote": "Total ......... 1 728,00 EUR",
     "not_found": false,
     "confidence": "high"
   }
   ```

   Page numbers come from page markers in the text (`--- page 2 ---`, or a form feed), or
   are 1 when the text has none. The caller's agent can also call `get_capabilities` first
   for the same contract in machine-readable form. Full details, including what the answer
   may not contain, are in [docs/for-agents.md](docs/for-agents.md).

`peer/` is a working caller: open `/peer/` after pasting a key, ask "Ask Paper Agent what
the cancellation terms are, and give me the page", allow the consent card, and the desk
answers with page 1 of the agreement and the quote it got from this network.

## OCR, and how well it reads

A PDF page with fewer than about 40 characters of text is treated as a scan: the page is
drawn to a canvas at 2.2× (about 200 dpi for A4) and read with
[tesseract.js](https://github.com/naptha/tesseract.js) 5.1 in a Web Worker with WebAssembly.
The engine, its worker and the English fast model are served from `lib/tesseract/` on this
site: no third-party script runs at runtime, and nothing about the page leaves the tab.
Image files (`.png`, `.jpg`, `.webp`) are read the same way.

**Measured, not claimed.** On a scan-like page made for the test — the invoice above drawn
at 200 dpi, rotated 0.6°, blurred, JPEG-compressed at quality 62 and given sensor noise —
with the same fast model the site ships:

| Measure | Result |
| --- | --- |
| Word accuracy (1 − word edits ÷ words) | **97.4%** (77 words, 2 edits) |
| Engine confidence | 92.0 |
| Time per page | 0.7 s in Node on this machine |

The two misses were the large "INVOICE" heading at the top of the rotated page, and an
extra colon after "Total ........". Every amount, date, invoice number and party line came
out exactly, which is what the extractor needs.

The same page, as a one-page PDF with no text layer (`tests/fixtures/scan-page.pdf`), loaded
in the page in headless Chrome reads: *"1 page, 502 characters. 1 page read with OCR
(confidence 94%)"*, the page list shows an `OCR 94%` badge, and the extractor still finds
the invoice number, both parties, both dates and both line items. So the browser path is
verified, not only the Node measurement.

A page is read in the language it is written in. The first read is English, because that
model is always there; what it returns is enough to tell whether the page is really French or
Arabic, and if it clearly is, the page is read again with that model and the status says
*"Read as French."* Reading a French page with the English model does not fail, it produces
confident nonsense, so this matters more than it sounds. Three models ship in
`lib/tesseract/`: English, French and Arabic. A page whose language is unclear is read as
English and not guessed at.

Every dropped file gets a fingerprint: the SHA-256 of the file and of each page's text,
shown as the first twelve characters in the status line and handed to the agents with the
rest of the page state. It is what lets a citation name the exact bytes it came from, and
two sites compare documents without sending them to each other. It is computed in the
browser, and nothing is uploaded to compute it.

A page that has been photographed at an angle is straightened before it is read. The tilt is
measured from the boxes of the words the first read found, and the page is turned by that
angle and read again. On a copy of the same page turned by six degrees
(`tests/fixtures/skewed-page.pdf`, made by `scripts/make-skewed-fixture.py`), the page
reports *"1 page was straightened before reading (up to 6°)"*, and the read goes from
242 characters at 75% confidence to 283 characters at 93%. The first version of this
measured the tilt from the image instead, and on that same fixture it found zero degrees:
real ink is sparse and grey, and the page's border lines up at zero and outvotes the text.
That is why the fixture is in the repo — a skew check has to be judged on a turned page, not
on lines drawn by hand.

This is a synthetic scan, not paper from a physical scanner: no dust, no staple shadows, no
page curvature. Expect less on a bad phone photo. What OCR will not do, and the page says
so: handwriting, decorative or very small type, tables with ruled lines, and faint
photocopies. Those come out wrong or empty, and the per-page confidence is the honest
signal.

## Conformance

Judges run `conformance/check_site.mjs` from the spec repo. The same script, on the live
site, on 27 December 2026:

```
Result: PASS. The files and the page meet the Stage 1 criteria.
```

All of `S1`–`S2`, `M1`–`M5`, `L1`, `N1`–`N12`, `F1` and the page checks `P1`–`P6` pass,
with no warnings: the manifest and network are public and CORS-readable, the network is
resolved data, the page runs the network on a real model (Groq answered `200` with
`openai/gpt-oss-120b`), the agents call a grounded capability, a dialog opens before the
irreversible `forget_document`, and the visitor's key goes only to the model router.

## What works, and what is a stub

Works end to end: PDF and text reading in the browser; the page-by-page index and search;
candidate facts with pages; the two-agent network answering with page and quote; recording
a confirmed fact; forgetting the document behind a confirmation dialog; the BYO-key
settings for any OpenAI-compatible provider.

The callable side is verified end to end: the school desk in `peer/` reads its own fee
agreement, the consent card names `zouhirmahjoubi.github.io` with a token estimate, and
after Allow this network answers with the cancellation terms, page 1 and the quote.

Honest limits:

- **OCR reads print, not handwriting.** Measured below; the page shows each OCR page's
  confidence, and a page that reads badly says so.
- **PDF, text and images only.** No Word or Excel.
- **One tab.** Two documents at most, and nothing is kept between visits, by design.
- **The comparison is field-level.** It aligns what the reader extracted; a clause that
  changed wording without changing a field is found by the agents' own search, not by the
  diff, and the README says so rather than pretending the diff is complete.
- **Page numbers are the document's own.** For a PDF they are the PDF's pages, not the
  numbers printed on them; for text they come from the markers.
- **The extractor is a first pass.** Its patterns cover the common shapes of invoices,
  contracts and tickets; the agents check what they report, and say when a field is
  missing rather than guessing.
- **No generative UI.** CRUSE is off (`render_cruse` costs about a thousand tokens on
  every model call, which the free tier cannot spare); answers are Markdown.
- **OCR is the fast English model.** A French or Arabic document reads poorly: the model is
  English, and a language pack is 2 MB each. Adding `fra` or `ara` is one file and one line.
- **Free tiers are slow to demo.** See the note under [Run it](#run-it).

## Licence

MIT, see [LICENSE](LICENSE). The browser runtime in `runtime/` comes from the
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository and keeps its
own licence (`runtime/LICENSE.txt`); pdf.js in `lib/pdfjs/` is Apache-2.0.
