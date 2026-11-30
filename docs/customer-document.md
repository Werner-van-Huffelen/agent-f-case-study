# Customer document: the migration experience

*Press release and FAQ. Draft 5, 30 November 2026: one page, updated to what was built. Draft 4 (26 November, before any code) is in git.*

---

## Your books arrive, and you can stand behind every number

**Agent F's migration experience lets a company trust its books from the first login: it sees what arrived, makes only the calls that are its own, and can show anyone where a number came from.**

Berlin. Moving to a new accounting system is when many companies stop trusting their numbers. History disappears into a system they can't see, and the few questions only they can answer are buried in an export. Then the finance lead is asked to sign off books they can't explain to their tax advisor.

**It starts with what arrived.** A short onboarding shows the records that came over, the key figures and the company's details, then lands on home: debits and credits, open receivables and payables, what's next, and what came over per record, with duplicates, corrections and issues. Every figure opens into the invoices, bookings and export rows behind it.

**Only your decisions.** The system books what it can decide with certainty. The rest comes as one conversation, most urgent first: tax, then money, then housekeeping. Questions use the company's own words and say why they matter: €81,700 of deliveries only stay tax-free with a valid VAT id. One answer covers every invoice like it, and every answer can be undone until sign-off.

**Hand it over.** The tax advisor gets a finished hand-over, read-only: what was left open first, then VAT, then everything else, each decision with its author. The managing director gets one screen: did the move work, and does anything need them.

The first customer is Nordlicht Werkzeuge GmbH, a tool wholesaler: 1,770 invoices, 161 customers and suppliers, 1,362 bank transactions. The engine left 168 questions, which became 11 groups.

> "I'm not an accountant, and I didn't need to be. When our tax advisor asked where a number came from, I clicked it and showed them."
> *Finance lead, Nordlicht Werkzeuge GmbH* (fictional customer)

---

## FAQ

**Do I have to answer all 168 questions?** *(finance lead)*
No. 42 are rounding differences or small overpayments, accepted in one step. 89 come down to three kinds of supplier invoice, so you decide three times.

**What did the system decide without me?** *(finance lead)*
1,558 invoices by fixed rules and 212 by the AI model. Anything below 80 % confidence comes to you instead.

**What if something failed or is missing?** *(finance lead)*
You see it. A bank load that stopped after 811 rows was retried safely. A figure that depends on an open question is marked provisional, and what the engine missed is listed as "found while checking".

**Can I trace and change a figure?** *(tax advisor)*
You can trace every amount to its SKR04 bookings and the export row it came from. You can't change anything, and you don't see bank details.

**Can we use it in German?** *(everyone)*
Yes. The whole product switches between English and German, in the company's own words.

**What does the AI see?**
The booking model saw only the description and supplier category. The guide is built from your migration's own questions and evidence, so it can't make up a number.

*Scope, non-goals and success metrics are in the [PRD](prd.md).*
