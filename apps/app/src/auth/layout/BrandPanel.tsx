import { Wordmark } from "../../components/Wordmark";

const EXPERTS = [
  {
    monogram: "CEO",
    name: "CEO Expert",
    focus: "Business strategy, performance and executive analysis.",
  },
  {
    monogram: "CMO",
    name: "CMO Expert",
    focus: "Marketing strategy, growth and campaign analysis.",
  },
  {
    monogram: "CTO",
    name: "CTO Expert",
    focus: "Technology strategy, architecture and engineering analysis.",
  },
] as const;

/** Product context shown beside the auth forms on large screens. */
export function BrandPanel() {
  return (
    <aside
      aria-label="About Expert Studio"
      className="relative hidden overflow-hidden border-r border-border bg-panel lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-16"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-40 size-[38rem] rounded-full bg-[radial-gradient(closest-side,rgb(93_179_166/0.22),transparent)]"
      />

      <Wordmark />

      <div className="relative flex max-w-[34rem] flex-col gap-12 animate-in duration-500 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
        <div className="flex flex-col gap-5">
          <p className="font-heading text-[3.5rem] leading-[1.02] font-normal tracking-[-0.03em] text-balance xl:text-[4rem]">
            Senior judgment, on call.
          </p>
          <p className="max-w-[28rem] text-base leading-relaxed text-muted-foreground">
            Hand a question to an AI expert that thinks like a member of your
            leadership team and works from your company&rsquo;s own data.
          </p>
        </div>

        <ul className="flex flex-col border-t border-border">
          {EXPERTS.map((expert) => (
            <li
              key={expert.name}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-4 border-b border-border py-5"
            >
              <span
                aria-hidden="true"
                className="font-heading text-2xl tracking-[-0.02em] text-primary"
              >
                {expert.monogram}
              </span>
              <div className="flex flex-col gap-1">
                <span className="text-[0.9375rem] font-medium">
                  {expert.name}
                </span>
                <span className="text-sm text-muted-foreground">
                  {expert.focus}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-sm text-muted-foreground">
        Built for leadership teams.
      </p>
    </aside>
  );
}
