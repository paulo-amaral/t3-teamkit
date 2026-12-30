// Edit this file when new models ship. Everything else reads from here.
export const PROVIDERS = {
  claude: {
    label: "Claude", plan: "Claude Pro / Max", instance: "claudeAgent", commands: ["claude"],
    strong: { model: "claude-opus-5-6", options: { effort: "medium" } },
    balanced: { model: "claude-sonnet-5-6", options: { effort: "medium" } },
    fast: { model: "claude-haiku-5-5", options: { effort: "medium" } },
  },
  codex: {
    label: "ChatGPT (Codex)", plan: "ChatGPT Plus / Pro", instance: "codex", commands: ["codex"],
    strong: { model: "gpt-6.3-astra", options: { reasoningEffort: "medium" } },
    balanced: { model: "gpt-6.1-terra", options: { reasoningEffort: "medium" } },
    fast: { model: "gpt-6-luna", options: { reasoningEffort: "medium" } },
  },
  gemini: {
    label: "Gemini (Antigravity)", plan: "Google AI Pro / Ultra", instance: "antigravity", commands: ["agy"],
    strong: { model: "gemini-helium", options: { thought_level: "high" } },
    balanced: { model: "gemini-helium", options: { thought_level: "medium" } },
    fast: { model: "gemini-helium", options: { thought_level: "low" } },
  },
};

// What each kind of work prefers, best first.
const PREFERENCES = {
  think: ["claude:strong", "codex:strong", "gemini:strong"],
  build: ["codex:strong", "claude:balanced", "gemini:strong"],
  review: ["claude:strong", "codex:strong", "gemini:strong"],
  research: ["gemini:strong", "claude:balanced", "codex:balanced"],
  design: ["gemini:balanced", "claude:balanced", "codex:balanced"],
  write: ["claude:balanced", "codex:balanced", "gemini:balanced"],
  ops: ["codex:balanced", "claude:balanced", "gemini:balanced"],
};
export const KINDS = Object.keys(PREFERENCES);

/** "claude:strong" -> what T3 Code needs. */
export function resolveModel(ref) {
  if (ref && typeof ref === "object") return { instance: ref.provider, model: ref.model, options: ref.options ?? {} };
  const [provider, tier] = String(ref).split(":");
  const hit = PROVIDERS[provider]?.[tier];
  if (!hit || typeof hit !== "object" || !hit.model) return null;
  return { instance: PROVIDERS[provider].instance, model: hit.model, options: hit.options };
}

/**
 * Give every agent a model from the subscriptions you own.
 * Rule: whoever reviews never shares a provider with whoever makes, when you have two or more.
 */
export function routeModels(team, providers) {
  const owner = (ref) => ref?.split(":")[0];
  const pick = (kind, avoid) => {
    const mine = PREFERENCES[kind].filter((r) => providers.includes(owner(r)));
    return mine.find((r) => owner(r) !== avoid) ?? mine[0];
  };
  const agents = team.groups.flatMap((g) => g.agents);
  const makerKind = agents.some((a) => a.kind === "build") ? "build" : "write";
  const maker = owner(pick(makerKind));
  for (const a of agents) a.model = pick(a.kind ?? "think", a.kind === "review" ? maker : undefined);
  const reviewers = agents.filter((a) => a.kind === "review");
  return { team, independentReview: !reviewers.length || owner(reviewers[0].model) !== maker };
}

const providerOf = (ref) => (typeof ref === "string" ? ref.split(":")[0] : Object.keys(PROVIDERS).find((k) => PROVIDERS[k].instance === ref?.provider) ?? ref?.provider);

/**
 * A subscription ran out, or came back. Only agents on a provider you left out move,
 * and each one remembers its first model so it can return.
 */
export function switchProviders(team, providers) {
  const routed = structuredClone(team);
  routeModels(routed, providers);
  const moved = [];
  team.groups.forEach((g, i) => g.agents.forEach((agent, j) => {
    const from = agent.model;
    if (agent.homeModel && providers.includes(providerOf(agent.homeModel))) { agent.model = agent.homeModel; delete agent.homeModel; }
    else if (!providers.includes(providerOf(agent.model))) { agent.homeModel ??= agent.model; agent.model = routed.groups[i].agents[j].model; }
    if (from !== agent.model) moved.push({ group: g, agent });
  }));
  return moved;
}

// OpenBot provider id -> T3 Code provider instance, for the ones both apps support.
export const OPENBOT_PROVIDERS = {
  claude: ["claudeAgent", "effort"], codex: ["codex", "reasoningEffort"], antigravity: ["antigravity", "thought_level"],
  opencode: ["opencode", null], grok: ["grok", null], copilot: ["githubCopilot", null], pi: ["pi", null], muse: ["muse", null],
};
