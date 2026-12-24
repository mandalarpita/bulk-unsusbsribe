import type { ReactNode } from "react";

/** The page heading. It takes focus when the screen changes. */
export function Heading({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex min-h-11 flex-wrap items-center gap-3">
      <h1 tabIndex={-1} className="min-w-0 flex-1 text-3xl font-semibold text-balance outline-none">
        {children}
      </h1>
      {actions}
    </header>
  );
}
