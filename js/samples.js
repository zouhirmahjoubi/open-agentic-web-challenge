// Three sample documents, so the site works the moment it opens and so anyone can try the
// network without hunting for a PDF. Each is plain text with "--- page N ---" markers, the
// same shape the site reads from a dropped text file.

export const SAMPLES = [
  {
    id: "invoice",
    label: "Invoice",
    hint: "A design invoice in euros: totals, VAT, due date, late-payment penalty.",
    kind: "sample",
    text: `--- page 1 ---
INVOICE

Atlas Studio SARL
12 Rue des Orangers, 20250 Casablanca, Morocco
contact@atlas-studio.example

From: Atlas Studio SARL, 12 Rue des Orangers, Casablanca
Bill to: Northwind School, 4 Avenue Hassan II, Rabat

Invoice No: INV-2027-0142
Invoice date: 12/01/2027
Due date: 15/02/2027
Payment terms: net 30 days

Design retainer, January ......... 1 200,00 EUR
Extra revisions, 3 rounds ......... 240,00 EUR
Subtotal ......... 1 440,00 EUR
VAT 20% ......... 288,00 EUR
Total ......... 1 728,00 EUR

--- page 2 ---
PAYMENT INSTRUCTIONS

Bank: Attijariwafa Bank, Casablanca
Account name: Atlas Studio SARL
IBAN: MA64 0110 0000 0000 0000 0000 0001
Reference: INV-2027-0142

Payment is due within 30 days of the invoice date. Late payment attracts a penalty of
1.5% per month on the outstanding amount, counted from the day after the due date.

Questions about this invoice: contact@atlas-studio.example, +212 5 22 00 00 00.`,
  },
  {
    id: "contract",
    label: "Contract",
    hint: "A three-page services contract: parties, fees, notice period, termination.",
    kind: "sample",
    text: `--- page 1 ---
SERVICES AGREEMENT

Contract No: CSA-2027-0031
Date of issue: 03/02/2027

Between: Northwind School, 4 Avenue Hassan II, Rabat, represented by its director
(hereafter "the Client")

And: Atlas Studio SARL, 12 Rue des Orangers, Casablanca, represented by its manager
(hereafter "the Supplier")

1. Purpose
The Supplier designs and produces the Client's annual report, in French and English,
including layout, illustrations and print-ready files.

2. Term
The agreement starts on 03/02/2027 and ends on 30/06/2027. It renews for one further
year only by written agreement of both parties before 31/05/2027.

--- page 2 ---
3. Fees and payment
The total fee for the engagement is 24 000,00 EUR, excluding VAT. VAT is charged at the
rate in force.
Payment is made in three instalments: 30% on signature, 40% on delivery of the first
draft, and 30% within 30 days of final delivery.
Invoices are payable within 30 days. Late payment attracts interest at 1.5% per month.

4. Expenses
Travel and printing costs are reimbursed at cost, with receipts, and need the Client's
written agreement above 500,00 EUR.

--- page 3 ---
5. Cancellation and termination
Either party may terminate this agreement with 30 days' written notice. If the Client
terminates, it pays for the work done up to the end of the notice period, and the
signature instalment is not refundable.
If the Supplier terminates without cause, it refunds any instalment paid for work not
yet delivered.
Termination for breach requires 15 days' written notice and a chance to remedy the breach.

6. Confidentiality
Both parties keep the other's documents confidential for three years after the end of
the agreement.`,
  },
  {
    id: "ticket",
    label: "Travel ticket",
    hint: "A train ticket: passenger, journey, fare, change and refund conditions.",
    kind: "sample",
    text: `--- page 1 ---
ONCF VOYAGEURS — E-TICKET

Booking reference: ONCF-7KQ2LM
Passenger: Z. MAHJOUBI
Ticket type: Première classe, aller-retour

Outbound: Marrakech to Casablanca Voyageurs
Date: 14/03/2027
Departure: 07:30  Arrival: 10:45  Train: Al Boraq 1204

Return: Casablanca Voyageurs to Marrakech
Date: 18/03/2027
Departure: 18:15  Arrival: 21:30  Train: Al Boraq 1219

Fare ......... 480,00 MAD
Seat reservation ......... 20,00 MAD
Total paid ......... 500,00 MAD

--- page 2 ---
CONDITIONS

Changes: the ticket may be exchanged once, up to 2 hours before departure, on payment
of a 10% fee of the fare. After departure the ticket has no value.

Refunds: a refund is possible up to 24 hours before departure, with a 20% deduction.
No refund is made within 24 hours of departure.

Luggage: two pieces up to 20 kg in total. Bicycles need a separate ticket.

This ticket is personal and non-transferable. Identity may be checked on board.`,
  },
];

/**
 * Find one sample by its id.
 *
 * @param {string} id The sample's id, such as "invoice".
 * @return {object|null} The sample, or null when there is none with that id.
 */
export function sampleById(id) {
  return SAMPLES.find((sample) => sample.id === id) || null;
}
