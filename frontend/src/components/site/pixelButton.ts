import { cva } from "class-variance-authority";

/**
 * Buttons for every call to action: chunky pixel blocks at night, softened in the daylight
 * carriage. Edge colour and corner radius come from the surrounding colour scope.
 */
export const pixelButton = cva(
  "inline-flex items-center justify-center gap-2 rounded-(--btn-radius) font-pixel text-base tracking-wide transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "border-2 border-(color:--btn-edge) bg-primary px-6 py-3 text-primary-foreground shadow-[4px_4px_0_0_var(--btn-edge)] hover:shadow-[6px_6px_0_0_var(--btn-edge)]",
        ghost: "glass px-6 py-3 text-foreground hover:text-link",
        cyan: "border-2 border-(color:--btn-edge) bg-accent px-5 py-2.5 text-accent-foreground shadow-[4px_4px_0_0_var(--btn-edge)]",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);
