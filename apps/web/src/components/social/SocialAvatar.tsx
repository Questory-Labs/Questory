import { cn } from "@questorylabs/ui";

const SIZES = {
  xs: "h-[34px] w-[34px] text-sm",
  sm: "h-12 w-12 text-base",
  lg: "h-[clamp(64px,9vw,104px)] w-[clamp(64px,9vw,104px)] text-3xl",
  xl: "h-[clamp(84px,10vw,120px)] w-[clamp(84px,10vw,120px)] text-4xl",
} as const;

export const SocialAvatar = ({
  name,
  src,
  size = "sm",
  className,
}: {
  name: string;
  src: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) =>
  src ? (
    <img
      src={src}
      alt=""
      className={cn("flex-none rounded-full object-cover", SIZES[size], className)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "grid flex-none place-items-center rounded-full bg-[linear-gradient(140deg,#3a3a3f,#1b1b1e)] font-medium text-[var(--ink)]",
        SIZES[size],
        className,
      )}
    >
      {(name.trim().charAt(0) || "?").toUpperCase()}
    </span>
  );
