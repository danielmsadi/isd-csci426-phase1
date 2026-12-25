import { useEffect, useState } from "react";

/** Text of a search box, and the same text a moment after typing stops (the one to send to the API). */
export function useSearch() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 250);
    return () => clearTimeout(t);
  }, [text]);
  return { text, setText, query };
}
