import type { ReactNode } from "react";

/** The page heading. It takes focus when the screen changes. */
export function Heading({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex min-h-11 flex-wrap items-end gap-x-6 gap-y-3">
      <h1 tabIndex={-1} className="display min-w-0 flex-1 basis-72 text-5xl text-balance outline-none sm:text-6xl">
        {children}
      </h1>
      {actions}
    </header>
  );
}
