// Teenuslehtede masintõlge inglise keelde (Claude API). Valikuline: töötab ainult siis,
// kui serveril on Anthropicu võti (ANTHROPIC_API_KEY). Ilma võtmeta sisestab turundus tõlke käsitsi.
const ES = require("./data");

const MODEL = process.env.TRANSLATE_MODEL || "claude-opus-5-5";
let client = null;
let custom = null;

function available() { return !!custom || !!process.env.ANTHROPIC_API_KEY; }

// Testide jaoks: fn(obj) => Promise<obj>
function setTranslator(fn) { custom = fn; }

function getClient() {
  if (!client) {
    const Anthropic = require("@anthropic-ai/sdk").default;
    client = new Anthropic();
  }
  return client;
}

/** Tõlgib objekti väärtused eesti keelest inglise keelde, võtmed ja struktuur jäävad samaks. */
async function translate(obj) {
  if (custom) return custom(obj);
  if (!available()) throw new Error("Automaattõlge pole seadistatud (ANTHROPIC_API_KEY puudub)");
  const terms = ES.TERMS.map(([a, b]) => `${a} = ${b}`).join("; ");
  const prompt = `Translate the JSON values below from Estonian to English for the public website of E-Service AS, an Estonian electrical engineering company.
Rules: keep the JSON structure and keys exactly; translate only human-readable strings; keep slugs (values like "kait-ja-hooldus" in the first position of "related" pairs), numbers, units and names (Elektrilevi, Markedroid, EAK, L121, TalTech) unchanged; plain professional English, sentence case; follow this termbase: ${terms}.
Return only the JSON, with no code fence and no other text.

${JSON.stringify(obj)}`;
  const Anthropic = require("@anthropic-ai/sdk").default;
  let response;
  try {
    response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }]
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Tõlketeenuse võti on vale", { cause: e });
    if (e instanceof Anthropic.RateLimitError) throw new Error("Tõlketeenus on hõivatud, proovi hiljem", { cause: e });
    if (e instanceof Anthropic.APIError) throw new Error(`Tõlketeenuse viga (${e.status})`, { cause: e });
    throw new Error("Tõlketeenusega ei saanud ühendust", { cause: e });
  }
  if (response.stop_reason === "refusal") throw new Error("Tõlketeenus keeldus seda teksti tõlkimast");
  if (response.stop_reason === "max_tokens") throw new Error("Tõlge jäi pooleli (liiga pikk tekst)");
  const text = response.content.filter(b => b.type === "text").map(b => b.text).join("").trim()
    .replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(text); } catch (e) { throw new Error("Tõlketeenuse vastus ei olnud loetav", { cause: e }); }
}

module.exports = { translate, available, setTranslator, MODEL };
