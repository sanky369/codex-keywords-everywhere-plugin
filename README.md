# Codex Keywords Everywhere Plugin

A local Codex plugin for programmatic keyword research using the [Keywords Everywhere](https://keywordseverywhere.com/) API.

It is designed for business-building workflows, not just raw SEO lookup:

- find growing niche and startup idea opportunities
- research product positioning angles
- build SEO and content clusters
- inspect buyer intent, CPC, competition, and search volume
- expand seed terms through related and People Also Search For keywords

## Tools

This plugin provides a stdio MCP server with these tools:

- `ke_get_credit_balance`
- `ke_get_keyword_metrics`
- `ke_get_related_keywords`
- `ke_get_pasf_keywords`
- `ke_discover_niche_opportunities`
- `ke_positioning_research`
- `ke_build_content_clusters`

Credit-consuming tools require `allowLiveApi: true`, so Codex does not accidentally spend API credits during planning or dry runs.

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
Build content clusters for a developer tool that turns product screenshots into UI specs.
```

## Credit Notes

Per Keywords Everywhere documentation:

- Get Keyword Data consumes 1 credit per keyword result.
- Related Keywords consumes 2 credits per keyword result.
- People Also Search For consumes 2 credits per keyword result.
- Get Keyword Data accepts up to 100 keywords per request.

The plugin starts small by default and uses explicit `allowLiveApi` gates for calls that spend credits.

## Development

Validate the plugin manifest:

```bash
python3 /Users/sanketdongre/.codex/skills/.system/plugin-creator/scripts/validate_plugin.py .
```

Smoke-test the MCP server:

```bash
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | node mcp/server.mjs
```

## License

MIT
