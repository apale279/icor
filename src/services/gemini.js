/** Modello richiesto: Gemini 2.5 Pro (varianti ID accettate dall'API). */
const MODEL_PREFERENCE = [
  "gemini-2.5-pro",
  "gemini-2.5-pro-preview-05-06",
  "gemini-2.5-pro-preview-03-25",
];

let _selectedModel = null;

function getApiKey() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error("VITE_GEMINI_API_KEY non configurata");
  }
  return apiKey.trim();
}

export async function getAvailableModel() {
  if (_selectedModel) return _selectedModel;

  const apiKey = getApiKey();

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
    );
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data?.error?.message || res.statusText);
    }

    const supportedModels =
      data.models
        ?.filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
        ?.map((m) => m.name.replace("models/", "")) ?? [];

    if (!supportedModels.length) {
      throw new Error("Nessun modello Gemini compatibile con generateContent");
    }

    for (const preferred of MODEL_PREFERENCE) {
      if (supportedModels.includes(preferred)) {
        _selectedModel = preferred;
        console.log(`Gemini: usando modello ${_selectedModel}`);
        return _selectedModel;
      }
    }

    const proVariant = supportedModels.find((m) => m.startsWith("gemini-2.5-pro"));
    if (proVariant) {
      _selectedModel = proVariant;
      console.log(`Gemini: usando modello ${_selectedModel}`);
      return _selectedModel;
    }

    throw new Error(
      "Gemini 2.5 Pro non disponibile per questa API key. Abilita il modello in Google AI Studio.",
    );
  } catch (error) {
    console.error("getAvailableModel:", error.message);
    throw new Error("Impossibile connettersi a Gemini. Verifica la API key e la connessione.");
  }
}

function formatFieldLine(f, fieldConfigs) {
  const config = fieldConfigs?.[f.key] || fieldConfigs?.[f.configKey];
  const desc = config?.ai_description || f.label;
  const range =
    config?.range_min != null && config?.range_max != null
      ? ` (range tipico: ${config.range_min}-${config.range_max})`
      : "";
  const valori = config?.allowed_values?.length
    ? ` (valori ammessi: ${config.allowed_values.join(", ")})`
    : f.options?.length
      ? ` (valori ammessi: ${f.options.join(", ")})`
      : "";
  return `- ${f.key}: ${desc}${range}${valori}`;
}

export function buildSystemPrompt(sectionKey, sectionFields, fieldConfigs) {
  const visibleFields = sectionFields.filter((f) => {
    const cfg = fieldConfigs?.[f.key] ?? fieldConfigs?.[`${f.collectionKey}_${f.key}`];
    if (cfg && cfg.show_to_ai === false) return false;
    return true;
  });

  return `
Sei un assistente medico specializzato in cardiologia intensiva e ECMO.
Il tuo compito è analizzare documenti clinici ed estrarre dati strutturati.

SEZIONE CORRENTE: ${sectionKey}
Stai compilando SOLO i campi di questa sezione. Non estrarre dati di altre sezioni.

CAMPI DA ESTRARRE:
${visibleFields.map((f) => formatFieldLine(f, fieldConfigs)).join("\n")}

REGOLE OBBLIGATORIE:
1. Restituisci SOLO un oggetto JSON valido, senza testo aggiuntivo, senza backtick.
2. Includi SOLO i campi per cui hai trovato un valore nel documento.
3. Non inventare valori. Se non trovi un dato, non includerilo.
4. Per i campi boolean: usa true o false (non "sì"/"no"/"yes"/"no").
5. Per i campi numerici: usa solo il numero (non unità di misura).
6. Per i campi select: usa ESATTAMENTE uno dei valori ammessi.
7. Per ogni campo estratto, aggiungi anche un campo confidence_[key] con valore "high", "medium" o "low".
8. "high" = valore esplicito nel documento. "medium" = inferito dal contesto. "low" = incerto.

FORMATO RISPOSTA:
{
  "ph": 7.32,
  "confidence_ph": "high",
  "lac": 4.5,
  "confidence_lac": "high",
  "gcs_e": "E1 - Nessuna apertura",
  "confidence_gcs_e": "medium"
}
  `.trim();
}

