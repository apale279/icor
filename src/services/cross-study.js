const sessionDismissals = new Map();

function dismissalKey(suggestionId, patientId) {
  return `${patientId}::${suggestionId}`;
}

function isEmpty(value) {
  return value === null || value === undefined || value === "";
}

function isBlankString(value) {
  return isEmpty(value) || (typeof value === "string" && value.trim() === "");
}

function firstRun(completo) {
  return completo?.ecmoRuns?.[0] ?? null;
}

function runCardiologia(completo) {
  return firstRun(completo)?.cardiologia ?? null;
}

function hasLabTimepoint(completo, timepoint) {
  return (completo?.valutazioniLab ?? []).some((v) => v.timepoint === timepoint);
}

function firstCacgSource(completo) {
  const ps = completo?.valutazionePS;
  if (ps?.cacg === true) {
    return {
      cacg: ps.cacg,
      esito_cacg: ps.esito_cacg,
      pci: ps.pci,
      cch: ps.cch,
    };
  }
  const cor = (completo?.coronarografia ?? []).find((c) => c.cacg === true);
  if (cor) {
    return {
      source: cor,
      cacg: cor.cacg,
      esito_cacg: cor.esito_cacg,
      pci: cor.pci,
      cch: cor.cch,
    };
  }
  return null;
}

function cacgTriggerSection(completo, cacgSrc) {
  if (!cacgSrc) return "ps";
  if (completo?.valutazionePS?.cacg === true) return "ps";
  const tp = cacgSrc.source?.timepoint;
  if (tp === "6-12H") return "6-12h";
  if (tp === "DAY1") return "day1";
  if (tp === "DAY2") return "day2";
  if (tp === "DAY3") return "day3";
  return "ps";
}

function mapFields(source, fieldsTarget) {
  const out = {};
  Object.entries(fieldsTarget).forEach(([destKey, sourceKey]) => {
    if (source && source[sourceKey] !== undefined) {
      out[destKey] = source[sourceKey];
    }
  });
  return out;
}

function buildSuggestion({
  id,
  triggerSection,
  targetSection,
  title,
  message,
  fieldsSource,
  fieldsTarget,
  condition,
}) {
  return {
    id,
    triggerSection,
    targetSection,
    title,
    message,
    fieldsSource,
    fieldsTarget,
    condition: !!condition,
  };
}

