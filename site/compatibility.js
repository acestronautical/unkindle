import { FIVE_WAY, MODELS, PROVISIONAL } from "./models.js";
import { KUIWI_WORKS, modelName } from "./kindle.js";
import * as kobo from "./kobo.js";

// Search aliases only. The drive, not a search result, decides which setup runs.
const kindleAliases = {
  Touch: "Whitney 4th 2011", "Paperwhite 1": "Celeste 5th 2012",
  "Paperwhite 2": "Pinot 6th 2013", "Basic 1": "Bourbon 7th 2014", Voyage: "Icewine 7th 2014",
  "Paperwhite 3": "Muscat 7th 2015", Oasis: "Whisky 8th 2016 Oasis 1",
  "Basic 2": "Eanab 8th 2016", "Oasis 2": "Cognac 9th 2017",
  "Paperwhite 4": "Moonshine 10th 2018", "Basic 3": "Jaeger 10th 2019",
  "Oasis 3": "Stinger 10th 2019", "Paperwhite 5": "Malbec 11th 2021 Signature Edition",
  "Basic 4": "Cava 11th 2022", Scribe: "Barolo 2022 Scribe 1",
  "Basic 5": "Rossini 2024", "Paperwhite 6": "Sangria 12th 2024 Signature Edition",
  "Scribe 2": "Pisco 2024", Colorsoft: "SeaBreeze 2024 Signature Edition",
  "Scribe 3": "Paloma", "Scribe Colorsoft": "Calvados", "Colorsoft 2": "Julep",
};
const koboAliases = {
  300: "trilogy", 310: "trilogy", 320: "trilogy", 330: "kraken", 340: "pixie", 350: "dragon",
  360: "phoenix", 370: "dahlia", 371: "alyssum", 372: "pika", 373: "daylight", 374: "snow",
  375: "star", 376: "nova", 377: "frost", 378: "snow", 379: "star", 380: "frost", 381: "daylight",
  382: "luna", 383: "cadmus", 384: "storm", 386: "goldfinch", 387: "europa", 388: "io",
  389: "condor", 390: "monza monzaKobo", 391: "spaBW spaKoboBW", 393: "spaColour spaKoboColour",
  395: "spaBWTPV", 690: "monzaTolino", 691: "spaTolinoBW", 693: "spaTolinoColour",
};

const normalize = (text) => text.toLowerCase().replaceAll("colour", "color")
  .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "gen$1")
  .replace(/\bgen(?:eration)?\s+(\d+)\b/g, "gen$1").replace(/\bgen(?:eration)?\b/g, "")
  .replace(/[^a-z0-9]+/g, " ").trim();

export function searchModels(query, versions) {
  const words = normalize(query).split(" ");
  const results = [];
  function add(name, aliases, status) {
    const keys = normalize(`${name} ${aliases}`).split(" ");
    if (words.every((word) => keys.some((key) => /^(?:gen)?\d+$/.test(word) ? key === word : key.startsWith(word)))) {
      results.push({ name, status });
    }
  }
  const experimental = "Experimental — testers welcome";
  const unavailable = "Not supported by this build";
  const code = words.find((word) => modelName(word.toUpperCase()))?.toUpperCase();
  const exact = modelName(code);
  for (const family of Object.keys(MODELS)) {
    const name = `Kindle ${family}`;
    const aliases = `${kindleAliases[family] || ""} ${exact === name ? code : ""}`;
    add(name, aliases, KUIWI_WORKS.includes(family) ? "Tested" : experimental);
  }
  for (const [family, codes] of Object.entries(PROVISIONAL)) {
    add(`Kindle ${family}`, codes.join(" "), "Provisional identification — display not verified");
  }
  for (const [family, codes] of Object.entries(FIVE_WAY)) {
    add(`Kindle ${family}`, codes.join(" "), "Five-way controls in development — no installer");
  }
  for (const [id, family] of Object.entries(kobo.MODELS)) {
    const { tested, display } = kobo.support(Number(id), versions.sunxi);
    const blocked = !versions["kuiwi-kobo"] || display === "unsupported";
    add(`Kobo ${family} (${id})`, koboAliases[id], blocked ? unavailable : tested ? "Tested" : experimental);
  }
  for (const [id, name] of Object.entries(kobo.TOLINO)) {
    add(`${name} (${id})`, koboAliases[id], "Identification only");
  }
  for (const name of ["Kindle 1", "Kindle 2", "Kindle DX", "Kobo Original", "Kobo Wi-Fi"]) {
    add(name, "", "Not currently supported — no touchscreen");
  }
  for (const [name, alias] of Object.entries(kobo.OLDER_TOLINO)) {
    add(name, alias, "Family check only on accessible drives — no installer");
  }
  return results;
}
