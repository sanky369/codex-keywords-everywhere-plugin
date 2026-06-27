import readline from "node:readline";

const SERVER_NAME = "Keywords Everywhere Research";
const SERVER_VERSION = "0.1.0";
const API_BASE = process.env.KEYWORDS_EVERYWHERE_API_BASE || "https://api.keywordseverywhere.com/v1";
const API_KEY = process.env.KEYWORDS_EVERYWHERE_API_KEY || "";

const JsonRpcError = {
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
};

const tools = [
  {
    name: "ke_get_credit_balance",
    title: "Get Keywords Everywhere Credit Balance",
    description: "Read the remaining Keywords Everywhere account credits. Does not consume credits.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "ke_get_keyword_metrics",
    title: "Get Keyword Metrics",
    description: "Fetch volume, CPC, competition, and trend metrics for up to 100 keywords. Consumes one credit per keyword returned.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          maxItems: 100,
          description: "Keywords to look up. The API supports up to 100 per call.",
        },
        country: { type: "string", default: "us", description: "Two-letter country code, such as us, gb, ca, au, or in." },
        currency: { type: "string", default: "usd", description: "Three-letter currency code, such as usd or gbp." },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli", description: "cli blends clickstream and GKP where available; gkp requests Google Keyword Planner data." },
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
    description: "Fetch related keyword ideas for a seed keyword. Consumes two credits per keyword result returned.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", minLength: 1 },
        num: { type: "integer", minimum: 1, maximum: 100, default: 20 },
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
    description: "Fetch People Also Search For keyword ideas for a seed keyword. Consumes two credits per keyword result returned.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", minLength: 1 },
        num: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        allowLiveApi: { type: "boolean", default: false, description: "Must be true to make credit-consuming API calls." },
      },
      required: ["keyword", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "ke_discover_niche_opportunities",
    title: "Discover Niche Opportunities",
    description: "Expand seed topics into related/PASF keywords, score them for niche/business opportunity, and return clustered opportunity angles.",
    inputSchema: {
      type: "object",
      properties: {
        seeds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 10 },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        ideasPerSeed: { type: "integer", minimum: 1, maximum: 50, default: 15 },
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
    description: "Generate and score intent-modified keywords around audiences, alternatives, jobs-to-be-done, and pain points for product positioning.",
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
    description: "Expand seeds and group keyword opportunities into content clusters for marketing, SEO, or product education.",
    inputSchema: {
      type: "object",
      properties: {
        seeds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 12 },
        country: { type: "string", default: "us" },
        currency: { type: "string", default: "usd" },
        dataSource: { type: "string", enum: ["cli", "gkp"], default: "cli" },
        ideasPerSeed: { type: "integer", minimum: 1, maximum: 50, default: 12 },
        allowLiveApi: { type: "boolean", default: false },
      },
      required: ["seeds", "allowLiveApi"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
];

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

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

function cleanKeywords(values, max = 100) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("keywords must be a non-empty array.");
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
  if (cleaned.length === 0) {
    throw new Error("No valid keywords were provided.");
  }
  if (cleaned.length > max) {
    throw new Error(`At most ${max} keywords are allowed.`);
  }
  return cleaned;
}

async function apiGet(path) {
  requireApiKey();
  const response = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
  });
  return parseResponse(response);
}

async function apiPost(path, body) {
  requireApiKey();
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(body),
  });
  return parseResponse(response);
}

async function parseResponse(response) {
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    const message = payload?.message || payload?.error || text || `HTTP ${response.status}`;
    throw new Error(`Keywords Everywhere API error: ${message}`);
  }
  return payload;
}

function metricRows(payload) {
  return Array.isArray(payload?.data) ? payload.data : [];
}

async function getMetrics(args) {
  const keywords = cleanKeywords(args.keywords, 100);
  requireLive(args, `about ${keywords.length} credit(s)`);
  const payload = await apiPost("/get_keyword_data", {
    kw: keywords,
    country: args.country || "us",
    currency: args.currency || "usd",
    dataSource: args.dataSource || "cli",
  });
  return {
    keywords,
    metrics: metricRows(payload),
    credits: payload.credits,
    credits_consumed: payload.credits_consumed,
    time: payload.time,
  };
}

async function getIdeas(endpoint, args) {
  const keyword = asString(args.keyword, "keyword");
  const num = Math.max(1, Math.min(Number(args.num || 20), 100));
  requireLive(args, `up to ${num * 2} credits`);
  const payload = await apiPost(endpoint, { keyword, num });
  return {
    seed: keyword,
    ideas: metricRows(payload),
    credits: payload.credits,
    credits_consumed: payload.credits_consumed,
    time: payload.time,
  };
}

