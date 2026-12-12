import type { ReactNode } from "react";
import { BrandPanel } from "./BrandPanel";
import { Wordmark } from "../../components/Wordmark";

interface AuthLayoutProps {
  children: ReactNode;
}

/**
 * Split layout for every public /auth/* page: brand panel on large screens,
 * compact wordmark header on small ones. The page owns the only <h1>.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <BrandPanel />

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center border-b border-border px-6 py-5 lg:hidden">
          <Wordmark />
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
          <div className="w-full max-w-[26rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}

interface AuthHeadingProps {
  title: string;
  description?: string;
}

/** Page title block shared by the auth pages. */
export function AuthHeading({ title, description }: AuthHeadingProps) {
  return (
    <div className="mb-8 flex flex-col gap-2">
      <h1 className="text-[2.25rem] leading-[1.1] font-medium tracking-[-0.02em]">
        {title}
      </h1>
      {description !== undefined && (
        <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}
