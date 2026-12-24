import { createBlock } from "@wordpress/blocks";
import { addFilter } from "@wordpress/hooks";

const NATIVE_BLOCK = "core/icon";
const DEFAULT_SIZE = 32;

// Icon name => width in em. Empty if the native Icon block can't be used.
const nativeIcons = jvm_richtext_icon_settings.native_icons || {};
const prefix = jvm_richtext_icon_settings.native_collection + "/";

// "fas fa-phone" is called "fas-phone" there. Uploaded icons have the same name.
const toNativeName = (icon) => icon.replace(" fa-", "-");
const iconsByNativeName = Object.fromEntries(
  Object.keys(nativeIcons).map((icon) => [toNativeName(icon), icon]),
);
/** Make an icon that was just uploaded available for conversion. */
export function addNativeIcon(name, width) {
  nativeIcons[name] = width;
  iconsByNativeName[toNativeName(name)] = name;
}

const getIconByNativeName = (name) =>
  name?.startsWith(prefix) &&
  Object.prototype.hasOwnProperty.call(
    iconsByNativeName,
    name.slice(prefix.length),
  )
    ? iconsByNativeName[name.slice(prefix.length)]
    : undefined;

const isNativeIcon = (name) =>
  Object.prototype.hasOwnProperty.call(nativeIcons, name);

const px = (value) => {
  const match = /^(\d*\.?\d+)px$/.exec(value ?? "");
  return match ? parseFloat(match[1]) : 0;
};

/**
 * Horizontal padding and border in px. The native block puts these on the
 * icon itself and includes them in its width; this block has them around it.
 */
function getExtraWidth(style) {
  const padding = style?.spacing?.padding;
  const border = style?.border;
  return (
    px(padding?.left) +
    px(padding?.right) +
    px(border?.width ?? border?.left?.width) +
    px(border?.width ?? border?.right?.width)
  );
}

/** Remove undefined values and empty objects. */
function clean(object) {
  const entries = Object.entries(object).filter(
    ([, value]) =>
      value !== undefined &&
      !(value && value.constructor === Object && !Object.keys(value).length),
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

// Attributes that are the same in both blocks.
const getShared = (attributes) => ({
  ariaLabel: attributes.ariaLabel,
  flipHorizontal: attributes.flipHorizontal,
  flipVertical: attributes.flipVertical,
  rotation: attributes.rotation,
  textColor: attributes.textColor,
  backgroundColor: attributes.backgroundColor,
  borderColor: attributes.borderColor,
  className: attributes.className,
});

export function toNativeAttributes(attributes) {
  const { icon, iconColor, style = {} } = attributes;
  const { typography, ...otherStyle } = style;
  const textAlign = typography?.textAlign;
  const size = attributes.fontSize ?? DEFAULT_SIZE;
  const width =
    Math.round(size * nativeIcons[icon] * 100) / 100 + getExtraWidth(style);

  return clean({
    ...getShared(attributes),
    icon: prefix + toNativeName(icon),
    align: ["center", "right"].includes(textAlign) ? textAlign : undefined,
    // iconColor wins from the text color, as it does in this block.
    textColor: iconColor ? undefined : attributes.textColor,
    style: clean({
      ...otherStyle,
      color: clean({
        ...otherStyle.color,
        text: iconColor || otherStyle.color?.text,
      }),
      dimensions: { ...otherStyle.dimensions, width: width + "px" },
    }),
  });
}

export function fromNativeAttributes(attributes) {
  const icon = getIconByNativeName(attributes.icon);
  const { dimensions = {}, ...otherStyle } = attributes.style || {};
  const { width, ...otherDimensions } = dimensions;
  const iconWidth = px(width) - getExtraWidth(attributes.style);

  return clean({
    ...getShared(attributes),
    icon,
    fontSize:
      iconWidth > 0 ? Math.round(iconWidth / nativeIcons[icon]) : DEFAULT_SIZE,
    style: clean({
      ...otherStyle,
      dimensions: clean(otherDimensions),
      typography: attributes.align
        ? { textAlign: attributes.align }
        : undefined,
    }),
  });
}

// After a conversion WordPress copies the colors of the old block to the new
// one, including the text color that the icon color replaces. Priority 20: later
// than WordPress itself.
addFilter(
  "blocks.switchToBlockType.transformedBlock",
  "jvm/single-icon/icon-color",
  (block, sourceBlocks, index, results) => {
    const source = sourceBlocks[results.length > 1 ? index : 0];
    const iconColor = source?.attributes.iconColor;
    if (
      block.name !== NATIVE_BLOCK ||
      source?.name !== "jvm/single-icon" ||
      !iconColor
    ) {
      return block;
    }
    const { textColor, ...attributes } = block.attributes;
    const { style } = attributes;
    return {
      ...block,
      attributes: {
        ...attributes,
        style: { ...style, color: { ...style?.color, text: iconColor } },
      },
    };
  },
  20,
);

// Only offered when nothing essential gets lost: the native block has no link
// and only knows the icons of the selected set.
const transforms =
  Object.keys(nativeIcons).length || jvm_richtext_icon_settings.can_upload
  ? {
      to: [
        {
          type: "block",
          blocks: [NATIVE_BLOCK],
          isMatch: ({ icon, url }) => !url && isNativeIcon(icon),
          transform: (attributes) =>
            createBlock(NATIVE_BLOCK, toNativeAttributes(attributes)),
        },
      ],
      from: [
        {
          type: "block",
          blocks: [NATIVE_BLOCK],
          isMatch: ({ icon }) => !!getIconByNativeName(icon),
          transform: (attributes) =>
            createBlock("jvm/single-icon", fromNativeAttributes(attributes)),
        },
      ],
    }
  : undefined;

export default transforms;
