const manifestCache = { data: null };
const unitCache = new Map();

export async function loadManifest(url = "./data/manifest.json") {
  if (manifestCache.data) return manifestCache.data;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không thể tải manifest (${res.status}).`);
  const data = await res.json();
  manifestCache.data = data;
  return data;
}

export async function loadUnitQuestions(unitMeta) {
  if (unitCache.has(unitMeta.id)) return unitCache.get(unitMeta.id);

  let questions = [];
  if (unitMeta.sourceType === "csv") {
    const res = await fetch(unitMeta.sourceUrl);
    if (!res.ok) throw new Error(`Không thể tải CSV cho ${unitMeta.title} (${res.status}).`);
    questions = parseCsvQuestions(await res.text(), unitMeta);
  } else {
    const res = await fetch(unitMeta.sourceUrl);
    if (!res.ok) throw new Error(`Không thể tải JSON cho ${unitMeta.title} (${res.status}).`);
    const json = await res.json();
    questions = (json.questions || []).map((q) => normalizeQuestion(q, unitMeta));
  }

  unitCache.set(unitMeta.id, questions);
  return questions;
}

export async function loadAllUnits(units) {
  const results = await Promise.allSettled(units.map((u) => loadUnitQuestions(u)));
  return results
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value);
}

function normalizeQuestion(q, unitMeta) {
  return {
    id: String(q.id),
    unitId: unitMeta.id,
    unitTitle: unitMeta.title,
    type: q.type || "mcq",
    question: String(q.question || ""),
    sentences: Array.isArray(q.sentences) ? q.sentences : [],
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    answer: normalizeAnswerIndex(q.answer),
    explanation: String(q.explanation || "")
  };
}

function normalizeAnswerIndex(raw) {
  if (typeof raw === "number") return raw;
  const s = String(raw || "").trim().toUpperCase();
  const map = { A: 0, B: 1, C: 2, D: 3, "0": 0, "1": 1, "2": 2, "3": 3 };
  return map[s] ?? 0;
}

export function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n") {
        row.push(field.replace(/\r$/, ""));
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

export function parseCsvQuestions(csvText, unitMeta) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name) => headers.indexOf(name.toLowerCase());
  const questions = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (name) => {
      const col = idx(name);
      return col >= 0 && col < r.length ? r[col].trim() : "";
    };

    const rawSentences = get("sentences");
    const sentences = rawSentences ? rawSentences.split("|").map((s) => s.trim()).filter(Boolean) : [];
    const options = [get("opta"), get("optb"), get("optc"), get("optd")];
    if (!get("question") || options.some((o) => !o)) continue;

    questions.push(
      normalizeQuestion(
        {
          id: get("id") || `${unitMeta.id}_csv_${i}`,
          type: get("type") || "mcq",
          question: get("question"),
          sentences,
          options,
          answer: get("answer"),
          explanation: get("explanation")
        },
        unitMeta
      )
    );
  }
  return questions;
}