import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

/** Loads `path` and re-loads whenever it changes. Pass null to skip. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });

  const load = useCallback(
    async (silent = false) => {
      if (!path) return;
      if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const data = await api.get(path);
        setState({ data, error: null, loading: false });
      } catch (error) {
        setState({ data: null, error, loading: false });
      }
    },
    [path],
  );

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: () => load(true), setData: (data) => setState((s) => ({ ...s, data })) };
}
