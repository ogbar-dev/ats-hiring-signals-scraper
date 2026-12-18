import type { CompanyTarget, PresetPackId } from "./types.js";

export const PRESET_PACKS: Record<PresetPackId, Omit<CompanyTarget, "sourceInput">[]> = {
  "ai-labs": [
    { company: "Anthropic", ats: "greenhouse", slug: "anthropic" },
    { company: "OpenAI", ats: "ashby", slug: "openai" },
    { company: "Scale AI", ats: "greenhouse", slug: "scaleai" },
    { company: "Cohere", ats: "ashby", slug: "cohere" },
    { company: "Perplexity", ats: "ashby", slug: "perplexity" },
    { company: "ElevenLabs", ats: "ashby", slug: "elevenlabs" }
  ],
  "devtools-saas": [
    { company: "Stripe", ats: "greenhouse", slug: "stripe" },
    { company: "Linear", ats: "ashby", slug: "linear" },
    { company: "Vercel", ats: "greenhouse", slug: "vercel" },
    { company: "Cloudflare", ats: "greenhouse", slug: "cloudflare" },
    { company: "Figma", ats: "greenhouse", slug: "figma" },
    { company: "Databricks", ats: "greenhouse", slug: "databricks" },
    { company: "Notion", ats: "ashby", slug: "notion" },
    { company: "Supabase", ats: "ashby", slug: "supabase" },
    { company: "PostHog", ats: "ashby", slug: "posthog" },
    { company: "Render", ats: "ashby", slug: "render" },
    { company: "Canonical", ats: "greenhouse", slug: "canonical" },
    { company: "Palantir", ats: "lever", slug: "palantir" }
  ],
  fintech: [
    { company: "Ramp", ats: "ashby", slug: "ramp" },
    { company: "Plaid", ats: "ashby", slug: "plaid" },
    { company: "Brex", ats: "greenhouse", slug: "brex" },
    { company: "Mercury", ats: "greenhouse", slug: "mercury" },
    { company: "Coinbase", ats: "greenhouse", slug: "coinbase" },
    { company: "N26", ats: "greenhouse", slug: "n26" },
    { company: "Wise", ats: "smartrecruiters", slug: "Wise" }
  ],
  enterprise: [
    { company: "Bosch", ats: "smartrecruiters", slug: "BoschGroup" }
  ]
};

export function getPresetTargets(packs: PresetPackId[]): CompanyTarget[] {
  const result: CompanyTarget[] = [];
  for (const pack of packs) {
    const entries = PRESET_PACKS[pack];
    if (!entries) continue;
    for (const entry of entries) {
      result.push({
        ...entry,
        sourceInput: `preset:${pack}`
      });
    }
  }
  return result;
}
