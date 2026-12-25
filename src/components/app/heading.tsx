import type { ReactNode } from "react";

/** The page heading. It takes focus when the screen changes. */
export function Heading({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap sm:min-h-11 items-end gap-x-6 gap-y-3">
      <h1 tabIndex={-1} className="display min-w-0 flex-1 basis-72 text-3xl text-balance outline-none">
        {children}
      </h1>
      {actions}
    </header>
  );
}
