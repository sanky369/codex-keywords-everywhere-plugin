---
name: keyword-research
description: Use Keywords Everywhere API data for niche discovery, startup idea research, product growth, positioning, SEO, content strategy, and marketing keyword research.
---

# Keywords Everywhere Research

Use this skill when the user asks for keyword-led research around:

- finding growing niches or startup ideas
- choosing a business angle
- product growth and SEO opportunities
- marketing campaigns or content clusters
- positioning, ICP, competitor alternatives, or pricing/search-intent analysis

## Tool Use

Prefer the plugin MCP tools over manual web search when the user wants keyword data:

- `ke_get_credit_balance`: check remaining API credits.
- `ke_get_keyword_metrics`: fetch volume, CPC, competition, and trend for known keywords.
- `ke_get_related_keywords`: expand one seed through Keywords Everywhere related keywords.
- `ke_get_pasf_keywords`: expand one seed through People Also Search For keywords.
- `ke_discover_niche_opportunities`: broad niche or idea discovery from seed topics.
- `ke_positioning_research`: product positioning, alternatives, buyer intent, and audience terms.
- `ke_build_content_clusters`: SEO/content clusters from seed topics.

Credit-consuming tools require `allowLiveApi: true`. If the user clearly asked to run live keyword research, set it to true. If the user is only asking for a plan, explain the expected credit use before running live calls.

## Research Defaults

- Default country: `us`
- Default currency: `usd`
- Default data source: `cli`
- Keep seed expansion small first: 10-20 ideas per seed is usually enough to identify direction.
- Mention that Keywords Everywhere competition is Google Ads advertiser competition, not organic SEO difficulty.
- Treat scores as prioritization heuristics, not proof of business viability.

## Output Shape

For niche discovery, present:

1. Top 3-5 opportunity clusters.
2. Best keywords inside each cluster with volume, CPC, competition, and intent.
3. Why the cluster might map to a product, service, content engine, or positioning angle.
4. What to validate next with customer interviews, SERP review, or competitor checks.

For positioning research, present:

1. Search-intent segments.
2. High-intent keyword angles.
3. Messaging/landing-page hypotheses.
4. Risks where volume is weak, CPC is low, or competition suggests expensive paid demand.

## Setup

The MCP server reads `KEYWORDS_EVERYWHERE_API_KEY` from the environment. The Keywords Everywhere API uses the same key as the browser extension.
