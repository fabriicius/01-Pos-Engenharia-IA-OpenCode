import type { ReactNode } from "react";
import { Wordmark } from "../components/Wordmark";

interface AppShellProps {
  children: ReactNode;
}

/** Frame for private /app/* pages: slim brand header and a content area. */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-10">
        {children}
      </main>
    </div>
  );
}