function evaluateSuggestions(pazienteCompleto) {
  if (!pazienteCompleto || pazienteCompleto.paziente?.studio !== "ENTRAMBI") {
    return [];
  }

  const ps = pazienteCompleto.valutazionePS ?? {};
  const arresto = pazienteCompleto.arrestoCardiaco ?? {};
  const paziente = pazienteCompleto.paziente ?? {};
  const run0 = firstRun(pazienteCompleto);
  const cardio = runCardiologia(pazienteCompleto);
  const runDoc = run0?.run ?? {};
  const preSupport = run0?.preEclsSupport ?? [];

  const suggestions = [];

  // 1 — iabp_to_cardiologia
  suggestions.push(buildSuggestion({
    id: "iabp_to_cardiologia",
    triggerSection: "ps",
    targetSection: "cardiologia",
    title: "IABP rilevato nel PS",
    message:
      "Hai registrato IABP nel PS. Vuoi riportarlo nella sezione Cardiologia del run ECMO?",
    fieldsSource: { iabp: ps.iabp },
    fieldsTarget: { cath_pre: "iabp" },
    condition:
      ps.iabp === true
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && (cardio?.cath_pre === null || cardio?.cath_pre === undefined),
  }));

  // 2 — cacg_to_cardiologia
  const cacgSrc = firstCacgSource(pazienteCompleto);
  suggestions.push(buildSuggestion({
    id: "cacg_to_cardiologia",
    triggerSection: cacgTriggerSection(pazienteCompleto, cacgSrc),
    targetSection: "cardiologia",
    title: "Coronarografia nelle prime ore",
    message:
      "Hai registrato una coronarografia nel PS o nelle prime ore. Vuoi usarla come coronarografia pre-ECMO nella sezione Cardiologia?",
    fieldsSource: cacgSrc ?? {},
    fieldsTarget: { cath_pre: "cacg", cath_aim: "esito_cacg" },
    condition:
      !!cacgSrc
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && cardio?.cath_pre !== true,
  }));

  // 3 — causa_acc_to_cardiologia
  suggestions.push(buildSuggestion({
    id: "causa_acc_to_cardiologia",
    triggerSection: "ps",
    targetSection: "cardiologia",
    title: "Causa arresto disponibile",
    message:
      "Hai registrato la causa dell'arresto nel PS (STEMI/NSTEMI/altra). Vuoi usarla come evento precipitante nella sezione Cardiologia ECMO?",
    fieldsSource: {
      causa_acc: ps.causa_acc,
      stemi: ps.stemi,
      nstemi: ps.nstemi,
    },
    fieldsTarget: { ev_precipitante: "causa_acc", ima: "stemi" },
    condition:
      (ps.stemi === true || ps.nstemi === true || !isBlankString(ps.causa_acc))
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && isBlankString(cardio?.ev_precipitante),
  }));

  // 4 — lab_ps_to_ammissione
  suggestions.push(buildSuggestion({
    id: "lab_ps_to_ammissione",
    triggerSection: "ps",
    targetSection: "ammissione",
    title: "Lab del PS disponibili",
    message:
      "Hai inserito i valori di laboratorio nel PS. Vuoi usarli come punto di partenza per la valutazione all'Ammissione?",
    fieldsSource: {
      hb: ps.hb,
      lac: ps.lac,
      crea: ps.crea,
      bili: ps.bili,
      wbc: ps.wbc,
      plt: ps.plt,
      inr: ps.inr,
      dimero: ps.dimero,
    },
    fieldsTarget: {
      hb: "hb",
      lac: "lac",
      crea: "crea",
      bili: "bili",
      wbc: "wbc",
      plt: "plt",
      inr: "inr",
      dimero: "dimero",
    },
    condition: ps.hb != null && !hasLabTimepoint(pazienteCompleto, "AMMISSIONE"),
  }));

  // 5 — ega_incan_to_preecmo
  suggestions.push(buildSuggestion({
    id: "ega_incan_to_preecmo",
    triggerSection: "ecpr_incan",
    targetSection: "pre_ecls",
    title: "Prima EGA all'incanulamento disponibile",
    message:
      "Hai compilato la prima EGA all'incanulamento ECPR. Vuoi usarla come valutazione PRE-ECMO nel registro ECMO?",
    fieldsSource: {
      ega_ph: arresto.ega_ph,
      ega_pco2: arresto.ega_pco2,
      ega_hco3: arresto.ega_hco3,
      ega_lac: arresto.ega_lac,
      ega_be: arresto.ega_be,
      ega_hb: arresto.ega_hb,
      ega_ht: arresto.ega_ht,
      ega_o2hb: arresto.ega_o2hb,
      first_ega_date: arresto.first_ega_date,
      first_ega_time: arresto.first_ega_time,
    },
    fieldsTarget: {
      ph: "ega_ph",
      pco2: "ega_pco2",
      hco3: "ega_hco3",
      lac: "ega_lac",
      be: "ega_be",
      hb: "ega_hb",
      ht: "ega_ht",
      o2hb: "ega_o2hb",
      ega_date: "first_ega_date",
      ega_time: "first_ega_time",
    },
    condition:
      arresto.ega_ph != null
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && !hasLabTimepoint(pazienteCompleto, "PRE-ECMO"),
  }));

  // 6 — farmaci_rcp_to_support
  suggestions.push(buildSuggestion({
    id: "farmaci_rcp_to_support",
    triggerSection: "arresto",
    targetSection: "ecmo_run",
    title: "Farmaci RCP registrati",
    message:
      "Hai registrato adrenalina e/o amiodarone durante la RCP. Vuoi aggiungerli alla lista dei supporti pre-ECLS?",
    fieldsSource: {
      adrenalina_n: arresto.adrenalina_n,
      amiodarone: arresto.amiodarone,
    },
    fieldsTarget: {},
    condition:
      ((arresto.adrenalina_n ?? 0) > 0 || arresto.amiodarone === true)
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && preSupport.length === 0,
  }));

  // 7 — ingresso_icu_to_ecmo_start
  suggestions.push(buildSuggestion({
    id: "ingresso_icu_to_ecmo_start",
    triggerSection: "anagrafica",
    targetSection: "ecmo_run",
    title: "Data ingresso ICU disponibile",
    message:
      "Questo paziente è eCPR. La data di ingresso in ICU coincide spesso con l'inizio dell'ECMO. Vuoi usarla come start_date del run ECMO?",
    fieldsSource: {
      data_ingresso_icu: paziente.data_ingresso_icu,
      ora_ingresso_icu: paziente.ora_ingresso_icu,
    },
    fieldsTarget: {
      start_date: "data_ingresso_icu",
      start_time: "ora_ingresso_icu",
    },
    condition:
      !isBlankString(paziente.data_ingresso_icu)
      && paziente.ecpr === true
      && (pazienteCompleto.ecmoRuns?.length ?? 0) > 0
      && isBlankString(runDoc.start_date),
  }));

  return suggestions;
}

