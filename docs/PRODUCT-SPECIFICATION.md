# Wholesale Real Estate
## Product and development specification — v0.1

### Objective
A private, address-centric U.S. wholesaling workspace. The operator submits a property or imports a discovered listing. The application assembles evidence, estimates deal economics, records sellers and buyer criteria, prepares offers, and guides the operator through closing.

### Confirmed configuration
- Market: nationwide, with state-specific workflows and coverage validation.
- Operating budget: $100 per month across hosting, data, AI and communications.
- Automation: maximum permitted, with an explicit review queue for consequential actions.
- Sourcing: address/listing submission and automated property discovery.
- Initial users: single owner, private access.

### v0.1 implementation
The original reference application uses a HTML and JavaScript frontend, Worker server routes, ChatGPT sign-in and D1. The Vercel port replaces the hosting, sign-in and database with Vercel Functions, Supabase Auth, and Postgres RLS. Property records are owner-scoped and persist across devices. The API is authenticated and update requests carry a revision to prevent silent concurrent overwrites. Normalized address keys prevent duplicate submissions with equivalent punctuation.

Implemented:
- Property intake with optional listing source and asking price; persistent property records.
- Automatic provider-ready server lookup on new property intake and active-listing discovery using RentCast's documented endpoints.
- Evidence storage containing raw provider response and retrieval timestamp.
- Conditional owner detail import; seller verification and contact records.
- Manual comparable sale review, renovated comp median price per square foot, editable ARV and repair evidence.
- Deterministic buyer ceiling, maximum seller offer, opening amount, and spread calculations.
- Per-deal buyer qualification records and initial price-based match flag.
- Pipeline stage, next action, deadline and notes.
- Preliminary offer worksheet download with review-only labeling.
- Dashboard, settings and introductory learning content.
- Atomic monthly RentCast request reservation; default 50 requests, configurable, maximum 1,000. Failed calls consume an attempted request to avoid uncontrolled retries.

### Evidence and decision rules
A provider AVM estimates market value and is kept separate from the user-approved ARV. Comparable listings may contain listing prices rather than completed sale prices. A comp-based ARV requires at least three comparable sales marked renovated with documented sale dates and sources, plus subject square footage. Median price/sqft is a simple preliminary estimator, requiring review for proximity, recency, condition, subject features and local market factors.

Offer model:
- Buyer ceiling = ARV − repair estimate − buyer closing costs − holding/financing costs − resale costs − investor profit target.
- Maximum seller offer = buyer ceiling − target assignment fee.
- Opening offer = maximum seller offer × (1 − negotiation discount), floored at zero.
- Fee opportunity at asking price = buyer ceiling − asking price, before wholesaler costs and taxes.
- Unknown ARV or repairs produces no offer. A negative ceiling means the modeled deal is unviable. Initial default investor profit, fee and opening discount are editable planning assumptions; other cost fields start at zero and need review.
- Buyer price-match status requires a verified buyer entered by the operator and both buyer budget and modeled buyer ceiling at least as high as asking price plus target fee. It is a preliminary screening flag; geography, property type, condition, funding, and live interest require confirmation.

### Target architecture
Worker-based application with shared server-side business logic and persistent data store. In v0.1 the property record contains structured analysis, contacts, notes, comps and provider evidence. The next schema increments normalize property evidence, contacts, buy boxes, messages, offer revisions, documents, deadlines and workflow events into linked tables. Retain provenance, retrieval date, input/output hashes, and immutable revision history for externally relevant documents.

Workflow state: submitted → researched → screened → qualified → offer proposed → contract reviewed → under contract → buyer qualified → closing → closed/passed. Transitions must be auditable. Long-running jobs use a durable queue, idempotency keys, retry limits, stale-job recovery and explicit failure states. The AI consumes structured evidence and produces validated proposals; numerical calculations use deterministic functions.

### Integration plan and dependencies
| Area | First integration | Requirements |
|---|---|---|
| Property and listing intelligence | RentCast | API key, verified plan and sample coverage; single-address and city/state endpoints |
| Owner contact research | Licensed skip-trace vendor | Pricing, permissible use, source quality, opt-out handling |
| Buyer discovery | Licensed public-record transaction feed | Recent purchase records, cash classification evidence, business contact qualification |
| AI agents | OpenAI API or equivalent | Secure server key, structured output, model spend cap, evidence grounding |
| Outreach | Email/phone provider | Explicit authorization, permitted recipient and channel, opt-out/suppression list, jurisdictional requirements |
| Contracts and signature | Reviewed templates and e-sign provider | Local legal review, assignability/disclosures, version control, human authorization |
| Scheduled sourcing | Durable scheduled workflows | Unattended authorized data path, persisted searches, spend limit, deduplication |
| Closing | Title/escrow partners | Verified title and deadlines, contact authorization, human review |

RentCast reference documentation:
- https://developers.rentcast.io/reference/property-records
- https://developers.rentcast.io/reference/value-estimate
- https://developers.rentcast.io/reference/sale-listings

### Budget and cost control
$100 is a target ceiling, not a verified subscription quote. Initial allocation for planning: property data $0–74, AI $10–20, hosting $0–10, communication/other services remaining balance. Start with free developer data calls if eligible. Verify pricing and overages before enabling paid usage. Store provider-level quotas, per-operation estimated costs and cumulative month-to-date usage. Enforce provider-side spending limits where available; a request-count cap alone cannot guarantee a dollar cap. No paid API purchase or automated external messaging is activated in v0.1.

### Automation milestones
1. Test foundation with real addresses, confirm provider coverage and authentication.
2. Build automatic evidence-to-report workflow with data quality flags and user-approved estimates.
3. Add background market discovery, saved search criteria, ranking, deduplication and scheduled alerts.
4. Add verified seller research and buyer discovery, a reusable buy-box network and property-specific matches.
5. Add AI-assisted negotiation and human-approved send workflows, with communication history.
6. Add state-specific reviewed purchase/assignment documents, signature and closing workflows.
7. Extend automated monitoring, reporting, failure recovery and spend controls.

### Acceptance criteria
- A user enters a property, reloads and finds its persisted record.
- The same normalized address does not duplicate the deal.
- Unknown deal inputs are visibly unknown; a valuation is not invented.
- A positive/negative offer is reproducible from sources and editable costs.
- Live data is unavailable until a valid provider key is configured; provider failures surface clearly.
- Another authenticated user cannot read or modify the owner's rows.
- Generated worksheet explicitly marks assumptions and professional review.
- A future production workflow must prove source accuracy, buyer qualification, state-specific legal readiness and authorized communication before enabling live transaction actions.

### Release boundary
v0.1 is a usable data and calculation foundation. AI models, skip tracing, automatic buyer discovery, recurring search, contract execution, and communications are later integrations. No cash buyer network or earnings are claimed.
