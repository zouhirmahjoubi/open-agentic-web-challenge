# The two-minute demo, click by click

Everything here is on the live site and works today:
https://zouhirmahjoubi.github.io/open-agentic-web-challenge/

Have two files on the desktop before you start: `scan-page.pdf` and `french-invoice.pdf`,
both from `tests/fixtures/` in this repo (download them from the GitHub page). Have a model
key ready and already working — a Groq or Google AI Studio key on a fresh free tier. The one
thing that can spoil a recording is a rate-limited key, and it is not worth a retake.

Record the browser window only, no face, no voice-over script needed beyond the lines below.
Two minutes is short: do not explain the architecture, show it.

## 0:00 — the first frame

Open the URL. Say: *"Any document becomes an agent another agent can talk to. Nothing is
uploaded, and every answer carries the page it came from."*

Do not scroll yet. The headline and the three claims are the whole pitch.

## 0:10 — the document is read in the browser

Click the **Invoice** chip (top of "The document" panel).

Facts appear, each with `p. 1`, and below them the page list shows each page's opening words
with its OCR badge. Say: *"This is what the page read out of the document, and every fact
names the page it came from."*

The way into the page itself is the citation, which comes with the answer in the next beat.

## 0:25 — a key, and a real answer

Scroll to **Ask the document**. Paste your key into the key field, press **Save and start**.

Type: `What is the total and when is it due?` and press **Send**.

When the answer lands, a row of small numbered pills appears under it. Hover the first pill:
the quote and the two lines around it appear. Click it: the page view opens with the quote
highlighted. The same citations are listed under the chat, and they open the page too. Say: *"Every fact is checkable in one gesture, and the site refuses a citation
the document does not hold."*

## 0:55 — a scan, read in the tab

Drag `scan-page.pdf` onto the page (or use the file field in "The document", or the drop
zone it shows).

The badge says `OCR 94%` and the status names the fingerprint. Say: *"That was a scan with no
text layer: the page read it itself, and it tells you how sure it is."*

## 1:10 — a French page

Drag `french-invoice.pdf` on. The status says **Read as French.** and the facts are in
French, with the right total. Say: *"English, French and Arabic, each with its own model."*

## 1:25 — two documents

Click **Add a second document**, then **Use the contract sample**. Ask something like
`Which dates changed?` The comparison is deterministic on the page; the model only explains
it. Say: *"The diff is computed, not guessed."*

## 1:40 — another agent calls this one

Open https://zouhirmahjoubi.github.io/open-agentic-web-challenge/peer/ and send the question
that is already in the box.

A consent card appears. Click **Allow**. The answer comes back with a page and a quote. Say:
*"That is a different site calling this network, on my key, with my permission."*

## If something goes wrong

- **A rate-limit message instead of an answer.** Say so, and stop the take: the free tier is
  metered per minute. Wait a minute, or use a key that is not on a free tier.
- **A page reads badly.** That is the honest case, and the per-page confidence says so. Use
  the straight fixture rather than fighting it on camera.
- **No time left.** The first three beats (document, facts, one cited answer with pills) are
  the submission. Drop the rest.

## What not to claim

- No server, no account, no upload: true, and worth saying once.
- English, French and Arabic OCR: true. Not "any language".
- Two documents in one tab, nothing kept between visits: true, and it is the limit as well as
  the feature.
