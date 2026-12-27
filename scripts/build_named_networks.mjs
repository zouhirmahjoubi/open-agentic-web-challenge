// Derives the named document networks from the one network the spec's build writes.
//
// The spec repository's build_network.mjs builds one network per manifest: it checks the
// HOCON it is given against manifest.networks[0]. This site publishes three networks, so
// this script takes the built paper_agent.network.json — the resolved, validated base —
// and writes the two named entry points from it, changing only what a named network
// changes: its front agent's name, its description, its sample questions and its scope.
//
// The document is still loaded by the visitor in the page. A named network is an entry
// point for a kind of document, not a copy of one: nothing about a visitor's PDF is
// published, and a dropped document cannot have a network of its own.
//
// Run after building the base network:
//   node skills/agentify-website/scripts/build_network.mjs paper_agent.hocon --manifest agent-manifest.json
//   node scripts/build_named_networks.mjs
import { readFileSync, writeFileSync } from "node:fs";

/** What differs between the base network and each named one. */
const NAMED = [
  {
    network: "paper_agent_invoice",
    front: "invoice_assistant",
    kind: "invoice",
    chip: "Invoice",
    description: "Answers questions about the invoice loaded in this tab: the total, the VAT, the dates, the parties and the payment terms, each with the page it came from.",
  },
  {
    network: "paper_agent_contract",
    front: "contract_assistant",
    kind: "contract",
    chip: "Contract",
    description: "Answers questions about the contract loaded in this tab: the parties, the term, the fees and the termination and refund clauses, each with the page it came from.",
  },
];

const base = JSON.parse(readFileSync("paper_agent.network.json", "utf8"));
const baseFront = "paper_assistant";
const specialist = "paper_facts";

for (const named of NAMED) {
  const network = JSON.parse(JSON.stringify(base));
  network.metadata.description = named.description;
  network.metadata.sample_queries = base.metadata.sample_queries.map((query) => query.replace(/this invoice/g, `this ${named.kind}`));
  network.tools = network.tools.filter((tool) => tool.name !== specialist);
  for (const tool of network.tools) {
    if (tool.name !== baseFront) {
      continue;
    }
    tool.name = named.front;
    tool.function.description = named.description;
    tool.tools = (tool.tools || []).filter((name) => name !== specialist);
    tool.instructions = tool.instructions
      .replace(`You are the assistant on the Paper Agent website.`,
        `You are the assistant on the Paper Agent website, published as a named network for the ${named.kind}.`)
      .replace(`A visitor drops one document here, such as an invoice, a contract, a ticket or a receipt, and you tell them what it says:`,
        `A visitor loads the ${named.kind} sample (the ${named.chip} chip) or drops their own ${named.kind}, and you tell them what it says:`)
      .replace(`- Call website_get_document_state when you do not know what is loaded, and website_extract_facts for the candidate facts. A sample document is loaded until the visitor replaces it.`,
        `- Call website_get_document_state first. This network is for the ${named.kind}: when the loaded document is not one, say so, tell the visitor to load the ${named.chip} sample, and do not guess about the document that is loaded. Call website_extract_facts for the candidate facts.`)
      .replace(/- For the whole sheet, ask paper_facts\. It cannot see this chat: put the question and what the visitor needs in the request, and pass on its facts\.\n/, "");
  }
  writeFileSync(`${named.network}.network.json`, `${JSON.stringify(network, null, 2)}\n`);
  console.log(`wrote ${named.network}.network.json`);
}
