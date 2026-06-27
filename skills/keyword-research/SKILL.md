---
name: keyword-research
description: Turn Keywords Everywhere search data into business decisions — niche discovery, startup/idea validation, product positioning, buyer-intent mapping, SEO/content clusters, and competitor angles. Use whenever the user wants keyword-backed evidence for what to build, who to sell to, how to position, or what to publish.
---

# Keywords Everywhere Research

This skill exists to convert keyword data into **decisions**, not keyword dumps. Every run should end with a recommendation a founder, marketer, or PM can act on: which niche to chase, whether demand is real, how to position, and what to validate next. A raw table of volumes is a failure mode — always interpret it.

Use this skill when the user wants keyword-backed answers about:

- finding growing niche or startup-idea opportunities
- validating whether a business/product opportunity has real demand
- product positioning, ICP selection, and competitor/alternative angles
- buyer-intent and commercial-intent keyword mapping
- SEO/content clusters (pillar + supporting topics) and content strategy
- landing-page, offer, and pricing-page messaging hypotheses

## Mental model (read this first)

Keyword data is **demand evidence**, not proof of a business. The job is to find search demand that is (a) real, (b) reachable, and (c) commercially meaningful, then translate it into an angle. Hold these interpretations:

- **Volume** = how many people search this monthly. High volume = real demand but usually more competition. Low-volume + high-intent long-tail terms are often the *best* startup wedges — narrow, specific, and underserved.
- **CPC** = what advertisers pay per click. High CPC is a strong proxy for **proven willingness to pay** — money is already changing hands on this query. Buyer-intent gold often sits at moderate volume + high CPC.
- **Competition (0–1)** = Google Ads **advertiser** competition, **not** organic ranking difficulty. High competition means many advertisers bid (a commercial signal), not that SEO is hard. Never present it as "SEO difficulty."
- **Trend** = 12 monthly volume points. Rising recent months vs. older months = a growing niche. The tools surface this as `growthSignal` (positive = accelerating demand).
- **`opportunityScore` (0–100)** = the plugin's heuristic blending volume, CPC, competition, and trend. Treat it as a *prioritization sort*, not truth. Always sanity-check the top scorers by hand.

Classify every meaningful keyword by **intent** (the tools label these as `commercial`, `education`, `audience/service`, `exploration`). Map them to the funnel:

| Tool label | Funnel stage | What it tells you |
|---|---|---|
| `commercial` (best, vs, alternative, pricing, tool, software, review) | BOFU — decision | Buyer intent. Money queries. Landing pages, comparison pages, ads. |
| `audience/service` (for, agency, consultant, service, hire, near) | MOFU — ICP signal | Who the buyer is; verticalization and offer packaging. |
| `education` (how, what, guide, template, examples, checklist) | TOFU/MOFU — awareness | Content, lead magnets, onboarding, topical authority. |
| `exploration` (everything else) | unvalidated | Raw demand to narrow before betting on it. |

## Tools

**Read-only (no credits, no gate):**

- `ke_get_credit_balance` — remaining account credits. Free. Call before any large run.
- `ke_get_countries` / `ke_get_currencies` — valid country/currency codes. Free. Use to validate inputs for non-US markets.

**Credit-consuming (require `allowLiveApi: true`):**

| Tool | Use for | Credit cost (per the server) |
|---|---|---|
| `ke_get_keyword_metrics` | Exact volume/CPC/competition/trend for a *known* list (≤100 kw) | ~1 credit per keyword |
| `ke_get_related_keywords` | Expand one seed via Google related queries (strings; `enrich:true` adds metrics) | `num × 2` (+`num` if `enrich`) |
| `ke_get_pasf_keywords` | Expand one seed via People Also Search For (strings; `enrich:true` adds metrics) | `num × 2` (+`num` if `enrich`) |
| `ke_get_domain_keywords` | Keywords a competitor **domain** ranks for (+ traffic, SERP position) | `num × 2` |
| `ke_get_url_keywords` | Keywords a specific **URL/page** ranks for | `num × 2` |
| `ke_get_domain_traffic` / `ke_get_url_traffic` | Traffic + ranking-keyword counts for domains/URLs | 2 per domain/URL |
| `ke_get_domain_backlinks` / `ke_get_page_backlinks` | Top backlinks (anchor + source) for a domain/page | 1 per backlink |
| `ke_discover_niche_opportunities` | Seeds → scored, clustered niche/idea angles | `seeds × ideasPerSeed × 4` + up to `maxKeywords` |
| `ke_positioning_research` | Product/audience/competitor → scored intent angles | ~1 per generated keyword (≈10 + 3×competitors) |
| `ke_build_content_clusters` | Seeds → grouped content/SEO clusters | `seeds × ideasPerSeed × 4` + up to `maxKeywords` |
| `ke_analyze_competitor` | Competitor-**domain teardown**: intent, traffic, content gaps | `num × 2` (+up to 100 if `enrich:true`) |

