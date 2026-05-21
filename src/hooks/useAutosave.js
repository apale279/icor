import { useEffect, useRef, useCallback, useState } from "react";

export const SAVE_STATUS = {
  IDLE: "idle",
  DIRTY: "dirty",
  SAVING: "saving",
  SAVED: "saved",
  ERROR: "error",
};

export function useAutosave(data, saveFn, options = {}) {
  const { debounceMs = 3000, enabled = true, resetToken = "" } = options;

  const [status, setStatus] = useState(SAVE_STATUS.IDLE);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const timerRef = useRef(null);
  const latestDataRef = useRef(data);
  const latestSaveFnRef = useRef(saveFn);
  const isFirstRender = useRef(true);
  const statusRef = useRef(SAVE_STATUS.IDLE);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    latestDataRef.current = data;
  }, [data]);

  useEffect(() => {
    latestSaveFnRef.current = saveFn;
  }, [saveFn]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    isFirstRender.current = true;
    setStatus(SAVE_STATUS.IDLE);
    setErrorMessage(null);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [resetToken]);

  const executeSave = useCallback(async () => {
    if (!enabledRef.current) return;

    setStatus(SAVE_STATUS.SAVING);
    setErrorMessage(null);
    try {
      await latestSaveFnRef.current(latestDataRef.current);
      setStatus(SAVE_STATUS.SAVED);
      setLastSavedAt(new Date());
      setTimeout(() => {
        setStatus((current) => (current === SAVE_STATUS.SAVED ? SAVE_STATUS.IDLE : current));
      }, 3000);
    } catch (err) {
      setStatus(SAVE_STATUS.ERROR);
      setErrorMessage(err.message || "Errore di salvataggio");
      throw err;
    }
  }, []);

  const saveNow = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    await executeSave();
  }, [executeSave]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return undefined;
    }

    if (!enabled) return undefined;

    setStatus(SAVE_STATUS.DIRTY);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      executeSave().catch(() => {});
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [data, enabled, debounceMs, executeSave]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (statusRef.current === SAVE_STATUS.DIRTY && enabledRef.current) {
        latestSaveFnRef.current(latestDataRef.current).catch(console.error);
      }
    };
  }, []);

  return { status, lastSavedAt, saveNow, errorMessage };
}
