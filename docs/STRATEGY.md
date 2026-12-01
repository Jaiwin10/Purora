# Product opportunities

Five additions ranked by value for a water-purification business, judged on customer value, business value, complexity, feasibility and external dependencies. PURORA's data model already captures most of what each one needs.

| # | Opportunity | Customer value | Business value | Complexity | Dependencies |
|---|---|---|---|---|---|
| 1 | **Filter subscription** — auto-ship the matched service kit on the product's maintenance interval, from the Care Passport | High: never miss a change, right part every time | High: predictable recurring revenue, higher LTV | Medium (schedule exists; needs recurring payment) | Razorpay Subscriptions (needs KYC for live) |
| 2 | **AMC plans** — annual maintenance contract with N visits plus parts discount, bookable from Care | High: one price, priority visits | High: recurring revenue and technician utilisation | Medium (plan entity, visit entitlement in service booking) | Payments |
| 3 | **Dealer replenishment forecasting** — suggest reorder quantities from each dealer's order history and the catalogue's consumable intervals | Medium for dealers: fewer stock-outs | High: larger, steadier wholesale orders | Medium (time-series over `orders`) | None |
| 4 | **Technician routing and SLA board** — group jobs by PIN code and window, track first-time-fix and time-to-assign | Faster visits | Lower service cost, measurable SLAs | Medium | Optional maps routing API |
| 5 | **Multi-business SaaS onboarding** — self-serve tenant creation, own catalogue, branding and Razorpay account per business | n/a (B2B) | Turns PURORA into a sellable product | High (tenancy is already in data and rules; needs onboarding, billing and per-tenant config) | Payments for SaaS billing |

Not recommended now: a generic loyalty-points scheme (referral credit already covers acquisition), and AI chat support (low accuracy risk vs. value until AquaGuide's structured recommender exists).
