export const OSPEDALE_REF = {
  name: "IRCCS San Gerardo - Monza",
  lat: 45.5969,
  lng: 9.2719,
  address: "Via Pergolesi 33, 20900 Monza MB",
};

export async function calcolaDistanza(indirizzo) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey?.trim()) {
    return { minuti: null, testo: "", trovato: false };
  }
  if (!indirizzo?.trim()) {
    return { minuti: null, testo: "", trovato: false };
  }

  try {
    const params = new URLSearchParams({
      origins: `${OSPEDALE_REF.lat},${OSPEDALE_REF.lng}`,
      destinations: indirizzo.trim(),
      mode: "driving",
      language: "it",
      units: "metric",
      key: apiKey.trim(),
    });
    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?${params}`;
    const res = await fetch(url);
    const json = await res.json();

    if (json.status !== "OK") {
      console.error("calcolaDistanza:", json.status, json.error_message);
      return { minuti: null, testo: "", trovato: false };
    }

    const element = json.rows?.[0]?.elements?.[0];
    if (!element || element.status !== "OK") {
      return { minuti: null, testo: "", trovato: false };
    }

    const sec = element.duration?.value;
    if (sec == null) {
      return { minuti: null, testo: "", trovato: false };
    }

    const minuti = Math.round(sec / 60);
    const testo = element.duration?.text || `${minuti} min`;
    return { minuti, testo, trovato: true };
  } catch (error) {
    console.error("calcolaDistanza:", error.message);
    return { minuti: null, testo: "", trovato: false };
  }
}
