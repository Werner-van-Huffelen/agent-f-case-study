# Customer document: the migration experience

*Press release and FAQ, written before building. Draft 4, 26 November 2026. It describes what we intend to build and changes as the project does.*

---

## Your books arrive, and you can stand behind every number

**Agent F's migration experience lets a company trust its books from the first minute: it watches its history arrive, makes only the calls that are its own, and can show anyone where a number came from.**

Berlin. Moving to a new accounting system is the moment many companies stop trusting their numbers. Years of history disappear into a system they can't see. Totals come back without a source. The few questions only they can answer are buried in an export among many that don't matter, and what the engine missed, nobody mentions. Then the finance lead is asked to sign off books they can't explain to their tax advisor.

From today, the first time a company opens Agent F after its migration, an onboarding takes it from the first login to sign-off, through its own books. Nothing is asked before the customer has seen what arrived.

**Trust from the first minute.** The first screen shows the move itself: each file that came in, what was removed or corrected, and what failed and was retried. Every figure opens into the invoices behind it, their bookings and the exact row of the old export, with who decided it (a fixed rule, the AI model or a person) and how sure the system was. What the engine missed is listed too, as "found while checking".

**It understands your business.** Questions come in the company's own words, with why they matter for this company: not "VAT id missing", but that €81,700 of deliveries only stay tax-free with a valid VAT id. The goal isn't a finished import; it's books ready for the first VAT return and the first month-end close.

**Your time, your decisions.** The system books what it can decide with certainty and brings the rest to the finance lead, ordered by consequence: tax first, then money, then housekeeping. Where one answer fits many invoices, they answer once. Every decision shows its effect before it's confirmed and can be undone until sign-off. Nothing changes without them.

**It learns from your answers.** Each decision becomes a rule the product keeps applying, and it says so: "this also applies to the 36 other invoices with this description." Every rule can be seen and changed; nothing is learned silently.

**A guide walks you through it.** A conversation beside the screens leads the way and explains why at any point. It's optional: answers in the conversation and on the screens are the same answers.

**Hand it over.** The tax advisor sees the same books in accounting terms, read-only, with every decision and its author on record. The managing director gets one answer: did the move work, and does anything need them.

The first customer to migrate this way is Nordlicht Werkzeuge GmbH, a tool wholesaler. Its history came across as 1,770 invoices, 161 customers and suppliers and 1,362 bank transactions. The engine handled most of it and left 168 questions, which became 11 groups, the VAT question first.

> "I'm not an accountant, and I didn't need to be. I knew which questions mattered, and when our tax advisor asked where a number came from, I clicked it and showed them."
> *Finance lead, Nordlicht Werkzeuge GmbH* (fictional customer)

Every new customer gets their own version, in their own words, without new code.

---

## Customer FAQ

**What did the system decide without me?** *(finance lead)*
Most of it: 1,558 invoices by fixed rules and 212 by the AI model. Anything below 80 % confidence comes to you as a question instead of being booked silently.

**Do I have to answer all 168 questions?** *(finance lead)*
Not one by one. 42 are one-cent rounding differences or €10 overpayments, accepted in one step per group. 89 come down to three kinds of supplier invoice, so you decide three times. A handful are about tax and come first.

**Does it learn from my answers?** *(finance lead)*
Yes, within your migration. When you decide how one kind of invoice is booked, the answer applies to every invoice like it, and the rule is listed where you can see and change it. It never applies a rule you haven't seen.

**What if something failed, is still loading or is missing?** *(finance lead)*
You see it. On 3 November the bank statement stopped after 811 rows; nothing was booked and it was retried safely. A figure that depends on an open question is marked provisional, and a missing value shows as unknown, not as a guess.

**Did the system find anything it didn't ask me about?** *(finance lead)*
Yes, and it tells you. Things the engine didn't raise, such as payments for invoices corrected afterwards, are listed as "found while checking".

**Can I trace a figure back to its source, and can I change it?** *(tax advisor)*
You can trace every amount to its SKR04 bookings and the file, row and load it came from, including earlier versions of corrected invoices. You can't change anything, and you don't see bank or contact details.

**How do I know the books are complete?** *(tax advisor)*
The checks are on the first screen: debits equal credits, open items add up to the receivables and payables balances, and every row of the old export is accounted for.

**Did the move work?** *(managing director)*
The first screen answers it in one line: the books balance, what is still open and who is on it. Nothing needs you unless the finance lead asks.

**What does the AI see?**
The model that books invoices saw only the description and the supplier category. The guide in this version isn't a language model: it's built from your migration's own questions and evidence, so it can't make up a number. If a model is added later, it won't see names, bank details or e-mail addresses.

---

## Internal FAQ

**What's hard?** Making 168 questions feel like a short job without hiding any, showing where every number came from without burying a non-accountant in bookings, and being honest about the engine's gaps without losing trust.

**How does the next customer get their own version?** From a settings file, not code: name and colours, people and roles, words and priorities, next to that customer's engine output.

**What did we leave out?** Uploading files, editing invoices, comments, a DATEV export, real sign-in and mobile. Rules are applied within the migration; applying them after go-live, and feeding overrides back to the engine, come later. They matter, but not for proving a customer can get through a migration and trust the result.

**How will we know it works?** How many customers finish the onboarding and where the rest stop, time from first login to sign-off, how often suggestions are accepted as they are per type of question, how often people open a number before signing off, and how many questions the tax advisor sends back afterwards.
