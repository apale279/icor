# FIELD_DEFAULTS — Configurazione campi per estrazione AI

Fonte programmatica: `src/schema/field-defaults.js` (`getBuiltinFieldDefaults()`).

Ogni campo è indicizzato come `{COLLECTION}_{fieldKey}` (es. `VALUTAZIONI_LAB_lac`).

## Struttura `fieldConfig`

| Campo | Tipo | Descrizione |
|-------|------|-------------|
| `ai_description` | string | Descrizione per Gemini (max ~150 char in generazione auto) |
| `default_value` | any | Valore predefinito UI |
| `allowed_values` | string[] | Valori ammessi per select |
| `range_min` | number \| null | Range tipico min (numerici) |
| `range_max` | number \| null | Range tipico max (numerici) |
| `user_modified` | boolean | Se true, "Genera descrizioni" non sovrascrive |
| `show_to_ai` | boolean | Se false, campo escluso dall'estrazione |

## Path Firestore

Documento unico: `/settings/field_config` — campo `configs` (mappa).

## Collezioni

PAZIENTE, ANAMNESI, ARRESTO_CARDIACO, VALUTAZIONE_PS, VALUTAZIONI_LAB, VALUTAZIONI_VENT, VALUTAZIONI_NEURO, OUTCOME, ECMO_RUN, e sub-collezioni ECMO.