function keywordText(row) {
  return String(row.keyword || row.kw || row.text || row.query || "").trim();
}

function numberValue(value) {
  const num = Number(String(value ?? "").replace(/[$,%]/g, ""));
  return Number.isFinite(num) ? num : 0;
}

function enrich(row) {
  const keyword = keywordText(row);
  const volume = numberValue(row.vol ?? row.volume ?? row.search_volume);
  const cpc = numberValue(row.cpc);
  const competition = numberValue(row.competition ?? row.comp);
  const trend = Array.isArray(row.trend) ? row.trend : [];
  const recentTrend = trend.slice(-3).reduce((sum, item) => sum + numberValue(item.value ?? item), 0);
  const olderTrend = trend.slice(0, 3).reduce((sum, item) => sum + numberValue(item.value ?? item), 0);
  const growthSignal = recentTrend && olderTrend ? (recentTrend - olderTrend) / Math.max(olderTrend, 1) : 0;
  const commercialIntent = Math.log10(cpc + 1) * 18 + competition * 20;
  const opportunityScore = Math.round(
    Math.min(100, Math.max(0, Math.log10(volume + 10) * 17 + commercialIntent + growthSignal * 18 - competition * 12)),
  );
  return { ...row, keyword, volume, cpc, competition, growthSignal: Number(growthSignal.toFixed(3)), opportunityScore };
}

function classifyIntent(keyword) {
  const k = keyword.toLowerCase();
  if (/\b(best|top|alternative|vs|compare|review|pricing|cost|cheap|tool|software|platform)\b/.test(k)) return "commercial";
  if (/\b(how|what|why|guide|template|examples|ideas|strategy|checklist)\b/.test(k)) return "education";
  if (/\b(for|near|agency|consultant|service|hire)\b/.test(k)) return "audience/service";
  return "exploration";
}

function clusterName(keyword) {
  const k = keyword.toLowerCase();
  if (/\b(alternative|vs|compare|competitor|review)\b/.test(k)) return "Alternatives and comparisons";
  if (/\b(pricing|cost|price|cheap|budget)\b/.test(k)) return "Pricing and buying intent";
  if (/\b(how|guide|template|checklist|examples)\b/.test(k)) return "Education and templates";
  if (/\b(for|agency|consultant|service|hire)\b/.test(k)) return "Audience and service niches";
  if (/\b(ai|automation|automated|agent)\b/.test(k)) return "AI and automation";
  return "General demand";
}

async function expandSeeds(seeds, ideasPerSeed) {
  const allIdeas = [];
  for (const seed of seeds) {
    const [related, pasf] = await Promise.all([
      apiPost("/get_related_keywords", { keyword: seed, num: ideasPerSeed }),
      apiPost("/get_pasf_keywords", { keyword: seed, num: ideasPerSeed }),
    ]);
    for (const row of metricRows(related)) allIdeas.push({ ...row, source_seed: seed, source_type: "related" });
    for (const row of metricRows(pasf)) allIdeas.push({ ...row, source_seed: seed, source_type: "pasf" });
  }
  return dedupeRows(allIdeas);
}

function dedupeRows(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const keyword = keywordText(row).toLowerCase();
    if (!keyword || seen.has(keyword)) continue;
    seen.add(keyword);
    out.push(row);
  }
  return out;
}

async function discoverNiche(args) {
  const seeds = cleanKeywords(args.seeds, 10);
  const ideasPerSeed = Math.max(1, Math.min(Number(args.ideasPerSeed || 15), 50));
  requireLive(args, `up to ${seeds.length * ideasPerSeed * 4} credits for related/PASF ideas`);
  const rawIdeas = await expandSeeds(seeds, ideasPerSeed);
  const enriched = rawIdeas.map(enrich)
    .filter((row) => row.volume >= Number(args.minVolume ?? 100))
    .filter((row) => row.competition <= Number(args.maxCompetition ?? 0.75))
    .sort((a, b) => b.opportunityScore - a.opportunityScore);
  return summarizeClusters(enriched, {
    seeds,
    mode: "niche_opportunities",
    topLimit: 40,
  });
}

async function positioningResearch(args) {
  const product = asString(args.product, "product");
  const audience = typeof args.audience === "string" ? args.audience.trim() : "";
  const competitors = Array.isArray(args.competitors) ? args.competitors.map((x) => String(x).trim()).filter(Boolean).slice(0, 10) : [];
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
  const keywords = cleanKeywords(modifiers, 100);
  requireLive(args, `about ${keywords.length} credit(s)`);
  const metrics = await getMetrics({ ...args, keywords, allowLiveApi: true });
  const enriched = metrics.metrics.map(enrich).sort((a, b) => b.opportunityScore - a.opportunityScore);
  return {
    product,
    audience,
    competitors,
    best_angles: enriched.slice(0, 15).map((row) => ({
      keyword: row.keyword,
      intent: classifyIntent(row.keyword),
      volume: row.volume,
      cpc: row.cpc,
      competition: row.competition,
      opportunityScore: row.opportunityScore,
      positioning_read: positioningRead(row.keyword),
    })),
    clusters: groupRows(enriched),
    credits: metrics.credits,
    credits_consumed: metrics.credits_consumed,
  };
}

