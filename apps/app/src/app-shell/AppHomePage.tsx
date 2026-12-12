import { LayoutGridIcon } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@repo/ui/components/empty";
import { AppShell } from "./AppShell";

/** Private home placeholder until product pages exist (spec 010 keeps its copy). */
export function AppHomePage() {
  return (
    <AppShell>
      <Empty className="flex-1 rounded-2xl border border-dashed border-border bg-card/40">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="text-primary">
            <LayoutGridIcon aria-hidden="true" />
          </EmptyMedia>
          <h1 className="text-[2.5rem] leading-[1.1] font-medium tracking-[-0.02em]">
            Hello World
          </h1>
          <EmptyDescription className="text-[0.9375rem]">
            This page is a placeholder for protected pages.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </AppShell>
  );
}
