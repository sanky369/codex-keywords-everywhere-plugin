# Keywords Everywhere Research Plugin

This local Codex plugin wraps the Keywords Everywhere REST API for keyword-led business, product, marketing, niche, positioning, and competitor research.

## Configure

Set your Keywords Everywhere API key in the environment before starting Codex:

```bash
export KEYWORDS_EVERYWHERE_API_KEY="your-keywords-everywhere-api-key"
```

The API uses the same key as the Keywords Everywhere browser extension and is sent as a Bearer token.

Optional override for testing against a mock endpoint:

```bash
export KEYWORDS_EVERYWHERE_API_BASE="https://api.keywordseverywhere.com/v1"  # default
```

## Tools

Read-only (no credits): `ke_get_credit_balance`, `ke_get_countries`, `ke_get_currencies`

Keyword metrics & expansion: `ke_get_keyword_metrics`, `ke_get_related_keywords`, `ke_get_pasf_keywords`

Competitor / domain / URL: `ke_get_domain_keywords`, `ke_get_url_keywords`, `ke_get_domain_traffic`, `ke_get_url_traffic`, `ke_get_domain_backlinks`, `ke_get_page_backlinks`

Composite research: `ke_discover_niche_opportunities`, `ke_positioning_research`, `ke_build_content_clusters`, `ke_analyze_competitor`

Credit-consuming tools require `allowLiveApi: true` so accidental calls do not burn credits.

## Credit & plan notes

Per the Keywords Everywhere API documentation:

- **Get Keyword Data**: 1 credit per keyword result; up to 100 keywords per request; available on any paid plan.
- **Related Keywords**: 2 credits per result.
- **People Also Search For**: 2 credits per result.
- **Domain Keywords / URL Keywords**: 2 credits per result.
- **Domain / URL Traffic Metrics**: 2 credits per domain or URL.
- **Domain / Page Backlinks**: 1 credit per backlink.
- **Credit balance / Countries / Currencies**: no credits.

Since June 2025 **every API method works on all paid plans** (Bronze, Silver, Gold, Platinum). Your plan only caps how many results a single domain/URL keyword pull returns: top 1,000 (Bronze), 2,000 (Silver), 5,000 (Gold), 10,000 (Platinum). A `402` means insufficient credits or an inactive subscription, not a tier restriction; the tool surfaces it clearly.

## How metrics are attached

Related/PASF and domain/URL keyword endpoints return keyword **ideas** (and, for domain/URL, traffic + SERP position) — not volume/CPC/competition. To get those metrics, ideas are fed into `get_keyword_data`. The composite tools do this automatically (and report the combined credits consumed); standalone `ke_get_related_keywords` / `ke_get_pasf_keywords` add metrics only when you pass `enrich: true`.

## Notes on interpretation

- `competition` is the Google Ads advertiser-competition metric (0–1), not organic ranking difficulty.
- `opportunityScore` and `growthSignal` are heuristics computed by this plugin, not Keywords Everywhere fields.
- `trend` is the keyword's monthly volume over the last 12 months (empty array when unavailable).
