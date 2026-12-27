// This website's operations, registered with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps an operation of the page in js/app.js, so the page's own buttons and
// the agents share one set of rules. An operation returns {ok: false, reason} instead of
// changing anything when it refuses input.
import { App } from "./js/app.js";

/**
 * Describes the document page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm an "irreversible" action first.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * @param {object} actions The runtime's registry, with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.readPageAction());
    actions.register(SiteActions.extractFactsAction());
    actions.register(SiteActions.recordFactAction());
    actions.register(SiteActions.recordCitationAction());
    actions.register(SiteActions.forgetDocumentAction());
    actions.register(SiteActions.compareAction());
    actions.register(SiteActions.capabilitiesAction());
    actions.register(SiteActions.analyseTextAction());
  }

  /**
   * Read what is loaded, and what this site can do.
   *
   * @return {object} The action definition.
   */
  static readStateAction() {
    return {
      name: "get_document_state",
      description: "Read what this tab holds: the document's name, kind, page count and size, the facts already confirmed, and what this site can and cannot read. Call it when you do not know what is loaded. It returns no text: use website_search_document or website_read_page for that.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return the page's state.
   *
   * @return {object} The state.
   */
  static readState() {
    return App.page.readState();
  }

  /**
   * Search the document.
   *
   * @return {object} The action definition.
   */
  static searchAction() {
    return {
      name: "search_document",
      description: "Find the pages holding the words a fact would be written with. Each match comes with its page and a passage. Call it before answering any question about the document. A quoted phrase scores higher than single words.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 200,
            description: "Words to look for, as the document writes them.",
          },
          page: {
            type: "integer",
            minimum: 1,
            maximum: 120,
            description: "Search only this page.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 12,
            description: "Matches at most. Default 6.",
          },
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },

        },
      },
      execute: SiteActions.search,
    };
  }

  /**
   * Search the page's document.
   *
   * @param {object} args The query, and optionally one page and a limit.
   * @return {object} The matches.
   */
  static search(args) {
    return App.page.search(args);
  }

  /**
   * Read one page.
   *
   * @return {object} The action definition.
   */
  static readPageAction() {
    return {
      name: "read_page",
      description: "Read one page of the document as text, after website_search_document names it or to read a page the search missed.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["page"],
        properties: {
          page: {
            type: "integer",
            minimum: 1,
            maximum: 120,
            description: "Page number, counted from 1.",
          },
          maxChars: {
            type: "integer",
            minimum: 200,
            maximum: 6000,
            description: "Characters to return. Default 3000.",
          },
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },

        },
      },
      execute: SiteActions.readPage,
    };
  }

  /**
   * Read one page of the page's document.
   *
   * @param {object} args The page, and optionally how much of it to return.
   * @return {object} The page's text.
   */
  static readPage(args) {
    return App.page.readPage(args);
  }

  /**
   * List the candidate facts.
   *
   * @return {object} The action definition.
   */
  static extractFactsAction() {
    return {
      name: "extract_facts",
      description: "List the candidate facts the page's reader found: totals, tax, dates, parties, the document's identifier, line items and sentences stating terms. Each carries its page and line. Candidates only: check each one against website_read_page or website_search_document before reporting it.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },
        },
        additionalProperties: false,
      },
      execute: SiteActions.extractFacts,
    };
  }

  /**
   * Return the candidate facts.
   *
   * @return {object} The candidates.
   */
  static extractFacts(args) {
    return App.page.extractFacts(args || {});
  }

  /**
   * Record a fact.
   *
   * @return {object} The action definition.
   */
  static recordFactAction() {
    return {
      name: "record_fact",
      description: "Record one fact the visitor stated or confirmed, so the page shows it as confirmed. Only with a value they gave: never with one you read or guessed.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "value"],
        properties: {
          name: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            description: "The fact's name, such as total or due date.",
          },
          value: {
            type: "string",
            minLength: 1,
            maxLength: 200,
            description: "The value the visitor confirmed.",
          },
          page: {
            type: "integer",
            minimum: 1,
            maximum: 120,
            description: "The page it is on, if any.",
          },
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },

        },
      },
      execute: SiteActions.recordFact,
    };
  }

  /**
   * Record a fact the visitor confirmed.
   *
   * @param {object} args The fact.
   * @return {object} The recorded fact, or the reason nothing was recorded.
   */
  static recordFact(args) {
    return App.page.recordFact(args);
  }

  /**
   * Record a citation.
   *
   * @return {object} The action definition.
   */
  static recordCitationAction() {
    return {
      name: "record_citation",
      description: "Record one citation for a fact you are about to report: the document, the page and the quote copied word for word from that page. The page checks the quote against the document first and refuses it when the words are not there, so record your citations before you answer. An answer whose citation was refused is not shown: correct it, or say the document does not state it.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["page", "quote"],
        properties: {
          page: {
            type: "integer",
            minimum: 1,
            maximum: 120,
            description: "The page the quote is on, counted from 1.",
          },
          quote: {
            type: "string",
            minLength: 8,
            maxLength: 300,
            description: "The words, copied exactly from that page. An ellipsis (...) joins two parts of one page.",
          },
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },
        },
      },
      execute: SiteActions.recordCitation,
    };
  }

  /**
   * Record one citation, after the page has checked it.
   *
   * @param {object} args The citation.
   * @return {object} The citation, or the reason it was refused.
   */
  static recordCitation(args) {
    return App.page.recordCitation(args);
  }

  /**
   * Forget the document.
   *
   * @return {object} The action definition.
   */
  static forgetDocumentAction() {
    return {
      name: "forget_document",
      description: "Remove one document, its text and its facts from this tab. Nothing can bring them back. The browser asks the visitor to confirm, so never ask in chat. Call it only when they ask to forget or clear a document.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {
          document: {
            type: "string",
            enum: ["A", "B"],
            description: "Which document: A for the first, B for the second. Default A.",
          },
        },
        additionalProperties: false,
      },
      execute: SiteActions.forgetDocument,
    };
  }

  /**
   * Forget the page's document.
   *
   * @return {object} What was forgotten.
   */
  static forgetDocument(args) {
    return App.page.forget(args || {});
  }

  /**
   * Compare the two documents.
   *
   * @return {object} The action definition.
   */
  static compareAction() {
    return {
      name: "compare_documents",
      description: "Compare the two documents loaded in this tab, field by field: each amount, date, party, identifier, line item and term from both, with both pages, and whether they differ. The page aligns them; you explain the differences and cite both pages. Call it when the visitor asks whether one document matches another, or what changed between two versions. Needs both slots loaded: it says which one is empty.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.compare,
    };
  }

  /**
   * Return the comparison.
   *
   * @return {object} The aligned rows and the differences.
   */
  static compare() {
    return App.page.compare();
  }

  /**
   * Read what this network offers another agentic site.
   *
   * @return {object} The action definition.
   */
  static capabilitiesAction() {
    return {
      name: "get_capabilities",
      description: "Read what this network offers another agentic site: how a caller sends a document and the exact shape of the answer. Call it when the request comes from another site's agent, or when the visitor asks how another site can use this one.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.capabilities,
    };
  }

  /**
   * Return the capability catalog.
   *
   * @return {object} The catalog.
   */
  static capabilities() {
    return App.page.capabilities();
  }

  /**
   * Read text another site's agent sent.
   *
   * @return {object} The action definition.
   */
  static analyseTextAction() {
    return {
      name: "analyse_text",
      description: "Read a document's text another site's agent sent, and return its candidate facts and the passages matching a question. This site keeps no copy of any document, so the caller sends the text in full every time.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: {
          text: {
            type: "string",
            minLength: 20,
            maxLength: 600000,
            description: "The document's text. Page markers such as --- page 2 --- are read as page breaks.",
          },
          question: {
            type: "string",
            maxLength: 300,
            description: "What the caller wants to know.",
          },
        },
      },
      execute: SiteActions.analyseText,
    };
  }

  /**
   * Analyse text a peer sent.
   *
   * @param {object} args The text and the question.
   * @return {object} The candidate facts and the matching passages.
   */
  static analyseText(args) {
    return App.page.analyseText(args);
  }
}

export const registerActions = SiteActions.registerActions;
