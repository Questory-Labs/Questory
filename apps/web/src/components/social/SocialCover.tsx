import { cn, DotCover } from "@questorylabs/ui";

const SIZES = {
  sm: "h-[50px] w-10 rounded-[9px]",
  md: "h-[60px] w-12 rounded-[10px]",
  lg: "h-[76px] w-[60px] rounded-xl",
  xl: "h-[76px] w-[60px] rounded-[14px] md:h-[106px] md:w-[84px]",
  fill: "aspect-[4/5] w-full rounded-[14px]",
} as const;

export const SocialCover = ({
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
      className={cn("block flex-none bg-[var(--bg-3)] object-cover", SIZES[size], className)}
    />
  ) : (
    <DotCover seed={name} className={cn("flex-none", SIZES[size], className)} />
  );
