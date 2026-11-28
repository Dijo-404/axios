import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { buttonClass, cx, type ButtonSize, type ButtonVariant } from "./styles";

type StyleProps = { variant?: ButtonVariant; size?: ButtonSize; className?: string; children: ReactNode };
type AsButton = StyleProps & Omit<ComponentPropsWithoutRef<"button">, "className" | "children"> & { href?: undefined };
type AsLink = StyleProps & Omit<ComponentPropsWithoutRef<typeof Link>, "className" | "children">;

/** Pill button (primary = ink pill, arrow = ink pill + coral arrow circle, secondary = surface + hairline, ghost). Pass `href` to render a next/link instead of a <button type="button">. */
export function Button(props: AsButton | AsLink) {
  if (props.href !== undefined) {
    const { variant, size, className, children, ...link } = props as AsLink;
    return (
      <Link {...link} className={buttonClass({ variant, size, className })}>
        <Label variant={variant} size={size}>
          {children}
        </Label>
      </Link>
    );
  }
  const { variant, size, className, children, ...button } = props as AsButton;
  return (
    <button type="button" {...button} className={buttonClass({ variant, size, className })}>
      <Label variant={variant} size={size}>
        {children}
      </Label>
    </button>
  );
}

function Label({ variant, size = "md", children }: { variant?: ButtonVariant; size?: ButtonSize; children: ReactNode }) {
  if (variant !== "arrow") return children;
  return (
    <>
      <span>{children}</span>
      <ArrowCircle size={size} />
    </>
  );
}

const CIRCLE: Record<ButtonSize, string> = { sm: "size-6", md: "size-8", lg: "size-9" };

/** Coral circle with an ink north-east arrow (7.6:1); turns to point right on hover. Decorative: the label carries the meaning. */
export function ArrowCircle({ size = "md", className }: { size?: ButtonSize; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "grid place-items-center rounded-full bg-coral text-ink transition-transform duration-300 ease-out-expo group-hover:rotate-45 motion-reduce:transition-none",
        CIRCLE[size],
        className,
      )}
    >
      <svg viewBox="0 0 16 16" className="size-[55%]" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="M4.5 11.5 11.5 4.5M5.5 4.5h6v6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