export function buildMultiSectionSystemPrompt(extractContext) {
  const { activeSection, sections } = extractContext;
  const sectionKeys = Object.keys(sections);
  const activeLabel = sections[activeSection]?.label || activeSection;

  const blocks = sectionKeys
    .map((sk) => {
      const { label, fields, fieldConfigs } = sections[sk];
      const lines = fields.map((f) => formatFieldLine(f, fieldConfigs)).join("\n");
      const tag = sk === activeSection ? " (TAB APERTA — priorità)" : "";
      return `### SEZIONE "${sk}" — ${label}${tag}\n${lines}`;
    })
    .join("\n\n");

  const exampleParts = sectionKeys.slice(0, 2).map((sk) => `"${sk}": { "campo": valore, "confidence_campo": "high" }`);

  return `
Sei un assistente medico specializzato in cardiologia intensiva e ECMO.
Analizza il documento clinico e estrai TUTTI i dati pertinenti, anche se appartengono a tab diverse del referto (es. lettera di dimissione → anamnesi, arresto, PS, outcome, ecc.).

TAB ATTUALMENTE APERTA: ${activeSection} (${activeLabel})
Puoi e devi estrarre campi per QUALSIASI sezione elencata sotto se il documento li contiene.

SEZIONI E CAMPI AMMESSI:
${blocks}

REGOLE OBBLIGATORIE:
1. Restituisci SOLO JSON valido, senza testo aggiuntivo né backtick.
2. Struttura OBBLIGATORIA: oggetto con chiavi = sectionKey (${sectionKeys.join(", ")}). Ogni chiave contiene solo i campi di quella sezione.
3. Includi una chiave di sezione SOLO se hai trovato almeno un valore per quella sezione.
4. Non inventare valori. Ometti campi non trovati.
5. Boolean: true/false. Numerici: solo numero. Select: valore esatto tra quelli ammessi.
6. In ogni sezione, per ogni campo aggiungi confidence_[key]: "high" | "medium" | "low".

FORMATO RISPOSTA (esempio):
{
  ${exampleParts.join(",\n  ")}
}
  `.trim();
}

function buildGeminiParts(content, systemPrompt) {
  const parts = [{ text: systemPrompt }];
  for (const c of content) {
    if (c.type === "text" && c.text) {
      parts.push({ text: c.text });
    } else if ((c.type === "image" || c.type === "pdf") && c.data) {
      parts.push({
        inline_data: {
          mime_type: c.mimeType,
          data: c.data,
        },
      });
    }
  }
  return parts;
}

export function parseGeminiResponse(rawText) {
  let cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/gi, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error(`Gemini non ha restituito JSON valido. Risposta: ${rawText.slice(0, 200)}`);
  }

  cleaned = cleaned.slice(start, end + 1);

  try {
    return JSON.parse(cleaned);
  } catch (e) {
    throw new Error(`JSON malformato da Gemini: ${e.message}. Testo: ${cleaned.slice(0, 200)}`);
  }
}

export function separateExtractedAndConfidence(rawParsed) {
  const extracted = {};
  const confidence = {};

  for (const [key, value] of Object.entries(rawParsed || {})) {
    if (key.startsWith("confidence_")) {
      const fieldKey = key.replace("confidence_", "");
      confidence[fieldKey] = value;
    } else {
      extracted[key] = value;
    }
  }

  return { extracted, confidence };
}

function resolveFieldKey(rawKey, sectionFields) {
  const fields = sectionFields.map((f) => f.key);
  if (fields.includes(rawKey)) return rawKey;
  const lower = rawKey.toLowerCase();
  return fields.find((k) => k.toLowerCase() === lower) || null;
}

function filterBySection(extracted, confidence, sectionFields) {
  const allowed = new Set(sectionFields.map((f) => f.key));
  const filteredFields = {};
  const filteredConfidence = {};

  for (const [rawKey, value] of Object.entries(extracted)) {
    const key = resolveFieldKey(rawKey, sectionFields);
    if (!key || !allowed.has(key)) continue;
    if (value === undefined || value === null || value === "") continue;
    filteredFields[key] = value;
    const conf = confidence[rawKey] ?? confidence[key];
    if (conf === "high" || conf === "medium" || conf === "low") {
      filteredConfidence[key] = conf;
    } else {
      filteredConfidence[key] = "medium";
    }
  }

  return { extracted: filteredFields, confidence: filteredConfidence };
}

async function callGemini(content, systemPrompt) {
  const apiKey = getApiKey();
  const model = await getAvailableModel();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: buildGeminiParts(content, systemPrompt) }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 8192, responseMimeType: "application/json" },
    }),
  });

  const json = await res.json();
  if (!res.ok) {
    const msg = json?.error?.message || res.statusText;
    throw new Error(`Gemini API: ${msg}`);
  }

  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  if (!text) {
    throw new Error("Gemini ha restituito una risposta vuota");
  }
  return text;
}

