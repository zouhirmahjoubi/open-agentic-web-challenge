// The school desk's own actions. Only get_fee_contract is a model tool: it reads the
// agreement this desk holds, so the agent can pass its text to the partner network.
import { DESK_FACTS, FEE_AGREEMENT } from "./fee-agreement.js";

/**
 * Registers the desk's actions with the runtime.
 */
class DeskActions {
  /**
   * Register every action.
   *
   * @param {object} actions The runtime's registry, with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(DeskActions.feeContractAction());
  }

  /**
   * Describe the read of the fee agreement.
   *
   * @return {object} The action definition.
   */
  static feeContractAction() {
    return {
      name: "get_fee_contract",
      description: "Read the fee agreement this desk holds: its reference, the amounts, the dates and the withdrawal terms, as text with page markers. Read it before you ask the partner network anything, and send its text in the request.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: DeskActions.feeContract,
    };
  }

  /**
   * Return the agreement and the desk's own facts.
   *
   * @return {object} The document's text and what the desk cannot do.
   */
  static feeContract() {
    return {
      ok: true,
      document: "Northwind School fee agreement 2026-2027",
      pages: 1,
      text: FEE_AGREEMENT,
      deskFacts: DESK_FACTS,
      note: "Send this text in full with your question: the partner keeps no copy of any document.",
    };
  }
}

export const registerActions = DeskActions.registerActions;
