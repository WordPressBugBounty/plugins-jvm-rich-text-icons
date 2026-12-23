/**
 * Flip and rotate classes, including a trailing space. Keep in sync with
 * get_transform_classes() in src/init.php, which explains why these are classes.
 */
function getTransformClasses({ flipHorizontal, flipVertical, rotation }) {
  const degrees = (((rotation || 0) % 360) + 360) % 360;
  return (
    (flipHorizontal ? "is-flip-horizontal " : "") +
    (flipVertical ? "is-flip-vertical " : "") +
    ([90, 180, 270].includes(degrees) ? `is-rotated-${degrees} ` : "")
  );
}

/**
 * The icon of the Single icon block, used by both edit() and save().
 *
 * The output for blocks that don't use a label, flip or rotation must stay
 * exactly the same, otherwise existing blocks become invalid.
 */
export default function getIconElement(attributes) {
  const { icon, fontSize, iconColor, url } = attributes;
  const label = (attributes.ariaLabel || "").trim();
  const style = { fontSize: fontSize + "px" };
  if (iconColor) {
    style.color = iconColor;
  }

  // In a link the label belongs to the link and the icon itself is decorative.
  const a11yProps =
    label && !url
      ? { role: "img", "aria-label": label }
      : { "aria-hidden": "true" };

  return (
    <i
      className={
        jvm_richtext_icon_settings.base_class +
        " " +
        getTransformClasses(attributes) +
        icon
      }
      {...a11yProps}
      style={style}
    >
      {"\u200B"}
    </i>
  );
}