function isNestedMultiSectionResponse(parsed, sectionKeys) {
  return sectionKeys.some(
    (sk) =>
      parsed[sk] &&
      typeof parsed[sk] === "object" &&
      !Array.isArray(parsed[sk]) &&
      !String(sk).startsWith("confidence_"),
  );
}

function parseMultiSectionExtract(parsedJson, extractContext) {
  const { activeSection, sections } = extractContext;
  const sectionKeys = Object.keys(sections);
  const bySection = {};

  if (isNestedMultiSectionResponse(parsedJson, sectionKeys)) {
    for (const sk of sectionKeys) {
      const block = parsedJson[sk];
      if (!block || typeof block !== "object") continue;
      const { extracted: rawExtracted, confidence: rawConfidence } =
        separateExtractedAndConfidence(block);
      const { extracted, confidence } = filterBySection(
        rawExtracted,
        rawConfidence,
        sections[sk].fields,
      );
      if (Object.keys(extracted).length > 0) {
        bySection[sk] = { extracted, confidence };
      }
    }
  }

  if (Object.keys(bySection).length === 0 && sections[activeSection]) {
    const { extracted: rawExtracted, confidence: rawConfidence } =
      separateExtractedAndConfidence(parsedJson);
    const { extracted, confidence } = filterBySection(
      rawExtracted,
      rawConfidence,
      sections[activeSection].fields,
    );
    if (Object.keys(extracted).length > 0) {
      bySection[activeSection] = { extracted, confidence };
    }
  }

  return bySection;
}

export async function extractFieldsFromContent(content, extractContext) {
  const { activeSection, sections } = extractContext;
  console.log("=== GEMINI EXTRACTION START ===");
  console.log("Active section:", activeSection);
  console.log("Sections:", Object.keys(sections));

  if (!content?.length) {
    throw new Error("Nessun contenuto da analizzare");
  }

  const sectionKeys = Object.keys(sections);
  if (!sectionKeys.length) {
    throw new Error("Nessuna sezione disponibile per l'estrazione AI");
  }

  if (!sections[activeSection]?.fields?.length) {
    throw new Error(`Nessun campo abilitato per la sezione ${activeSection}`);
  }

  const systemPrompt = buildMultiSectionSystemPrompt(extractContext);

  try {
    const rawText = await callGemini(content, systemPrompt);
    console.log("Raw Gemini response:", rawText);

    const parsedJson = parseGeminiResponse(rawText);
    console.log("Parsed JSON:", parsedJson);

    const bySection = parseMultiSectionExtract(parsedJson, extractContext);
    console.log("By section:", Object.fromEntries(
      Object.entries(bySection).map(([k, v]) => [k, Object.keys(v.extracted)]),
    ));
    console.log("=== GEMINI EXTRACTION END ===");

    const active = bySection[activeSection] || { extracted: {}, confidence: {} };
    return {
      bySection,
      extracted: active.extracted,
      confidence: active.confidence,
      raw: JSON.stringify(parsedJson),
    };
  } catch (error) {
    console.error("extractFieldsFromContent:", error.message);
    console.log("=== GEMINI EXTRACTION END (ERROR) ===");
    throw error;
  }
}

export async function generateFieldDescriptions(collectionName, fields) {
  const prompt = `
Sei un esperto di medicina intensiva e ECMO.
Per ogni campo del database clinico qui sotto, scrivi una descrizione concisa (max 150 caratteri) che spieghi cosa rappresenta il campo in contesto clinico cardiologico intensivistico.
Rispondi SOLO con JSON: { "fieldKey": "descrizione" }

Collezione: ${collectionName}
Campi:
${fields.map((f) => `- ${f.key} (${f.label}, tipo ${f.type})`).join("\n")}
  `.trim();

  try {
    const text = await callGemini([{ type: "text", text: "Genera le descrizioni." }], prompt);
    const parsed = parseGeminiResponse(text);
    const out = {};
    for (const f of fields) {
      if (typeof parsed[f.key] === "string") {
        out[f.key] = parsed[f.key].slice(0, 150);
      }
    }
    return out;
  } catch (error) {
    console.error("generateFieldDescriptions:", error.message);
    throw error;
  }
}
