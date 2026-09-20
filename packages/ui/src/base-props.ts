import type { StyleXStyles } from "@stylexjs/stylex";

type OmittedBaseProps =
  // Composition is opt-in so each component owns its children contract.
  | "children"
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
 * Native props shared by UI components.
 *
 * Components opt into omitted attributes when they own the associated behavior.
 */
export type BaseProps<Props extends object> = Omit<Props, OmittedBaseProps>;

/** Base props for components that deliberately accept composed content. */
export type BasePropsWithChildren<Props extends object> = BaseProps<Props> &
  Pick<Props, Extract<keyof Props, "children">>;

/**
 * Native props for a component that deliberately exposes root StyleX
 * composition. `xstyle` must be merged after local component styles.
 */
export type StyleXProps<Props extends object> = BaseProps<Props> & {
  xstyle?: StyleXStyles;
};
