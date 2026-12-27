# Calling Paper Agent from another agentic website

Paper Agent publishes one agent network that reads a document and answers about it. This
page is the contract for a calling site's agent. It follows the spec's composition model:
the caller's browser loads this site's published network, runs it on the caller's own
model and key, and returns the answer through the normal tool-result path.

## The address

| What | Where |
| --- | --- |
| Network URL | `https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent` |
| Manifest | `https://zouhirmahjoubi.github.io/open-agentic-web-challenge/agent-manifest.json` |
| Network definition | `https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent.network.json` |
| Origin to allow | `https://zouhirmahjoubi.github.io` |

A network URL is the folder holding the manifest, then the network's name (§3.2). The
manifest and the network file are public and send `Access-Control-Allow-Origin: *`.

## What the caller does

1. List the network URL in the calling agent's `tools`.
2. List `https://zouhirmahjoubi.github.io` in the calling site's `allowed_peers`, and add
   a `link_labels` entry so the consent card names this site.
3. Send the document's text and the question in one request. The text must travel in the
   request: **this site keeps no copy of any document**, so it cannot look one up, and it
   has no session with the caller.
4. Read the JSON answer. Its visitor approves one consent card before anything is sent;
   the key never leaves the caller's browser, and this site never sees it.

## The request

Write it as plain language, and include the text in full. Keep names, emails, phone
numbers and anything that identifies a person out of it: the document's own text is what
this network needs.

```
Return a JSON answer. Document text:
--- page 1 ---
<the document's text, with page markers where the caller has them>
Question: what is the total, and when is it due?
```

Page markers: `--- page 2 ---` on its own line, or a form feed. Text without markers is
page 1.

## The answer

One JSON object, and nothing else:

| Field | Type | Meaning |
| --- | --- | --- |
| `answer` | string | the answer in one or two sentences |
| `value` | string or null | the single value asked for |
| `page` | integer or null | the page the value is on, counted from the markers |
| `quote` | string or null | the words on that page, copied exactly |
| `not_found` | boolean | true when the document does not state it |
| `confidence` | string | `high`, `medium` or `low` |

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

`get_capabilities` returns this contract in machine-readable form, so a caller can read it
before it sends anything.

## What it will not do

- It does not take a document out of a URL, an attachment or a session: only the text in
  the request.
- It does not keep, log or return the text it was sent, beyond the answer.
- It does not guess. If the text does not state the value, `not_found` is true and
  `value`, `page` and `quote` are null.
- It does not sign, send, file, pay or give legal advice.
- It reads at most 600,000 characters per call, and counts at most 120 pages.

## The two shared reads

`bridge/bridge-actions.js` shares these with every site, because neither keeps state:

| Action | Input | Returns |
| --- | --- | --- |
| `get_capabilities` | none | what the network offers, how to send a document, and the answer contract |
| `analyse_text` | `text` (required), `question` | the candidate facts with pages and lines, and the passages matching the question |

Both run in a hidden frame on this site's origin. Neither can reach the document in this
site's own visitor's tab: that document exists only in that tab's memory.

## Check it before you rely on it

From the spec repository:

```shell
node skills/agentify-website/scripts/check_partner.mjs \
  https://zouhirmahjoubi.github.io/open-agentic-web-challenge/paper_agent \
  --origin https://your-site.example
```

It reads this site's public files the way a browser on your site would, and prints what
your agents can reach, plus the two lines to add to your manifest and network.
