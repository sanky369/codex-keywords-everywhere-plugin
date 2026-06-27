# Keywords Everywhere Research Plugin

This local Codex plugin wraps the Keywords Everywhere REST API for keyword-led business, product, marketing, niche, and positioning research.

## Configure

Set your Keywords Everywhere API key in the environment before starting Codex:

```bash
export KEYWORDS_EVERYWHERE_API_KEY="your-keywords-everywhere-api-key"
```

The API uses the same key as the Keywords Everywhere browser extension.

## Tools

- `ke_get_credit_balance`
- `ke_get_keyword_metrics`
- `ke_get_related_keywords`
- `ke_get_pasf_keywords`
- `ke_discover_niche_opportunities`
- `ke_positioning_research`
- `ke_build_content_clusters`

Credit-consuming tools require `allowLiveApi: true` so accidental calls do not burn credits.

## Credit Notes

According to Keywords Everywhere documentation:

- Get Keyword Data: 1 credit per keyword result.
- Related Keywords: 2 credits per keyword result.
- People Also Search For: 2 credits per keyword result.
- Get Keyword Data accepts up to 100 keywords per request.

Silver plan users can use the same API methods as other paid plans; the available depth is mainly determined by remaining credits.
