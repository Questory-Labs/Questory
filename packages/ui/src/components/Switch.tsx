import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../cn";

export const switchVariants = cva(
  "relative flex-none rounded-full border p-0 transition-[background-color,border-color] duration-500 disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      on: {
        true: "border-[var(--ok)]/50 bg-[var(--ok)]/20",
        false: "border-white/[0.12] bg-white/[0.06]",
      },
      size: {
        sm: "h-[26px] w-[46px]",
        md: "h-[30px] w-[52px]",
      },
    },
    defaultVariants: { on: false, size: "md" },
  },
);

export const switchKnobVariants = cva(
  "absolute top-[3px] left-[3px] rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.5)] transition-transform duration-500 ease-[cubic-bezier(.34,1.4,.64,1)]",
  {
    variants: {
      on: { true: "bg-[var(--ink)]", false: "bg-[var(--muted)]" },
      size: { sm: "h-[18px] w-[18px]", md: "h-[22px] w-[22px]" },
    },
    compoundVariants: [
      { on: true, size: "sm", class: "translate-x-[20px]" },
      { on: true, size: "md", class: "translate-x-[22px]" },
    ],
    defaultVariants: { on: false, size: "md" },
  },
);

export type SwitchSize = NonNullable<VariantProps<typeof switchVariants>["size"]>;

export type SwitchProps = {
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
  size?: SwitchSize;
  className?: string;
} & (
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never }
);

export const Switch = ({ on, onToggle, size, className, ...props }: SwitchProps) => (
  <button
    {...props}
    type="button"
    role="switch"
    aria-checked={on}
    onClick={onToggle}
    className={cn(switchVariants({ on, size }), className)}
  >
    <span aria-hidden="true" className={switchKnobVariants({ on, size })} />
  </button>
);