async function contentClusters(args) {
  const seeds = cleanKeywords(args.seeds, 12);
  const ideasPerSeed = Math.max(1, Math.min(Number(args.ideasPerSeed || 12), 50));
  requireLive(args, `up to ${seeds.length * ideasPerSeed * 4} credits for related/PASF ideas`);
  const rawIdeas = await expandSeeds(seeds, ideasPerSeed);
  const enriched = rawIdeas.map(enrich).sort((a, b) => b.opportunityScore - a.opportunityScore);
  return summarizeClusters(enriched, {
    seeds,
    mode: "content_clusters",
    topLimit: 60,
  });
}

function positioningRead(keyword) {
  const intent = classifyIntent(keyword);
  if (intent === "commercial") return "Use this as high-intent landing page, comparison page, or offer-positioning evidence.";
  if (intent === "education") return "Use this to shape pain-aware content, onboarding, templates, or lead magnets.";
  if (intent === "audience/service") return "Use this to identify a vertical, service package, or buyer segment.";
  return "Use this as exploratory demand evidence before narrowing the segment.";
}

function summarizeClusters(rows, context) {
  const groups = groupRows(rows);
  const clusters = Object.entries(groups).map(([name, items]) => {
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
        intent: classifyIntent(row.keyword),
        opportunityScore: row.opportunityScore,
        source_seed: row.source_seed,
        source_type: row.source_type,
      })),
    };
  }).sort((a, b) => b.totalVolume - a.totalVolume);
  return {
    ...context,
    top_keywords: rows.slice(0, context.topLimit).map((row) => ({
      keyword: row.keyword,
      volume: row.volume,
      cpc: row.cpc,
      competition: row.competition,
      growthSignal: row.growthSignal,
      intent: classifyIntent(row.keyword),
      opportunityScore: row.opportunityScore,
      source_seed: row.source_seed,
      source_type: row.source_type,
    })),
    clusters,
    scoring_notes: [
      "Opportunity score is a heuristic built from volume, CPC, competition, and trend when returned by the API.",
      "Keywords Everywhere competition is Google Ads advertiser competition, not organic SEO difficulty.",
      "Treat clusters as research leads; validate with customer conversations and SERP review before committing.",
    ],
  };
}

function groupRows(rows) {
  const groups = {};
  for (const row of rows) {
    const name = clusterName(row.keyword);
    groups[name] ||= [];
    groups[name].push(row);
  }
  return groups;
}

function suggestedUse(name) {
  if (name.includes("Alternatives")) return "Positioning, comparison pages, switcher campaigns, and competitor-aware offer design.";
  if (name.includes("Pricing")) return "Buying-intent pages, packaging tests, ROI calculators, and sales enablement.";
  if (name.includes("Education")) return "Lead magnets, onboarding content, SEO posts, templates, and nurture emails.";
  if (name.includes("Audience")) return "Verticalized offers, service niches, ICP selection, and agency positioning.";
  if (name.includes("AI")) return "Trend-led product experiments, AI feature positioning, and automation-focused niches.";
  return "Broad demand mapping, seed selection, and follow-up keyword expansion.";
}

function textResult(structuredContent) {
  return {
    content: [{ type: "text", text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

async function handleToolCall(name, args) {
  if (name === "ke_get_credit_balance") return textResult(await apiGet("/account/credits"));
  if (name === "ke_get_keyword_metrics") return textResult(await getMetrics(args));
  if (name === "ke_get_related_keywords") return textResult(await getIdeas("/get_related_keywords", args));
  if (name === "ke_get_pasf_keywords") return textResult(await getIdeas("/get_pasf_keywords", args));
  if (name === "ke_discover_niche_opportunities") return textResult(await discoverNiche(args));
  if (name === "ke_positioning_research") return textResult(await positioningResearch(args));
  if (name === "ke_build_content_clusters") return textResult(await contentClusters(args));
  throw new Error(`Unknown tool: ${name}`);
}

async function handleRequest(message) {
  const { id, method, params } = message;
  if (method === "initialize") {
    sendResult(id, {
      protocolVersion: params?.protocolVersion ?? "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      instructions: "Use these tools for keyword-led niche, business, product growth, marketing, and positioning research. Credit-consuming tools require allowLiveApi: true.",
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
