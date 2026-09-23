import type { StyleXStyles } from "@stylexjs/stylex";

type OmittedBaseProps =
  // Components declare their own styling contracts.
  | "className"
  | "style"
  // Use the Tooltip component rather than browser-native tooltips.
  | "title"
  // These need a dedicated component with explicit accessibility behavior.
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
 * Shared native-prop restrictions. Preserve the wrapped component's children
 * contract; components override it only when their behavior differs.
 */
export type BaseProps<Props extends object> = Omit<Props, OmittedBaseProps>;

/** Optional root styling, merged after the component's local styles. */
export interface StyleXProps {
  xstyle?: StyleXStyles;
}
