import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "inverse" | "cobalt";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-captcha disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.99]";

const variants: Record<Variant, string> = {
  primary:
    "bg-ink-950 text-white hover:bg-ink-800 shadow-2xs dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white",
  cobalt: "bg-captcha text-white hover:bg-captcha-strong shadow-2xs",
  secondary:
    "border border-ink-900/12 bg-white text-ink-900 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
  ghost:
    "text-ink-700 hover:bg-ink-900/5 dark:text-zinc-300 dark:hover:bg-white/10",
  inverse: "bg-white text-ink-950 hover:bg-ink-100",
};

const sizes: Record<Size, string> = {
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-sm sm:h-12 sm:text-base",
};

type StyleProps = { variant?: Variant; size?: Size; className?: string };

const classes = ({ variant = "primary", size = "md", className = "" }: StyleProps) =>
  `${base} ${variants[variant]} ${sizes[size]} ${className}`;

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & StyleProps) {
  return <button type={type} className={classes({ variant, size, className })} {...props} />;
}

export function LinkButton({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={classes({ variant, size, className })} {...props} />;
}
