# Codex Keywords Everywhere Plugin

A local Codex plugin for programmatic keyword research using the [Keywords Everywhere](https://keywordseverywhere.com/) API.

It is designed for business-building workflows, not just raw SEO lookup:

- find growing niche and startup-idea opportunities
- research product positioning angles
- build SEO and content clusters (pillar + supporting topics)
- inspect buyer intent, CPC, competition, and search volume
- expand seed terms through related and People Also Search For keywords
- tear down competitor domains: what they rank for, traffic, and content gaps
- inspect domain/URL traffic and backlinks

## Tools

This plugin provides a stdio MCP server with these tools:

**Read-only (no credits):**

- `ke_get_credit_balance`
- `ke_get_countries`
- `ke_get_currencies`

**Keyword metrics & expansion:**

- `ke_get_keyword_metrics` — volume, CPC, competition, trend, intent, opportunity score
- `ke_get_related_keywords` — related ideas for a seed (optional `enrich` for metrics)
- `ke_get_pasf_keywords` — People Also Search For ideas (optional `enrich`)

**Competitor / domain / URL intelligence:**

- `ke_get_domain_keywords` — keywords a domain ranks for (traffic + SERP position)
- `ke_get_url_keywords` — keywords a specific URL ranks for
- `ke_get_domain_traffic` — traffic + ranking-keyword counts for domains
- `ke_get_url_traffic` — traffic + ranking-keyword counts for URLs
- `ke_get_domain_backlinks` — top backlinks for a domain
- `ke_get_page_backlinks` — top backlinks for a page

**Composite business research:**

- `ke_discover_niche_opportunities` — seeds → scored, clustered niche angles
- `ke_positioning_research` — product/audience/competitors → scored positioning angles
- `ke_build_content_clusters` — seeds → content/SEO clusters
- `ke_analyze_competitor` — competitor-domain teardown (intent, traffic, gaps)

Credit-consuming tools require `allowLiveApi: true`, so Codex does not accidentally spend API credits during planning or dry runs.

## How the composite tools work

Related/PASF and domain/URL keyword endpoints return keyword **ideas**; they do not return volume/CPC/competition. The composite tools (`discover_niche`, `content_clusters`) therefore run a two-step pipeline:

1. Expand seeds via `get_related_keywords` + `get_pasf_keywords` (idea strings).
2. Price the deduped ideas via `get_keyword_data` to attach real volume/CPC/competition/trend, then score and cluster.

The `maxKeywords` parameter caps how many ideas get priced in step 2, to bound credit spend.

## Install Locally

Clone this repo and install it as a local Codex plugin:

```bash
git clone https://github.com/sanky369/codex-keywords-everywhere-plugin.git
cd codex-keywords-everywhere-plugin
codex plugin add .
```

Set your Keywords Everywhere API key before starting Codex:

```bash
export KEYWORDS_EVERYWHERE_API_KEY="your-keywords-everywhere-api-key"
```

The API uses the same key as the Keywords Everywhere browser extension.

## Example Prompts

```text
Use Keywords Everywhere Research to find growing niches around AI bookkeeping for small businesses.
```

```text
Research positioning angles for an automated insurance appeal product for US patients.
```

```text
Tear down competitor.com: what keywords drive their traffic and where are my content gaps?
```

## Credit Notes

Per the Keywords Everywhere API documentation:

- **Get Keyword Data**: 1 credit per keyword; up to 100 keywords per request; works on any paid plan.
- **Related Keywords / People Also Search For**: 2 credits per result.
- **Domain Keywords / URL Keywords**: 2 credits per result.
- **Domain / URL Traffic Metrics**: 2 credits per domain or URL.
- **Domain / Page Backlinks**: 1 credit per backlink.
- **Credit balance / Countries / Currencies**: no credits.

**Plans:** since June 2025 **every API method works on all paid plans** (Bronze, Silver, Gold, Platinum) — the API draws from the same credits as the extension. Your plan affects how many results a single domain/URL keyword pull can return: up to the top **1,000** (Bronze), **2,000** (Silver), **5,000** (Gold), **10,000** (Platinum). A `402` from the API means insufficient credits or an inactive subscription, not a tier restriction; the tool surfaces it clearly rather than failing silently.

The plugin starts small by default and uses explicit `allowLiveApi` gates for calls that spend credits.

## Development

Validate the plugin manifest:

```bash
python3 /Users/sanketdongre/.codex/skills/.system/plugin-creator/scripts/validate_plugin.py .
```

Smoke-test the MCP server (lists all tools, no credits spent):

```bash
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | node mcp/server.mjs
```

## License

MIT