**How metrics get attached (important):** related/PASF and domain/URL keyword endpoints return keyword *ideas* (domain/URL also add traffic + SERP position) — **not** volume/CPC/competition. The composite tools (`discover_niche`, `content_clusters`) run a two-step pipeline automatically: expand seeds → then price the deduped ideas via `get_keyword_data`. That second step is why their cost includes `+ maxKeywords`. Prefer the composite tools over hand-stitching `related`/`pasf`/`metrics`, which costs more and repeats work the server already does.

**Plan note:** all API methods work on any paid plan (since June 2025) — no Gold/Platinum gating. Plan only caps domain/URL keyword pulls (top 1k Bronze / 2k Silver / 5k Gold / 10k Platinum). A `402` means insufficient credits or an inactive subscription — surface it to the user rather than retrying.

## Credit guardrails (non-negotiable)

Credits are the user's money. Be disciplined:

1. **Default to dry planning.** Without an explicit ask to run live research, do **not** set `allowLiveApi: true`. Lay out the seeds/plan and the estimated credit cost first, then ask to proceed (or proceed if the user clearly said "run it / pull the data / research live").
2. **Check the balance before any large run.** Call `ke_get_credit_balance` (free) before any run you estimate at **>100 credits**, or whenever the user is on a small plan / unsure of their balance.
3. **State the estimate before spending.** Before a live composite call, say the expected cost out loud using the formulas above, including the metric-pricing step. Example: *"3 seeds × 15 ideas × 4 ≈ up to 180 credits to expand, plus up to 100 credits (`maxKeywords`) to price them ≈ ~280 credits."* Lower `maxKeywords` to cap that second step. Then run.
4. **Seed small, then expand.** Start with 2–4 sharp seeds and `ideasPerSeed` of 10–15. Read the results, pick the 1–2 cluster directions worth deepening, and only then spend more credits on the winners. Do not fan out 10 seeds × 50 ideas on the first pass.
5. **Don't re-pull.** Reuse data already returned this session instead of re-running the same expansion. Use `ke_get_keyword_metrics` only to get exact numbers on a *short, curated* shortlist — not to re-scan everything.
6. **Each composite call returns `credits` and `credits_consumed`** — report what was actually spent and what remains after a live run.

## Default workflow

1. **Clarify the decision.** What is the user actually trying to decide (build / who to target / how to position / what to publish)? Pick the matching workflow below.
2. **Pick seeds.** 2–4 specific seeds beat one vague one. Prefer the buyer's language over internal jargon ("invoice software for plumbers", not "vertical SaaS billing").
3. **Estimate + gate.** State the credit estimate. Check balance if large. Run with `allowLiveApi: true` only when research is clearly wanted.
4. **Interpret, don't dump.** Sort by `opportunityScore`, then read the actual keywords. Separate buyer-intent (`commercial`) from awareness (`education`). Note growth (`growthSignal > 0`) and willingness-to-pay (high CPC).
5. **Deliver the structured output** (see contract below) with a clear recommendation and next validation steps.

## Workflows

### 1. Find growing niche ideas
Goal: surface under-served, growing demand pockets.
- Tool: `ke_discover_niche_opportunities` with 2–4 seeds, `ideasPerSeed` 12–15, `minVolume` ~100, `maxCompetition` ~0.75.
- Read for: clusters with **rising `growthSignal`** + meaningful volume + non-saturated competition. A growing trend on a specific long-tail term is the strongest "new niche" signal.
- Output a few candidate niches, each with the product/service shape it implies and why the demand looks durable (not a fad spike).

### 2. Validate a startup/business opportunity
Goal: is there real, monetizable demand — or is this a solution looking for a problem?
- Tools: `ke_positioning_research` (product + audience + known competitors) and/or `ke_get_keyword_metrics` on a hand-picked list of the exact problem/solution queries you'd expect buyers to use.
- Demand is **validated** when you see: searched problem language (people name the pain), `commercial`-intent terms with non-trivial volume, and **CPC > ~$1–2** (advertisers paying = market exists). Competitor-named queries (`X alternative`, `X pricing`) prove an active market.
- Demand is **weak/risky** when: near-zero volume on core terms, only `exploration` intent, or CPC ≈ $0 (no one monetizes it). Say so plainly — a clear "the data doesn't support this yet" is a valuable answer.

