import { Search } from "lucide-react";

export default function SearchBox({ value, onChange, placeholder, label = placeholder }) {
  return (
    <div className="search grow">
      <Search size={17} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />
    </div>
  );
}
