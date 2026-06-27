import readline from "node:readline";

const SERVER_NAME = "Keywords Everywhere Research";
const SERVER_VERSION = "0.1.0";
const API_BASE = process.env.KEYWORDS_EVERYWHERE_API_BASE || "https://api.keywordseverywhere.com/v1";
const API_KEY = process.env.KEYWORDS_EVERYWHERE_API_KEY || "";

// Keywords Everywhere API facts (verified against the official API docs):
// - Auth: Bearer token (same key as the browser extension).
// - POST bodies are application/x-www-form-urlencoded; arrays use kw[]/domains[]/urls[] notation.
// - get_keyword_data: 1 credit per keyword, <=100 keywords/request, returns metrics objects.
// - get_related_keywords / get_pasf_keywords: 2 credits per result, return arrays of plain strings (no metrics).
// - get_domain_keywords / get_url_keywords: 2 credits per result, return {keyword, estimated_monthly_traffic, serp_position}.
// - get_domain_traffic_metrics / get_url_traffic_metrics: 2 credits per domain/url.
// - get_domain_backlinks / get_page_backlinks: 1 credit per backlink.
// - account/credits, countries, currencies: no credits.
// - related/PASF/domain/url/traffic/backlink endpoints require a Gold or Platinum plan per the docs.

const MAX_KEYWORDS_PER_CALL = 100; // get_keyword_data hard limit
const MAX_ENRICH = 200; // safety cap on how many ideas a composite will price with get_keyword_data

const JsonRpcError = {
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
};

const SCORING_NOTES = [
  "opportunityScore and growthSignal are heuristics computed by this plugin, not Keywords Everywhere fields.",
  "Competition is the Google Ads advertiser-competition metric (0-1), not organic ranking difficulty.",
  "Related/PASF/domain/URL/traffic/backlink endpoints require a Gold or Platinum plan; calls return a clear error otherwise.",
  "Treat results as research leads; validate with customer conversations and SERP review before committing.",
];

