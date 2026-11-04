/**
 * A minimal Figma-styled button, vendored so the template carries no UI dependency. Styling uses Figma's `--figma-color-*` variables (injected by `showUI({ themeColors: true })`), so it tracks the user's light/dark theme automatically.
 *
 * This is intentionally tiny, not a full design system. The `figma-plugin-ui-theming` skill compares the component libraries you could swap it for.
 */

import type { ButtonHTMLAttributes, JSX } from "react";
import "./Button.css";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `brand` = filled accent (primary action); `secondary` = outlined. */
  variant?: "brand" | "secondary";
}

export const Button = ({
  variant = "secondary",
  className,
  ...props
}: ButtonProps): JSX.Element => (
  <button
    className={`fk-button fk-button--${variant}${className ? ` ${className}` : ""}`}
    {...props}
  />
);
