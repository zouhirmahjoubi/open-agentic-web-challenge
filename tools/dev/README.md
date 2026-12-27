# Development harnesses

These are the scripts used to check the site while building it. They are not part of the
site: nothing under `tools/` is loaded by the page, and a judge can ignore this folder.

They drive the page in headless Chrome over the DevTools protocol, because the things worth
checking here only happen in a browser: OCR in a worker, the citation pills under a real
answer, a consent card from a peer site.

- `cdp.mjs <url> [waitMs] [expression]` — load a page, print console output and one evaluated
  expression. The quickest way to see what a page really does.
- `chat.mjs <url> <keyFile> <message> [waitMs]` — put a real key in AI model settings, send one
  message, print the chat. The key is read from a file and never printed.
- `ocrcheck.mjs <url> <fileUrl>` — load a PDF into the page the way a visitor would, print the
  OCR badge, the status line and the facts.
- `demoshot.mjs <url> <fileUrl>` — the comparison panel and a French page read, with
  screenshots. This is how `docs/screenshots/` was made.
- `pillshot.mjs` / `pillshot-static.mjs` — the citation pills. The static one records a
  citation through the page's own code and adds a question and an answer the way the runtime
  adds them, so the pills can be checked without spending a model call.
- `ocr_measure.mjs`, `make_scan.py` — the word-accuracy measurement and the synthetic scan.

They expect `google-chrome` on the path and a key file for the ones that need a model.
