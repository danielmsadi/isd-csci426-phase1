import { useSearchParams } from "react-router-dom";

/** Open/closed state of a page's main dialog, kept in the address as ?new=1 so other pages can link straight to it. */
export function useDialogParam() {
  const [params, setParams] = useSearchParams();
  const setOpen = (open) => {
    const next = new URLSearchParams(params);
    if (open) next.set("new", "1");
    else next.delete("new");
    setParams(next, { replace: true });
  };
  return [params.has("new"), setOpen];
}