export function isSuggestionDismissed(suggestionId, patientId) {
  return sessionDismissals.has(dismissalKey(suggestionId, patientId));
}

export function dismissSuggestion(suggestionId, patientId, accepted) {
  sessionDismissals.set(dismissalKey(suggestionId, patientId), accepted ? "accepted" : "rejected");
}

export function getActiveSuggestions(pazienteCompleto, activeSection) {
  const patientId = pazienteCompleto?.paziente?.patient_id ?? pazienteCompleto?.paziente?.id;
  return evaluateSuggestions(pazienteCompleto)
    .filter((s) => s.condition)
    .filter((s) => s.targetSection === activeSection)
    .filter((s) => !patientId || !isSuggestionDismissed(s.id, patientId));
}

export function applySuggestion(suggestionId, pazienteCompleto) {
  const ps = pazienteCompleto?.valutazionePS ?? {};
  const arresto = pazienteCompleto?.arrestoCardiaco ?? {};
  const paziente = pazienteCompleto?.paziente ?? {};

  switch (suggestionId) {
    case "iabp_to_cardiologia": {
      const out = { cath_pre: true };
      const cardio = runCardiologia(pazienteCompleto);
      if (isBlankString(cardio?.ev_precipitante)) {
        out.ev_precipitante = "IABP presente in PS";
      }
      return out;
    }
    case "cacg_to_cardiologia": {
      const src = firstCacgSource(pazienteCompleto);
      return {
        cath_pre: true,
        cath_aim: src?.esito_cacg ?? "",
      };
    }
    case "causa_acc_to_cardiologia":
      return {
        ev_precipitante: ps.causa_acc ?? "",
        ima: ps.stemi === true,
      };
    case "lab_ps_to_ammissione":
      return mapFields(ps, {
        hb: "hb",
        lac: "lac",
        crea: "crea",
        bili: "bili",
        wbc: "wbc",
        plt: "plt",
        inr: "inr",
        dimero: "dimero",
      });
    case "ega_incan_to_preecmo":
      return mapFields(arresto, {
        ph: "ega_ph",
        pco2: "ega_pco2",
        hco3: "ega_hco3",
        lac: "ega_lac",
        be: "ega_be",
        hb: "ega_hb",
        ht: "ega_ht",
        o2hb: "ega_o2hb",
        ega_date: "first_ega_date",
        ega_time: "first_ega_time",
      });
    case "farmaci_rcp_to_support": {
      const writes = [];
      if ((arresto.adrenalina_n ?? 0) > 0) {
        writes.push({ support: "603 Epinephrine" });
      }
      if (arresto.amiodarone === true) {
        writes.push({ support: "620 Amiodarone" });
      }
      return { preEclsSupportWrites: writes };
    }
    case "ingresso_icu_to_ecmo_start":
      return mapFields(paziente, {
        start_date: "data_ingresso_icu",
        start_time: "ora_ingresso_icu",
      });
    default:
      return {};
  }
}