const tools = [
  // ---- Read-only, no credits ----
  {
    name: "ke_get_credit_balance",
    title: "Get Keywords Everywhere Credit Balance",
    description: "Read the remaining Keywords Everywhere account credits. Does not consume credits.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "ke_get_countries",
    title: "List Supported Countries",
    description: "List the country codes supported by the API (use to validate the country parameter). Does not consume credits.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "ke_get_currencies",
    title: "List Supported Currencies",
    description: "List the currency codes supported by the API (use to validate the currency parameter). Does not consume credits.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },

  // ---- Keyword metrics + expansion ----
  {
    name: "ke_get_keyword_metrics",
    title: "Get Keyword Metrics",
    description: "Fetch volume, CPC, competition, trend, intent, and a heuristic opportunity score for up to 100 known keywords. Consumes 1 credit per keyword.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100, description: "Keywords to look up (up to 100)." },
        country: { type: "string", default: "us", description: "Two-letter country code, e.g. us, gb, ca, au, in. Empty string for global." },
        currency: { type: "string", default: "usd", description: "Three-letter currency code, e.g. usd, gbp." },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli", description: "cli blends Google Keyword Planner + clickstream; gkp is Keyword Planner only." },
        allowLiveApi: { type: "boolean", default: false, description: "Must be true to make credit-consuming API calls." },
      },
      required: ["keywords", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_related_keywords",
    title: "Get Related Keywords",
    description: "Fetch related keyword ideas (plain strings) for a seed keyword. Consumes 2 credits per result. Set enrich:true to also fetch metrics (extra ~1 credit each). Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", minLength: 1 },
        num: { type: "integer", minimum: 1, maximum: 100, default: 20, description: "Max results (capped at 100 here for credit safety; API allows up to 10000)." },
        enrich: { type: "boolean", default: false, description: "Also fetch volume/CPC/competition for the ideas via get_keyword_data (extra ~1 credit per idea)." },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        allowLiveApi: { type: "boolean", default: false, description: "Must be true to make credit-consuming API calls." },
      },
      required: ["keyword", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_pasf_keywords",
    title: "Get People Also Search For Keywords",
    description: "Fetch People Also Search For keyword ideas (plain strings) for a seed keyword. Consumes 2 credits per result. Set enrich:true to also fetch metrics. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", minLength: 1 },
        num: { type: "integer", minimum: 1, maximum: 100, default: 20, description: "Max results (capped at 100 here for credit safety; API allows up to 10000)." },
        enrich: { type: "boolean", default: false, description: "Also fetch volume/CPC/competition for the ideas via get_keyword_data (extra ~1 credit per idea)." },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        allowLiveApi: { type: "boolean", default: false, description: "Must be true to make credit-consuming API calls." },
      },
      required: ["keyword", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },

  // ---- Competitor / domain / URL intelligence ----
  {
    name: "ke_get_domain_keywords",
    title: "Get Domain Keywords",
    description: "Get the keywords a domain ranks for, with estimated monthly traffic and SERP position. Consumes 2 credits per result. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        domain: { type: "string", minLength: 1, description: "Domain, e.g. example.com" },
        country: { type: "string", default: "us" },
        num: { type: "integer", minimum: 1, maximum: 200, default: 25, description: "Max results (capped at 200 here for credit safety)." },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["domain", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_url_keywords",
    title: "Get URL Keywords",
    description: "Get the keywords a specific URL ranks for, with estimated monthly traffic and SERP position. Consumes 2 credits per result. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", minLength: 1, description: "Full URL, e.g. https://example.com/pricing" },
        country: { type: "string", default: "us" },
        num: { type: "integer", minimum: 1, maximum: 200, default: 25 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["url", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_domain_traffic",
    title: "Get Domain Traffic Metrics",
    description: "Get estimated monthly traffic and total ranking keywords for up to 100 domains. Consumes 2 credits per domain. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        domains: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100 },
        country: { type: "string", default: "us" },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["domains", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_url_traffic",
    title: "Get URL Traffic Metrics",
    description: "Get estimated monthly traffic and total ranking keywords for up to 100 URLs. Consumes 2 credits per URL. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        urls: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100 },
        country: { type: "string", default: "us" },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["urls", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_domain_backlinks",
    title: "Get Domain Backlinks",
    description: "Get top backlinks (anchor text + source) for a domain. Consumes 1 credit per backlink. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        domain: { type: "string", minLength: 1 },
        num: { type: "integer", minimum: 1, maximum: 200, default: 25 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["domain", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_get_page_backlinks",
    title: "Get Page Backlinks",
    description: "Get top backlinks (anchor text + source) for a single page/URL. Consumes 1 credit per backlink. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", minLength: 1, description: "Full page URL." },
        num: { type: "integer", minimum: 1, maximum: 200, default: 25 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["page", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },

  // ---- Composite business research ----
  {
    name: "ke_discover_niche_opportunities",
    title: "Discover Niche Opportunities",
    description: "Expand seeds via related + PASF, fetch real metrics via get_keyword_data, then score and cluster the results into niche/business opportunity angles. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        seeds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 10 },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        ideasPerSeed: { type: "integer", minimum: 1, maximum: 50, default: 15 },
        maxKeywords: { type: "integer", minimum: 1, maximum: 200, default: 100, description: "Cap on how many expanded ideas get priced with get_keyword_data (controls credit spend)." },
        minVolume: { type: "integer", minimum: 0, default: 100 },
        maxCompetition: { type: "number", minimum: 0, maximum: 1, default: 0.75 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["seeds", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_positioning_research",
    title: "Research Product Positioning",
    description: "Generate intent-modified keywords around audiences, alternatives, jobs-to-be-done, and competitors, fetch real metrics, and score them for positioning. Consumes ~1 credit per generated keyword.",
    inputSchema: {
      type: "object",
      properties: {
        product: { type: "string", minLength: 1 },
        audience: { type: "string", default: "" },
        competitors: { type: "array", items: { type: "string" }, default: [] },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["product", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_build_content_clusters",
    title: "Build Content Clusters",
    description: "Expand seeds via related + PASF, fetch real metrics, and group keyword opportunities into content/SEO clusters (pillar + supporting topics). Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        seeds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 12 },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        ideasPerSeed: { type: "integer", minimum: 1, maximum: 50, default: 12 },
        maxKeywords: { type: "integer", minimum: 1, maximum: 200, default: 100 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["seeds", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_analyze_competitor",
    title: "Analyze Competitor Domain",
    description: "Competitor teardown: pull the keywords a domain ranks for (traffic + SERP position), classify intent, and cluster them to expose buyer-intent terms and content gaps. Set enrich:true to add volume/CPC/competition. Requires Gold/Platinum.",
    inputSchema: {
      type: "object",
      properties: {
        domain: { type: "string", minLength: 1 },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        num: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        enrich: { type: "boolean", default: false, description: "Add volume/CPC/competition via get_keyword_data (extra ~1 credit per keyword, up to 100)." },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["domain", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
];

// ---------------------------------------------------------------------------
// JSON-RPC plumbing
// ---------------------------------------------------------------------------

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}
function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}
function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

// ---------------------------------------------------------------------------
// Validation / coercion helpers
// ---------------------------------------------------------------------------

function requireApiKey() {
  if (!API_KEY) {
    throw new Error("KEYWORDS_EVERYWHERE_API_KEY is not set. Export it before using this plugin.");
  }
}

function requireLive(args, estimate) {
  if (!args?.allowLiveApi) {
    throw new Error(`This call can consume Keywords Everywhere credits${estimate ? ` (${estimate})` : ""}. Re-run with allowLiveApi: true.`);
  }
}

function asString(value, name) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string.`);
  }
  return value.trim();
}

function cleanList(values, max, name = "items") {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error(`${name} must be a non-empty array.`);
  }
  const seen = new Set();
  const cleaned = [];
  for (const raw of values) {
    if (typeof raw !== "string") continue;
    const value = raw.trim().replace(/\s+/g, " ");
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(value);
  }
  if (cleaned.length === 0) throw new Error(`No valid ${name} were provided.`);
  if (cleaned.length > max) throw new Error(`At most ${max} ${name} are allowed.`);
  return cleaned;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function numOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// ---------------------------------------------------------------------------
// HTTP layer (form-urlencoded POST, per the API contract)
// ---------------------------------------------------------------------------

function buildForm(fields) {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      const arrKey = key.endsWith("[]") ? key : `${key}[]`;
      for (const item of val) {
        if (item === undefined || item === null) continue;
        params.append(arrKey, String(item));
      }
    } else {
      params.append(key, String(val));
    }
  }
  return params;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(method, path, form) {
  requireApiKey();
  const url = `${API_BASE}${path}`;
  const headers = { Accept: "application/json", Authorization: `Bearer ${API_KEY}` };
  const init = { method, headers };
  if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    init.body = buildForm(form);
  }
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, init);
    if (response.status === 429 && attempt < 2) {
      await sleep(500 * (attempt + 1));
      continue;
    }
    return parseResponse(response);
  }
}

const apiGet = (path) => request("GET", path);
const apiForm = (path, form) => request("POST", path, form || {});

async function parseResponse(response) {
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    const base = payload?.message || payload?.error || text || `HTTP ${response.status}`;
    const desc = payload?.description ? ` ${payload.description}` : "";
    let hint = "";
    if (response.status === 401) hint = " Check that KEYWORDS_EVERYWHERE_API_KEY is set and valid.";
    else if (response.status === 402) hint = " This needs available credits and, for related/PASF/domain/URL/traffic/backlink endpoints, a Gold or Platinum plan.";
    else if (response.status === 429) hint = " Rate limited — try again shortly.";
    throw new Error(`Keywords Everywhere API error (${response.status}): ${base}${desc}${hint}`);
  }
  return payload;
}

// ---------------------------------------------------------------------------
// Response shaping
// ---------------------------------------------------------------------------

function metricRows(payload) {
  return Array.isArray(payload?.data) ? payload.data : [];
}

// related/PASF return data as an array of plain strings; be defensive about objects too.
function stringList(payload) {
  const data = Array.isArray(payload?.data) ? payload.data : [];
  return data
    .map((d) => (typeof d === "string" ? d : keywordText(d)))
    .map((s) => s.trim())
    .filter(Boolean);
}

function keywordText(row) {
  if (typeof row === "string") return row.trim();
  return String(row?.keyword || row?.kw || row?.text || row?.query || "").trim();
}

function numberValue(value) {
  if (value && typeof value === "object" && "value" in value) value = value.value;
  const num = Number(String(value ?? "").replace(/[$,%]/g, ""));
  return Number.isFinite(num) ? num : 0;
}

// cpc comes back as { currency, value } from get_keyword_data.
function cpcValue(cpc) {
  if (cpc && typeof cpc === "object") return numberValue(cpc.value);
  return numberValue(cpc);
}

function enrich(row) {
  const keyword = keywordText(row);
  const volume = numberValue(row.vol ?? row.volume ?? row.search_volume);
  const cpc = cpcValue(row.cpc);
  const competition = numberValue(row.competition ?? row.comp);
  const trend = Array.isArray(row.trend) ? row.trend : [];
  const values = trend.map((item) => numberValue(item?.value ?? item));
  const recentTrend = values.slice(-3).reduce((sum, v) => sum + v, 0);
  const olderTrend = values.slice(0, 3).reduce((sum, v) => sum + v, 0);
  const growthSignal = recentTrend && olderTrend ? (recentTrend - olderTrend) / Math.max(olderTrend, 1) : 0;
  const commercialIntent = Math.log10(cpc + 1) * 18 + competition * 20;
  const opportunityScore = Math.round(
    Math.min(100, Math.max(0, Math.log10(volume + 10) * 17 + commercialIntent + growthSignal * 18 - competition * 12)),
  );
  return {
    keyword,
    volume,
    cpc,
    competition,
    growthSignal: Number(growthSignal.toFixed(3)),
    intent: classifyIntent(keyword),
    opportunityScore,
  };
}

function classifyIntent(keyword) {
  const k = keyword.toLowerCase();
  if (/\b(best|top|alternative|vs|compare|review|pricing|price|cost|cheap|buy|hire|demo|trial|tool|software|platform)\b/.test(k)) return "commercial";
  if (/\b(how|what|why|guide|tutorial|template|examples|ideas|strategy|checklist)\b/.test(k)) return "education";
  if (/\b(for|near|agency|consultant|freelancer|service|services)\b/.test(k)) return "audience/service";
  return "exploration";
}

function clusterName(keyword) {
  const k = keyword.toLowerCase();
  if (/\b(alternative|vs|compare|competitor|review)\b/.test(k)) return "Alternatives and comparisons";
  if (/\b(pricing|cost|price|cheap|budget|buy)\b/.test(k)) return "Pricing and buying intent";
  if (/\b(how|guide|tutorial|template|checklist|examples)\b/.test(k)) return "Education and templates";
  if (/\b(for|agency|consultant|freelancer|service|hire)\b/.test(k)) return "Audience and service niches";
  if (/\b(ai|automation|automated|agent)\b/.test(k)) return "AI and automation";
  return "General demand";
}

function suggestedUse(name) {
  if (name.includes("Alternatives")) return "Positioning, comparison pages, switcher campaigns, and competitor-aware offer design.";
  if (name.includes("Pricing")) return "Buying-intent pages, packaging tests, ROI calculators, and sales enablement.";
  if (name.includes("Education")) return "Lead magnets, onboarding content, SEO posts, templates, and nurture emails.";
  if (name.includes("Audience")) return "Verticalized offers, service niches, ICP selection, and agency positioning.";
  if (name.includes("AI")) return "Trend-led product experiments, AI feature positioning, and automation-focused niches.";
  return "Broad demand mapping, seed selection, and follow-up keyword expansion.";
}

function positioningRead(keyword) {
  const intent = classifyIntent(keyword);
  if (intent === "commercial") return "Use as high-intent landing page, comparison page, or offer-positioning evidence.";
  if (intent === "education") return "Use to shape pain-aware content, onboarding, templates, or lead magnets.";
  if (intent === "audience/service") return "Use to identify a vertical, service package, or buyer segment.";
  return "Use as exploratory demand evidence before narrowing the segment.";
}

function groupClusters(rows) {
  const groups = {};
  for (const row of rows) {
    const name = clusterName(row.keyword);
    (groups[name] ||= []).push(row);
  }
  return Object.entries(groups)
    .map(([name, items]) => {
      const top = items.slice(0, 12);
      const totalVolume = top.reduce((sum, row) => sum + row.volume, 0);
      const avgCompetition = top.reduce((sum, row) => sum + row.competition, 0) / Math.max(top.length, 1);
      const avgCpc = top.reduce((sum, row) => sum + row.cpc, 0) / Math.max(top.length, 1);
      return {
        name,
        totalVolume,
        avgCompetition: Number(avgCompetition.toFixed(3)),
        avgCpc: Number(avgCpc.toFixed(2)),
        suggested_use: suggestedUse(name),
        keywords: top.map((row) => ({
          keyword: row.keyword,
          volume: row.volume,
          cpc: row.cpc,
          competition: row.competition,
          intent: row.intent,
          opportunityScore: row.opportunityScore,
          source_seed: row.source_seed,
          source_type: row.source_type,
        })),
      };
    })
    .sort((a, b) => b.totalVolume - a.totalVolume);
}

function summarizeClusters(rows, context) {
  return {
    ...context,
    top_keywords: rows.slice(0, context.topLimit).map((row) => ({
      keyword: row.keyword,
      volume: row.volume,
      cpc: row.cpc,
      competition: row.competition,
      growthSignal: row.growthSignal,
      intent: row.intent,
      opportunityScore: row.opportunityScore,
      source_seed: row.source_seed,
      source_type: row.source_type,
    })),
    clusters: groupClusters(rows),
    scoring_notes: SCORING_NOTES,
  };
}

// ---------------------------------------------------------------------------
// API operations
// ---------------------------------------------------------------------------

async function getCreditBalance() {
  const payload = await apiGet("/account/credits");
  const credits = Array.isArray(payload) ? numberValue(payload[0]) : numberValue(payload?.credits ?? payload);
  return { credits };
}

async function listCodeNamePairs(path, key) {
  const payload = await apiGet(path);
  const list = payload && typeof payload === "object" && !Array.isArray(payload)
    ? Object.entries(payload).map(([code, name]) => ({ code, name }))
    : payload;
  return { [key]: list };
}

// Fetch metrics for known keywords, batching to the API's 100/request limit.
async function enrichKeywords(keywords, opts = {}) {
  const rows = [];
  let credits_consumed = 0;
  let credits;
  for (let i = 0; i < keywords.length; i += MAX_KEYWORDS_PER_CALL) {
    const batch = keywords.slice(i, i + MAX_KEYWORDS_PER_CALL);
    if (!batch.length) break;
    const payload = await apiForm("/get_keyword_data", {
      kw: batch,
      country: opts.country ?? "us",
      currency: opts.currency ?? "usd",
      dataSource: opts.dataSource ?? "cli",
    });
    for (const row of metricRows(payload)) rows.push(row);
    credits_consumed += numOr(payload.credits_consumed, 0);
    if (payload.credits != null) credits = numberValue(payload.credits);
  }
  return { rows, credits_consumed, credits };
}

async function getMetrics(args) {
  const keywords = cleanList(args.keywords, 100, "keywords");
  requireLive(args, `about ${keywords.length} credit(s)`);
  const { rows, credits_consumed, credits } = await enrichKeywords(keywords, args);
  const metrics = rows.map(enrich).sort((a, b) => b.opportunityScore - a.opportunityScore);
  return { keywords, metrics, credits, credits_consumed, scoring_notes: SCORING_NOTES };
}

async function getIdeas(endpoint, args) {
  const keyword = asString(args.keyword, "keyword");
  const num = clampInt(args.num, 1, 100, 20);
  const wantEnrich = args.enrich === true;
  requireLive(args, `up to ${num * 2} credits${wantEnrich ? ` + up to ${num} credits for metrics` : ""}`);
  const payload = await apiForm(endpoint, { keyword, num });
  const ideas = stringList(payload);
  let credits_consumed = numOr(payload.credits_consumed, 0);
  let credits = payload.credits != null ? numberValue(payload.credits) : undefined;
  let metrics;
  if (wantEnrich && ideas.length) {
    const e = await enrichKeywords(ideas.slice(0, MAX_KEYWORDS_PER_CALL), args);
    credits_consumed += e.credits_consumed;
    if (e.credits != null) credits = e.credits;
    metrics = e.rows.map(enrich).sort((a, b) => b.opportunityScore - a.opportunityScore);
  }
  return { seed: keyword, ideas, ...(metrics ? { metrics } : {}), credits, credits_consumed };
}

async function getRankingKeywords(endpoint, field, args) {
  const target = asString(args[field], field);
  const num = clampInt(args.num, 1, 200, 25);
  requireLive(args, `up to ${num * 2} credits`);
  const payload = await apiForm(endpoint, { [field]: target, country: args.country ?? "us", num });
  const keywords = metricRows(payload)
    .map((row) => {
      const keyword = keywordText(row);
      return {
        keyword,
        estimated_monthly_traffic: numberValue(row.estimated_monthly_traffic),
        serp_position: numberValue(row.serp_position),
        intent: classifyIntent(keyword),
        cluster: clusterName(keyword),
      };
    })
    .sort((a, b) => b.estimated_monthly_traffic - a.estimated_monthly_traffic);
  return { [field]: target, keywords, credits: payload.credits, credits_consumed: payload.credits_consumed };
}

async function getTraffic(endpoint, field, args) {
  const targets = cleanList(args[field], 100, field);
  requireLive(args, `about ${targets.length * 2} credit(s)`);
  const payload = await apiForm(endpoint, { [field]: targets, country: args.country ?? "us" });
  const traffic = metricRows(payload).map((row) => ({
    target: String(row.domain ?? row.url ?? "").trim(),
    estimated_monthly_traffic: numberValue(row.estimated_monthly_traffic),
    total_ranking_keywords: numberValue(row.total_ranking_keywords),
  }));
  return { [field]: targets, traffic, credits: payload.credits, credits_consumed: payload.credits_consumed };
}

async function getBacklinks(endpoint, field, args) {
  const target = asString(args[field], field);
  const num = clampInt(args.num, 1, 200, 25);
  requireLive(args, `up to ${num} credit(s)`); // 1 credit per backlink
  const payload = await apiForm(endpoint, { [field]: target, num });
  const backlinks = metricRows(payload).map((row) => ({
    anchor_text: row.anchor_text ?? "",
    domain_source: row.domain_source ?? "",
    url_source: row.url_source ?? "",
    url_target: row.url_target ?? "",
  }));
  return { [field]: target, backlinks, credits: payload.credits, credits_consumed: payload.credits_consumed };
}

// Expand seeds via related + PASF into a deduped list of idea strings.
async function expandSeeds(seeds, ideasPerSeed) {
  const map = new Map();
  let credits_consumed = 0;
  for (const seed of seeds) {
    const [related, pasf] = await Promise.all([
      apiForm("/get_related_keywords", { keyword: seed, num: ideasPerSeed }),
      apiForm("/get_pasf_keywords", { keyword: seed, num: ideasPerSeed }),
    ]);
    credits_consumed += numOr(related.credits_consumed, 0) + numOr(pasf.credits_consumed, 0);
    for (const kw of stringList(related)) addIdea(map, kw, seed, "related");
    for (const kw of stringList(pasf)) addIdea(map, kw, seed, "pasf");
  }
  return { ideas: [...map.values()], credits_consumed };
}

function addIdea(map, keyword, seed, type) {
  const key = keyword.toLowerCase();
  if (!key || map.has(key)) return;
  map.set(key, { keyword, source_seed: seed, source_type: type });
}

async function expandAndEnrich(seeds, ideasPerSeed, maxKeywords, opts) {
  const { ideas, credits_consumed: expandCredits } = await expandSeeds(seeds, ideasPerSeed);
  const capped = ideas.slice(0, Math.min(maxKeywords, MAX_ENRICH));
  const { rows, credits_consumed: metricCredits, credits } = await enrichKeywords(capped.map((i) => i.keyword), opts);
  const sourceByKeyword = new Map(capped.map((i) => [i.keyword.toLowerCase(), i]));
  const enriched = rows.map((row) => {
    const e = enrich(row);
    const src = sourceByKeyword.get(e.keyword.toLowerCase());
    return { ...e, source_seed: src?.source_seed, source_type: src?.source_type };
  });
  return {
    enriched,
    ideas_found: ideas.length,
    keywords_enriched: capped.length,
    credits_consumed: expandCredits + metricCredits,
    credits,
  };
}

async function discoverNiche(args) {
  const seeds = cleanList(args.seeds, 10, "seeds");
  const ideasPerSeed = clampInt(args.ideasPerSeed, 1, 50, 15);
  const maxKeywords = clampInt(args.maxKeywords, 1, 200, 100);
  requireLive(args, `up to ${seeds.length * ideasPerSeed * 4} credits to expand + up to ${maxKeywords} credits for metrics`);
  const result = await expandAndEnrich(seeds, ideasPerSeed, maxKeywords, args);
  const minVolume = numOr(args.minVolume, 100);
  const maxCompetition = numOr(args.maxCompetition, 0.75);
  const filtered = result.enriched
    .filter((row) => row.volume >= minVolume)
    .filter((row) => row.competition <= maxCompetition)
    .sort((a, b) => b.opportunityScore - a.opportunityScore);
  return summarizeClusters(filtered, {
    seeds,
    mode: "niche_opportunities",
    topLimit: 40,
    ideas_found: result.ideas_found,
    keywords_enriched: result.keywords_enriched,
    credits_consumed: result.credits_consumed,
    credits: result.credits,
  });
}

async function contentClusters(args) {
  const seeds = cleanList(args.seeds, 12, "seeds");
  const ideasPerSeed = clampInt(args.ideasPerSeed, 1, 50, 12);
  const maxKeywords = clampInt(args.maxKeywords, 1, 200, 100);
  requireLive(args, `up to ${seeds.length * ideasPerSeed * 4} credits to expand + up to ${maxKeywords} credits for metrics`);
  const result = await expandAndEnrich(seeds, ideasPerSeed, maxKeywords, args);
  const sorted = result.enriched.sort((a, b) => b.opportunityScore - a.opportunityScore);
  return summarizeClusters(sorted, {
    seeds,
    mode: "content_clusters",
    topLimit: 60,
    ideas_found: result.ideas_found,
    keywords_enriched: result.keywords_enriched,
    credits_consumed: result.credits_consumed,
    credits: result.credits,
  });
}

async function positioningResearch(args) {
  const product = asString(args.product, "product");
  const audience = typeof args.audience === "string" ? args.audience.trim() : "";
  const competitors = Array.isArray(args.competitors)
    ? args.competitors.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
    : [];
  const base = audience ? `${product} for ${audience}` : product;
  const modifiers = [
    base,
    `best ${base}`,
    `${base} alternative`,
    `${base} software`,
    `${base} tool`,
    `${base} pricing`,
    `how to use ${product}`,
    `${product} examples`,
    `${product} template`,
    `${product} agency`,
  ];
  for (const competitor of competitors) {
    modifiers.push(`${product} vs ${competitor}`, `${competitor} alternative`, `${competitor} pricing`);
  }
  const keywords = cleanList(modifiers, 100, "keywords");
  requireLive(args, `about ${keywords.length} credit(s)`);
  const { rows, credits_consumed, credits } = await enrichKeywords(keywords, args);
  const enriched = rows.map(enrich).sort((a, b) => b.opportunityScore - a.opportunityScore);
  return {
    product,
    audience,
    competitors,
    best_angles: enriched.slice(0, 15).map((row) => ({
      keyword: row.keyword,
      intent: row.intent,
      volume: row.volume,
      cpc: row.cpc,
      competition: row.competition,
      opportunityScore: row.opportunityScore,
      positioning_read: positioningRead(row.keyword),
    })),
    clusters: groupClusters(enriched),
    scoring_notes: SCORING_NOTES,
    credits,
    credits_consumed,
  };
}

async function analyzeCompetitor(args) {
  const domain = asString(args.domain, "domain");
  const num = clampInt(args.num, 1, 200, 50);
  const wantEnrich = args.enrich === true;
  requireLive(args, `up to ${num * 2} credits for domain keywords${wantEnrich ? ` + up to ${Math.min(num, MAX_KEYWORDS_PER_CALL)} credits for metrics` : ""}`);
  const payload = await apiForm("/get_domain_keywords", { domain, country: args.country ?? "us", num });
  const baseRows = metricRows(payload);
  let metricsByKeyword = new Map();
  let metricCredits = 0;
  let credits = payload.credits != null ? numberValue(payload.credits) : undefined;
  if (wantEnrich && baseRows.length) {
    const e = await enrichKeywords(baseRows.map((r) => keywordText(r)).slice(0, MAX_KEYWORDS_PER_CALL), args);
    metricCredits = e.credits_consumed;
    if (e.credits != null) credits = e.credits;
    metricsByKeyword = new Map(e.rows.map((row) => {
      const en = enrich(row);
      return [en.keyword.toLowerCase(), en];
    }));
  }
  const items = baseRows.map((row) => {
    const keyword = keywordText(row);
    const m = metricsByKeyword.get(keyword.toLowerCase());
    return {
      keyword,
      estimated_monthly_traffic: numberValue(row.estimated_monthly_traffic),
      serp_position: numberValue(row.serp_position),
      intent: classifyIntent(keyword),
      cluster: clusterName(keyword),
      ...(m ? { volume: m.volume, cpc: m.cpc, competition: m.competition, opportunityScore: m.opportunityScore } : {}),
    };
  });
  const byTraffic = [...items].sort((a, b) => b.estimated_monthly_traffic - a.estimated_monthly_traffic);
  const grouped = {};
  for (const item of items) (grouped[item.cluster] ||= []).push(item);
  const clusters = Object.entries(grouped)
    .map(([name, list]) => ({
      name,
      keywords_count: list.length,
      estimated_traffic: list.reduce((sum, x) => sum + x.estimated_monthly_traffic, 0),
      suggested_use: suggestedUse(name),
      top: list.sort((a, b) => b.estimated_monthly_traffic - a.estimated_monthly_traffic).slice(0, 8),
    }))
    .sort((a, b) => b.estimated_traffic - a.estimated_traffic);
  return {
    domain,
    keywords_returned: items.length,
    top_keywords_by_traffic: byTraffic.slice(0, 25),
    buyer_intent_keywords: byTraffic.filter((i) => i.intent === "commercial").slice(0, 20),
    clusters,
    notes: [
      "estimated_monthly_traffic and serp_position come from Keywords Everywhere domain data; treat as directional.",
      "Terms this competitor ranks for are candidate gaps for you; prioritize high-traffic + commercial-intent keywords.",
      wantEnrich
        ? "volume / CPC / competition added via get_keyword_data."
        : "Re-run with enrich:true to add volume/CPC/competition (extra ~1 credit per keyword).",
      "Competition is Google Ads advertiser competition, not organic ranking difficulty.",
    ],
    credits,
    credits_consumed: numOr(payload.credits_consumed, 0) + metricCredits,
  };
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

function textResult(structuredContent) {
  return {
    content: [{ type: "text", text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

async function handleToolCall(name, args) {
  switch (name) {
    case "ke_get_credit_balance": return textResult(await getCreditBalance());
    case "ke_get_countries": return textResult(await listCodeNamePairs("/countries", "countries"));
    case "ke_get_currencies": return textResult(await listCodeNamePairs("/currencies", "currencies"));
    case "ke_get_keyword_metrics": return textResult(await getMetrics(args));
    case "ke_get_related_keywords": return textResult(await getIdeas("/get_related_keywords", args));
    case "ke_get_pasf_keywords": return textResult(await getIdeas("/get_pasf_keywords", args));
    case "ke_get_domain_keywords": return textResult(await getRankingKeywords("/get_domain_keywords", "domain", args));
    case "ke_get_url_keywords": return textResult(await getRankingKeywords("/get_url_keywords", "url", args));
    case "ke_get_domain_traffic": return textResult(await getTraffic("/get_domain_traffic_metrics", "domains", args));
    case "ke_get_url_traffic": return textResult(await getTraffic("/get_url_traffic_metrics", "urls", args));
    case "ke_get_domain_backlinks": return textResult(await getBacklinks("/get_domain_backlinks", "domain", args));
    case "ke_get_page_backlinks": return textResult(await getBacklinks("/get_page_backlinks", "page", args));
    case "ke_discover_niche_opportunities": return textResult(await discoverNiche(args));
    case "ke_positioning_research": return textResult(await positioningResearch(args));
    case "ke_build_content_clusters": return textResult(await contentClusters(args));
    case "ke_analyze_competitor": return textResult(await analyzeCompetitor(args));
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

async function handleRequest(message) {
  const { id, method, params } = message;
  if (method === "initialize") {
    sendResult(id, {
      protocolVersion: params?.protocolVersion ?? "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      instructions: "Keyword-led niche, business, product growth, marketing, positioning, and competitor research. Credit-consuming tools require allowLiveApi: true.",
    });
    return;
  }
  if (method === "ping") {
    sendResult(id, {});
    return;
  }
  if (method === "tools/list") {
    sendResult(id, { tools });
    return;
  }
  if (method === "tools/call") {
    try {
      const result = await handleToolCall(params?.name, params?.arguments ?? {});
      sendResult(id, result);
    } catch (error) {
      sendError(id, JsonRpcError.INVALID_PARAMS, error instanceof Error ? error.message : String(error));
    }
    return;
  }
  if (id !== undefined) sendError(id, JsonRpcError.METHOD_NOT_FOUND, `Method not found: ${method}`);
}

const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on("line", (line) => {
  if (!line.trim()) return;
  try {
    void handleRequest(JSON.parse(line));
  } catch (error) {
    sendError(null, JsonRpcError.INVALID_PARAMS, error instanceof Error ? error.message : String(error));
  }
});
