// The document this school desk holds, and the desk's own facts. A real school site would
// read these from its own system; here they are fixed, so the demo needs no backend.
export const FEE_AGREEMENT = `NORTHWIND SCHOOL — FEE AGREEMENT 2026-2027
Reference: NW-FEE-2027-08
Issued by: Northwind School, 4 Avenue Hassan II, Rabat
Bill to: the family of the pupil named below
Date of issue: 02/09/2026
Payment due: 30/09/2026

Annual tuition ......... 18 000,00 MAD
Registration ......... 1 500,00 MAD
Total ......... 19 500,00 MAD

Payment in three instalments is accepted: 40% on 30/09/2026, 30% on 15/01/2027 and 30% on
15/04/2027. Late payment attracts a fee of 2% per month on the unpaid amount.

Cancellation: a family that withdraws before 15/09/2026 pays the registration fee only. A
withdrawal after that date is charged for the term in progress. Notice must be given in
writing to the school office.`;

export const DESK_FACTS = {
  what: "Northwind School's front-office desk. It holds the school's 2026-2027 fee agreement and answers parents about fees, dates and the withdrawal terms.",
  cannot: [
    "take a payment or set up a payment plan",
    "change a fee, a date or a family's record",
    "give a legal opinion about the agreement",
    "read any document other than the fee agreement below",
  ],
  partner: "Paper Agent, an agentic website that reads a document and answers with the page each fact came from.",
};
