import { Link } from "react-router-dom";

export default function Logo({ to = "/", light = false, subtitle = "Lebanese International University" }) {
  return (
    <Link to={to} className={`logo ${light ? "logo-light" : ""}`} aria-label="LIU home">
      <svg viewBox="0 0 40 44" width="34" height="38" aria-hidden>
        <path d="M20 2 37 9v12c0 11-7.3 18.3-17 21C10.3 39.3 3 32 3 21V9Z" fill="currentColor" />
        <path d="M20 2 37 9v12c0 11-7.3 18.3-17 21C10.3 39.3 3 32 3 21V9Z" fill="none" stroke="var(--gold)" strokeWidth="2.4" />
        <path d="M13 21h14M20 14v14" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span>
        <strong>LIU</strong>
        <small>{subtitle}</small>
      </span>
    </Link>
  );
}
