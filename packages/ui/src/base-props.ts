import type { StyleXStyles } from "@stylexjs/stylex";

type OmittedBaseProps =
  // Components declare their own styling contracts.
  | "className"
  | "style"
  // Use the Tooltip component, not native browser tooltips.
  | "title"
  // These need a separate component with explicit accessibility behavior.
  | "contentEditable"
  | "dangerouslySetInnerHTML"
  | "suppressContentEditableWarning"
  | "suppressHydrationWarning"
  // Obscure, deprecated, or architecture-owned platform features.
  | "accessKey"
  | "autoFocus"
  | "contextMenu"
  | "nonce"
  | "slot"
  | "radioGroup"
  | "is"
  // Input behavior is opt-in for components that implement it.
  | "autoCapitalize"
  | "enterKeyHint"
  | "spellCheck"
  | "inputMode"
  // Structured-data attributes do not belong on UI primitives.
  | "about"
  | "content"
  | "datatype"
  | "inlist"
  | "prefix"
  | "property"
  | "rel"
  | "resource"
  | "rev"
  | "typeof"
  | "vocab"
  // Browser-specific input and presentation attributes.
  | "autoCorrect"
  | "autoSave"
  | "color"
  | "results"
  | "security"
  | "unselectable"
  // Microdata is content metadata, not UI component state.
  | "itemProp"
  | "itemScope"
  | "itemType"
  | "itemID"
  | "itemRef"
  // Use Base UI primitives instead of the native Popover API directly.
  | "popover"
  | "popoverTargetAction"
  | "popoverTarget"
  // Shadow DOM is not part of the UI package's public surface.
  | "exportparts";

/**
 * Removes the native props that UI components must not take. It keeps the
 * wrapped component's `children` type. A component changes it only when its
 * behavior is different.
 */
export type BaseProps<Props extends object> = Omit<Props, OmittedBaseProps>;

/** Optional root styles. They merge after the component's own styles. */
export interface StyleXProps {
  xstyle?: StyleXStyles;
}
