import { type ClassValue, clsx } from "clsx";
import { createTailwindMerge, getDefaultConfig } from "tailwind-merge";

/**
 * tailwind-merge with the theme's own type steps: it knows Tailwind's sizes only, so it read
 * `text-2xs`, `text-ui` and `text-md` as colours and dropped them beside a text colour (`text-muted-foreground`).
 * Built from the default config (as `twMerge` is), with no merge of a second config.
 */
const twMerge = createTailwindMerge(() => {
  const config = getDefaultConfig();
  return { ...config, theme: { ...config.theme, text: [...config.theme.text, "2xs", "ui", "md"] } };
});

/**
 * Merges conditional class names and resolves Tailwind conflicts predictably.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
