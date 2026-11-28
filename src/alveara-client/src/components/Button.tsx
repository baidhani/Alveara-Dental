import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import type { LinkProps } from "react-router-dom";
import "./Button.css";

export type ButtonVariant = "primary" | "secondary" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** ALV-N027 (F-075): the action this button started is running. The button is disabled, announced as busy and shows a small spinner (still, when the
   *  user prefers reduced motion) before its label, so a second press cannot start it twice and the wait is visible. */
  busy?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", className, busy = false, disabled, children, ...rest }, ref) => {
    const classes = ["alv-button", `alv-button--${variant}`, busy ? "alv-button--busy" : null, className].filter(Boolean).join(" ");
    return (
      <button ref={ref} className={classes} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
        {busy && <span className="alv-button__spinner" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
}

/**
 * A navigation action styled like Button, rendered as a single <a> element
 * (react-router's Link) rather than nesting a <button> inside a link —
 * nested interactive elements are invalid HTML and confuse keyboard/screen
 * reader navigation (found in ALV-N001 R01 review, N001-R01 notes).
 */
export function ButtonLink({ variant = "secondary", className, ...rest }: ButtonLinkProps) {
  const classes = ["alv-button", `alv-button--${variant}`, className].filter(Boolean).join(" ");
  return <Link className={classes} {...rest} />;
}
