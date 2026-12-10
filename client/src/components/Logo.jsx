export function ScopeMark({ className }) {
  return (
      <svg className={className} width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <circle cx="13" cy="13" r="9" stroke="currentColor" strokeWidth="2" />
        <path d="M13 1v8M13 17v8M1 13h8M17 13h8" stroke="currentColor" strokeWidth="2" />
        <circle cx="13" cy="13" r="2" fill="var(--accent)" />
      </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo">
      <ScopeMark />
      Scope
    </span>
  );
}