### 3. Research product positioning
Goal: how to frame the product and against whom.
- Tool: `ke_positioning_research` with `product`, `audience`, and `competitors`.
- Read the `best_angles` and clusters: `commercial` angles → headline/landing-page claims; `audience/service` angles → which vertical/ICP to lead with; competitor `vs`/`alternative` terms → the switching story.
- Output 2–3 positioning hypotheses (each: who it's for, the wedge, the against-whom) tied to the keyword evidence.

### 4. Build content/SEO clusters
Goal: a pillar + supporting topic plan that builds topical authority.
- Tool: `ke_build_content_clusters` with 4–8 seeds around the topic.
- Shape each cluster as **pillar page + cluster posts**, and map posts to the funnel: `education` → TOFU/MOFU awareness; `commercial` → BOFU comparison/decision pages. Lead the cluster with the highest-volume head term as the pillar; use long-tail `education` terms as supporting posts.
- Output clusters with the pillar topic, 5–10 supporting article angles, target intent per piece, and the 1–2 BOFU pieces that should carry the conversion.

### 5. Identify buyer-intent keywords
Goal: the money queries to target in ads, landing pages, and sales pages.
- Tools: `ke_discover_niche_opportunities` or `ke_positioning_research`, then filter to `intent: commercial`.
- Prioritize terms carrying buyer signals: `pricing`, `cost`, `best`, `top`, `vs`, `alternative`, `review`, `software/tool/platform`, `buy/hire/book/demo/trial`. Rank by CPC and `opportunityScore` (high CPC = proven willingness to pay).
- Output a ranked buyer-intent shortlist with volume, CPC, competition, and where each should be used (paid search vs. comparison page vs. pricing page).

### 6. Compare competitor / alternative positioning
Goal: find and win the switching demand, and reverse-engineer what already works for rivals.
- **Demand angle:** `ke_positioning_research` with the real competitors in `competitors`. It generates `product vs competitor`, `competitor alternative`, and `competitor pricing` terms. Read for volume on `[competitor] alternative` and `[competitor] pricing` — high-intent switchers actively shopping; CPC shows how contested that demand is.
- **Teardown angle:** `ke_analyze_competitor` on a competitor's `domain` to see the keywords actually driving their traffic, ranked by estimated traffic and split into buyer-intent vs. content clusters. Use `enrich: true` when you also need volume/CPC/competition (extra ~1 credit/keyword). For a single high-performing page, use `ke_get_url_keywords`; to size rivals fast, `ke_get_domain_traffic` on several domains at once.
- **Authority angle (optional):** `ke_get_domain_backlinks` / `ke_get_page_backlinks` to see where a competitor earns links — replicable PR/partnership/citation sources.
- Output: the strongest competitor-conquesting angles, the comparison/alternative pages worth building, the high-traffic terms they own that you don't (your content gaps), and the differentiation hook the search language implies.

### 7. Landing page & offer strategy from keyword signals
Goal: turn intent into copy and packaging.
- Source data from any workflow above; focus on `commercial` and `audience/service` terms.
- Translate: `commercial` head terms → H1/value-prop and ad headlines; `audience/service` terms → who-it's-for line and vertical packaging; high-CPC terms → the offer worth charging for; `education` terms → supporting proof, FAQ, and lead magnets.
- Output concrete copy hypotheses (headline, subhead, primary CTA, one objection to handle) each tied to specific keyword evidence, plus a pricing-page note where `pricing`/`cost` demand is strong.

## Output contract

Structure every substantive result like this (compress for small asks):

1. **Top opportunities** — 3–5 ranked picks (niche / angle / cluster), each one line on why it's worth attention.
2. **Keyword evidence** — the specific supporting keywords with **volume · CPC · competition** (and `growthSignal`/trend where it matters). Show the actual numbers.
3. **Metric interpretation** — what the numbers mean here: is demand real, growing, monetized, contested? Flag thin or misleading signals.
4. **Intent classification** — which terms are buyer-intent (`commercial`) vs. awareness (`education`) vs. audience (`audience/service`).
5. **Business angle** — the product/service/content/offer move each opportunity implies.
6. **Positioning hypothesis** — who it's for, the wedge, and against whom (when relevant).
7. **Next validation steps** — what to confirm beyond keywords (customer interviews, SERP/AI-overview review, competitor teardown, a smoke-test landing page). Keyword data narrows the bet; it does not place it.
8. **Credits** — for live runs, report `credits_consumed` this run and the remaining balance.

## Defaults & honesty

- Defaults: `country: us`, `currency: usd`, `dataSource: cli` (blends clickstream + Google Keyword Planner). Use `dataSource: gkp` for Google Keyword Planner numbers only; switch `country`/`currency` for non-US markets.
- `opportunityScore` and `growthSignal` are heuristics computed by this plugin, not Keywords Everywhere fields — describe them as prioritization aids, never as authoritative metrics.
- Competition is advertiser competition, not SEO difficulty — never conflate the two.
- Don't invent volumes, CPCs, or "verified demand." If `allowLiveApi` wasn't set, you have no live numbers — say what you'd run and what it would cost, and stop there.
- Setup: the MCP server reads `KEYWORDS_EVERYWHERE_API_KEY` from the environment (same key as the Keywords Everywhere browser extension). If a call errors about a missing key, tell the user to export it before starting Codex.
