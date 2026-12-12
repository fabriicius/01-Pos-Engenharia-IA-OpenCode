import { BRAND_NAME } from "../brand";

/** Brand wordmark: a teal keyline mark and the product name in Fraunces. */
export function Wordmark() {
  return (
    <span className="relative inline-flex items-center gap-2.5">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-6 text-primary"
        fill="none"
      >
        <rect
          x="2.75"
          y="2.75"
          width="18.5"
          height="18.5"
          rx="5"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M8 8.5h8M8 12h5.5M8 15.5h8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span
        translate="no"
        className="font-heading text-xl font-medium tracking-[-0.02em]"
      >
        {BRAND_NAME}
      </span>
    </span>
  );
}
