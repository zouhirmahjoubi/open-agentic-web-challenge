// The actions this site shares with other agentic websites, loaded by the action bridge
// in bridge/action-bridge.html. A partner's agent calls them from the partner's page, and
// each call runs here, in a hidden frame on this site's origin.
//
// Only these two are shared, and both are reads that keep nothing:
//   get_capabilities  what this network offers and the shape of its answers;
//   analyse_text      the analysis of text the caller sends in the call itself.
//
// The page's own actions stay on the page: another site cannot read the document in this
// visitor's tab, and this site has no copy of it to read. A caller sends the text it holds.
import { App } from "../js/app.js";

/**
 * Registers the shared reads with the bridge's registry.
 */
class BridgeActions {
  /**
   * Every site may call these reads. They return only the analysis of text the caller
   * sent, and the public catalog of what this network does: nothing about this site's
   * visitor, their document, or any stored data.
   */
  static CALLERS = ["*"];

  /**
   * Register the shared reads.
   *
   * @param {object} actions The runtime registry, with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.capabilitiesAction());
    actions.register(BridgeActions.analyseTextAction());
  }

  /**
   * Describe the read of this network's catalog.
   *
   * @return {object} The action definition.
   */
  static capabilitiesAction() {
    return {
      name: "get_capabilities",
      description: "Read what this network offers another agentic site: what it reads, how a caller sends a document, and the exact shape of the answer it returns. Call it when the request comes from another site's agent, or when the visitor asks how another site can use this one.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.capabilities,
    };
  }

  /**
   * Return the catalog. It holds no visitor data, so the bridge frame can answer it.
   *
   * @return {object} The catalog.
   */
  static capabilities() {
    return App.page.capabilities();
  }

  /**
   * Describe the read of text a caller sends.
   *
   * @return {object} The action definition.
   */
  static analyseTextAction() {
    return {
      name: "analyse_text",
      description: "Read a document's text that another site's agent sent, and return its candidate facts plus the passages that match a question. This site keeps no copy of any document, so the caller must send the text itself, in full, every time. Page numbers are counted from the page markers in that text, or 1 when it has none.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: {
          text: {
            type: "string",
            minLength: 20,
            maxLength: 600000,
            description: "The document's text, as the calling agent holds it. Page markers such as \"--- page 2 ---\" are read as page breaks.",
          },
          question: {
            type: "string",
            maxLength: 300,
            description: "What the calling agent wants to know, in its own words.",
          },
        },
      },
      execute: BridgeActions.analyseText,
    };
  }

  /**
   * Analyse text a caller sent. The bridge frame has no page state, so this uses the
   * document engine directly rather than the page's own document.
   *
   * @param {object} args The text and the question.
   * @return {object} The candidate facts and the matching passages.
   */
  static analyseText(args) {
    return App.page.analyseText(args);
  }
}

export const registerActions = BridgeActions.registerActions;
