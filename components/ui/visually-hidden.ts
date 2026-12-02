import type { CSSProperties } from "react";

export const clippedLabel = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clipPath: "inset(50%)",
} satisfies CSSProperties;

export const visuallyHidden: CSSProperties = {
  ...clippedLabel,
  padding: 0,
  margin: -1,
  whiteSpace: "nowrap",
  borderWidth: 0,
};
