// Numbered citation pills under each answer, built by watching the chat the runtime draws.
//
// The runtime is the spec's, unchanged. So the page does not ask it to render anything: it
// watches the message list, and when an answer stops changing it adds one row of small
// numbered pills under that answer. A pill jumps to its page and highlights the quote, and
// hovering it shows the quote with the two lines around it, so "is this real?" is answered
// without a click. The citation list below the chat stays the full record.

/** How many lines of the page to show either side of the quote. */
export const CONTEXT_LINES = 2;

/**
 * The quote and the lines around it, taken from the page's own text.
 *
 * @param {string} pageText The page's text.
 * @param {string} quote The words the citation claims are on the page.
 * @param {number} [span] Lines to show either side.
 * @return {{before: string[], quote: string, after: string[]}} The neighbourhood, or the
 *   quote alone when the page text does not hold it.
 */
export function contextLines(pageText, quote, span = CONTEXT_LINES) {
  const lines = String(pageText || "").split("\n");
  const wanted = normalize(quote);
  const at = lines.findIndex((line) => normalize(line).includes(wanted));
  if (!wanted || at === -1) {
    return { before: [], quote: String(quote || "").trim(), after: [] };
  }
  const before = lines.slice(Math.max(0, at - span), at).map(trim).filter(Boolean);
  const after = lines.slice(at + 1, at + 1 + span).map(trim).filter(Boolean);
  return { before, quote: trim(lines[at]), after };
}

/** Lowercase, collapse spaces, straighten quotes: enough to find a line that holds a quote. */
function normalize(text) {
  return String(text || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function trim(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

/** The classes the runtime uses for its own widgets, which are not answers. */
const NOT_AN_ANSWER = ["ns-turn-status", "ns-consent", "ns-linker", "ns-action-window", "ns-cite-pills"];

/**
 * Watches one chat container and puts a pill row under each answer.
 *
 * A turn's pills are the citations recorded while that answer was being written, so the
 * row belongs to the answer above it even when the conversation has several.
 */
export class CitationPills {
  /**
   * @param {object} options The wiring.
   * @param {HTMLElement} options.container The element the runtime draws messages into.
   * @param {function(): object[]} options.citationsOf Every citation recorded so far.
   * @param {function(object): string} options.pageTextOf A citation's page text.
   * @param {function(object): void} options.onPick Called with the citation a pill picks.
   */
  constructor({ container, citationsOf, pageTextOf, onPick }) {
    this.container = container;
    this.citationsOf = citationsOf;
    this.pageTextOf = pageTextOf;
    this.onPick = onPick;
    this.attached = 0;
    this.awaiting = false;
    this.watched = new WeakSet();
    this.observer = null;
    this.timers = new Map();
  }

  /** Start watching. Safe to call twice. */
  start() {
    if (this.observer || !this.container) {
      return this;
    }
    // Messages already on screen when the page starts are not answers to a question just
    // asked, so they are marked as seen and never get a row of their own.
    for (const bubble of this.container.querySelectorAll(".ns-msg.bot")) {
      this.watched.add(bubble);
    }
    this.observer = new MutationObserver((records) => this.onMutations(records));
    this.observer.observe(this.container, { childList: true, subtree: true, characterData: true });
    return this;
  }

  /** Stop watching, and forget any pending answer. */
  stop() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    return this;
  }

  /** Notice new answers, and restart the settle timer for the one being written. */
  onMutations(records) {
    for (const record of records) {
      // An answer arrives as a new node, and then changes as its text streams in. Both
      // show up here, so each record is checked for the bubble it belongs to.
      const candidates = [];
      const target = record.target && record.target.nodeType === 1 ? record.target : record.target && record.target.parentElement;
      if (target && target.closest) {
        candidates.push(target.closest(".ns-msg.bot"));
      }
      for (const node of record.addedNodes || []) {
        if (node.nodeType !== 1) {
          continue;
        }
        // A visitor's question starts a turn: the next answer is the one that may take
        // the citations recorded from here on.
        if (node.matches && node.matches(".ns-msg.user")) {
          this.awaiting = true;
        }
        candidates.push(node.matches && node.matches(".ns-msg.bot") ? node : node.querySelector && node.querySelector(".ns-msg.bot"));
      }
      for (const bubble of candidates) {
        if (!bubble || this.isWidget(bubble) || !bubble.isConnected) {
          continue;
        }
        this.watched.add(bubble);
        this.settle(bubble);
      }
    }
  }

  /** Is this bubble one of the runtime's own widgets rather than an answer? */
  isWidget(bubble) {
    return NOT_AN_ANSWER.some((name) => bubble.classList.contains(name));
  }

  /** Wait until the answer has stopped changing, then attach its pills. */
  settle(bubble) {
    const pending = this.timers.get(bubble);
    if (pending) {
      clearTimeout(pending);
    }
    const timer = setTimeout(() => {
      this.timers.delete(bubble);
      if (bubble.isConnected) {
        this.attach(bubble);
      }
    }, 900);
    this.timers.set(bubble, timer);
  }

  /** Build and add the pill row for one answer. */
  attach(bubble) {
    if (bubble.querySelector(".ns-cite-pills")) {
      return;
    }
    // Only the newest answer takes the citations that are waiting: an older bubble that
    // happens to finish settling late must not take them.
    const bubbles = [...this.container.querySelectorAll(".ns-msg.bot")].filter((one) => !this.isWidget(one));
    if (!this.awaiting || bubbles[bubbles.length - 1] !== bubble) {
      return;
    }
    // The agents record a citation while they work, before the answer is drawn, so the
    // pills are the citations recorded since the last answer was given one.
    const citations = this.citationsOf().slice(this.attached);
    if (!citations.length) {
      return;
    }
    this.attached = this.citationsOf().length;
    this.awaiting = false;
    const row = document.createElement("div");
    row.className = "ns-cite-pills";
    const label = document.createElement("span");
    label.className = "ns-cite-pills-label";
    label.textContent = "Cited from";
    row.append(label);
    citations.forEach((citation, index) => {
      row.append(this.pill(citation, index + 1));
    });
    bubble.append(row);
  }

  /** One numbered pill, with its quote and the lines around it on hover or focus. */
  pill(citation, number) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ns-cite-pill";
    button.textContent = String(number);
    button.dataset.page = String(citation.page);
    button.dataset.document = citation.document;
    const where = `Document ${citation.document}, page ${citation.page}`;
    button.setAttribute("aria-label", `${where}: ${citation.quote}`);
    const card = this.card(citation, where);
    button.append(card);
    button.addEventListener("click", () => this.onPick(citation));
    return button;
  }

  /** The hover card: where the quote is, the quote, and the lines around it. */
  card(citation, where) {
    const card = document.createElement("span");
    card.className = "ns-cite-card";
    card.setAttribute("role", "tooltip");
    const head = document.createElement("span");
    head.className = "ns-cite-card-where";
    head.textContent = where;
    card.append(head);
    const context = contextLines(this.pageTextOf(citation), citation.quote);
    for (const line of context.before) {
      card.append(this.line(line, "ns-cite-card-around"));
    }
    card.append(this.line(context.quote, "ns-cite-card-quote"));
    for (const line of context.after) {
      card.append(this.line(line, "ns-cite-card-around"));
    }
    return card;
  }

  /** One line of the hover card. */
  line(text, className) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  }
}
