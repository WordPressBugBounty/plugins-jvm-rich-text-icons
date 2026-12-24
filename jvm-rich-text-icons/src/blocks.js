import { __, _x } from "@wordpress/i18n";
import { registerFormatType } from "@wordpress/rich-text";
import { Fragment, useEffect, useRef, useState } from "@wordpress/element";
import { registerBlockType } from "@wordpress/blocks";
import {
  InspectorControls,
  BlockControls,
  useBlockProps,
  useSettings,
  useBlockEditingMode,
  __experimentalLinkControl as LinkControl,
} from "@wordpress/block-editor";
import {
  PanelBody,
  RangeControl,
  ToolbarButton,
  ToolbarGroup,
  Popover,
  ColorPalette,
  BaseControl,
  Notice,
  TextControl,
} from "@wordpress/components";

import domReady from "@wordpress/dom-ready";

import IconMap from "./controls";
import IconPicker from "./icon-picker";
import PatternOverridesControl from "./pattern-overrides-control";
import getIconElement from "./icon-element";
import transforms from "./transforms";
import metadata from "./block.json";

/**
 * Toolbar icons, identical to those of WordPress 7.2 so that this block matches
 * the native Icon block.
 */
const toolbarIcon = (paths) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width="24"
    height="24"
    style={{ fill: "none" }}
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden="true"
    focusable="false"
  >
    {paths}
  </svg>
);
const flipHorizontalIcon = toolbarIcon(
  <path d="M9 19.25H6C5.30964 19.25 4.75 18.6904 4.75 18V6C4.75 5.30964 5.30964 4.75 6 4.75H9M15 4.75L16.5 4.75M15 19.25H16.5M12 22V2M19.25 16.5V14.5M19.25 13V11M19.25 9.5V7.5M18 4.75C18.6904 4.75 19.25 5.30964 19.25 6M18 19.25C18.6904 19.25 19.25 18.6904 19.25 18" />,
);
const flipVerticalIcon = toolbarIcon(
  <path d="M4.75 9L4.75 6C4.75 5.30964 5.30964 4.75 6 4.75L18 4.75C18.6904 4.75 19.25 5.30964 19.25 6L19.25 9M19.25 15L19.25 16.5M4.75 15L4.75 16.5M2 12L22 12M7.5 19.25L9.5 19.25M11 19.25L13 19.25M14.5 19.25L16.5 19.25M19.25 18C19.25 18.6904 18.6904 19.25 18 19.25M4.75 18C4.75 18.6904 5.30964 19.25 6 19.25" />,
);
const rotateRightIcon = toolbarIcon(
  <>
    <path d="M12 19.25C7.99593 19.25 4.75 16.0041 4.75 12C4.75 7.99594 7.99593 4.75 12 4.75L14 4.75M12 2L14 4.75L12 7.5" />
    <path d="M9.22553 18.6981C12.9248 20.2304 17.1658 18.4737 18.6981 14.7745C19.7261 12.2927 19.2738 9.56712 17.7477 7.57918" strokeLinejoin="round" />
  </>,
);
const colorIcon = toolbarIcon(
  <path d="M17.25 14C17.25 16.8995 14.8995 19.25 12 19.25C9.10051 19.25 6.75 16.8995 6.75 14C6.75 11.1005 10 7.37 12 5.12C14 7.37 17.25 11.1005 17.25 14Z" />,
);
const linkIcon = toolbarIcon(
  <path d="M9.5 12L14.5 12M10 7.75H8.25C5.90279 7.75 4 9.65279 4 12C4 14.3472 5.90279 16.25 8.25 16.25H10M14 16.25H15.75C18.0972 16.25 20 14.3472 20 12C20 9.65279 18.0972 7.75 15.75 7.75L14 7.75" />,
);
const linkOffIcon = toolbarIcon(
  <path d="M9.5 12H12.5M10 7.75H8.25C5.90279 7.75 4 9.65279 4 12C4 14.3472 5.90279 16.25 8.25 16.25H10.2333M14 16.25H15.75C18.0972 16.25 20 14.3472 20 12C20 9.65279 18.0972 7.75 15.75 7.75H14.7667M8.5 19.5L16.5 4.5" strokeLinejoin="round" />,
);

/**
 * Block constants
 */
const name = "jvm/insert-icons";

export const icon = {
  name,
  title: __("Insert Icon", "jvm-rich-text-icons"),
  tagName: "i",
  className: null,
  edit({ isOpen, value, onChange, activeAttributes }) {
    return (
      <Fragment>
        <IconMap
          name={name}
          isOpen={isOpen}
          value={value}
          onChange={onChange}
          activeAttributes={activeAttributes}
        />
      </Fragment>
    );
  },
};

// Register the icon button
domReady(function () {
  [icon].forEach(({ name, ...settings }) => {
    if (name) {
      registerFormatType(name, settings);
    }
  });
});

registerBlockType(metadata.name, {
  ...metadata,
  // The texts in block.json are plain English here and would replace the
  // translated ones WordPress passes along from the server.
  title: _x("Single icon", "block title", "jvm-rich-text-icons"),
  keywords: [
    _x("Icon", "block keyword", "jvm-rich-text-icons"),
    _x("Symbol", "block keyword", "jvm-rich-text-icons"),
    _x("Pictogram", "block keyword", "jvm-rich-text-icons"),
  ],
  transforms,

  edit: (props) => {
    let icons = jvm_richtext_icon_settings.iconset;
    let selectectValue = "";
    let currentFontSize = 32;
    let classPrefix = jvm_richtext_icon_settings.base_class;

    // Get the current or first icon
    if (props.attributes.icon !== undefined) {
      selectectValue = props.attributes.icon;
    } else {
      if (icons[0] !== undefined) {
        selectectValue = icons[0];
      }
    }

    // Get current font size
    if (props.attributes.fontSize !== undefined) {
      currentFontSize = props.attributes.fontSize;
    }

    // Initialize missing defaults once on insert. This must not run on every
    // render: when "icon" is bound via Pattern Overrides, setAttributes()
    // writes straight to the override store with no "value unchanged" check,
    // so calling it unconditionally during render causes an infinite update
    // loop (and a frozen editor) for any block placed inside a synced pattern.
    useEffect(() => {
      const defaults = {};
      if (props.attributes.icon === undefined) {
        defaults.icon = selectectValue;
      }
      if (props.attributes.fontSize === undefined) {
        defaults.fontSize = currentFontSize;
      }
      if (Object.keys(defaults).length > 0) {
        props.setAttributes(defaults);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const blockRef = useRef();
    const blockProps = useBlockProps({ ref: blockRef });
    const [isLinkPickerOpen, setIsLinkPickerOpen] = useState(false);
    const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
    const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
    const [isLabelOpen, setIsLabelOpen] = useState(false);
    const isContentOnly = useBlockEditingMode() === "contentOnly";

    const { url, linkTarget, rel, iconColor, ariaLabel } = props.attributes;
    const { flipHorizontal, flipVertical, rotation } = props.attributes;
    const [colorPalette] = useSettings("color.palette");
    const hasLink = !!url;
    const opensInNewTab = linkTarget === "_blank";

    function onToggleOpenInNewTab(value) {
      const newTarget = value ? "_blank" : undefined;
      const newRel = value ? "noreferrer noopener" : undefined;
      props.setAttributes({ linkTarget: newTarget, rel: newRel });
    }

    const iconElement = getIconElement(props.attributes);

    const labelTextControl = (
      <TextControl
        __next40pxDefaultSize
        __nextHasNoMarginBottom
        label={__("Label", "jvm-rich-text-icons")}
        help={
          hasLink
            ? __("Describe where the link goes.", "jvm-rich-text-icons")
            : __(
                "Briefly describe the icon to help screen reader users. Leave blank for decorative icons.",
                "jvm-rich-text-icons",
              )
        }
        value={ariaLabel || ""}
        onChange={(value) =>
          props.setAttributes({ ariaLabel: value || undefined })
        }
      />
    );

    // The icon in a link is hidden from screen readers, so without a label the
    // link has no name.
    const labelControl = (
      <>
        {hasLink && !ariaLabel?.trim() && (
          <Notice
            status="warning"
            isDismissible={false}
            politeness="polite"
            className="jvm-richtext-icon-label-notice"
          >
            {__(
              "This link has no name for screen readers. Enter a label that describes where the link goes.",
              "jvm-rich-text-icons",
            )}
          </Notice>
        )}
        {labelTextControl}
      </>
    );

    return (
      <>
        {/* Same order as the native Icon block: flip and rotate first, Replace and
            Label last. Color and link, which that block lacks, sit in between. */}
        {!isContentOnly && (
          <BlockControls group="block">
            <ToolbarButton
              icon={flipHorizontalIcon}
              label={__("Flip horizontal", "jvm-rich-text-icons")}
              onClick={() =>
                props.setAttributes({ flipHorizontal: !flipHorizontal })
              }
              isActive={!!flipHorizontal}
            />
            <ToolbarButton
              icon={flipVerticalIcon}
              label={__("Flip vertical", "jvm-rich-text-icons")}
              onClick={() =>
                props.setAttributes({ flipVertical: !flipVertical })
              }
              isActive={!!flipVertical}
            />
            <ToolbarButton
              icon={rotateRightIcon}
              label={__("Rotate", "jvm-rich-text-icons")}
              onClick={() =>
                props.setAttributes({ rotation: ((rotation || 0) + 90) % 360 })
              }
            />
          </BlockControls>
        )}
        <BlockControls>
          {/* Icon and color also need a toolbar entry point, not just the Inspector
              sidebar: when this block is placed inside a synced pattern instance,
              WordPress redirects the Inspector to the pattern's own overview, so the
              sidebar "Icon" panel is unreachable there. The toolbar is not redirected,
              so this is the only way to actually use overrides on a placed instance. */}
          <ToolbarGroup>
            <ToolbarButton
              icon={colorIcon}
              label={__("Icon color", "jvm-rich-text-icons")}
              onClick={() => setIsColorPickerOpen((open) => !open)}
              isActive={isColorPickerOpen}
            />
            <ToolbarButton
              icon={hasLink ? linkOffIcon : linkIcon}
              label={
                hasLink
                  ? __("Remove link", "jvm-rich-text-icons")
                  : __("Add link", "jvm-rich-text-icons")
              }
              onClick={() => {
                if (hasLink) {
                  props.setAttributes({
                    url: undefined,
                    linkTarget: undefined,
                    rel: undefined,
                  });
                  setIsLinkPickerOpen(false);
                } else {
                  setIsLinkPickerOpen(true);
                }
              }}
              isActive={hasLink}
            />
          </ToolbarGroup>
        </BlockControls>
        <BlockControls group="other">
          <ToolbarButton
            text={__("Replace", "jvm-rich-text-icons")}
            label={__("Replace icon", "jvm-rich-text-icons")}
            onClick={() => setIsIconPickerOpen((open) => !open)}
            isActive={isIconPickerOpen}
          />
          {/* The label can be overridden per pattern instance as well, see above. */}
          {isContentOnly && (
            <ToolbarButton
              text={__("Label", "jvm-rich-text-icons")}
              onClick={() => setIsLabelOpen((open) => !open)}
              isActive={isLabelOpen}
            />
          )}
        </BlockControls>
        {isLinkPickerOpen && (
          <Popover
            anchor={blockRef.current}
            placement="bottom"
            shift
            onClose={() => setIsLinkPickerOpen(false)}
            focusOnMount="firstElement"
          >
            <LinkControl
              value={{ url, opensInNewTab }}
              onChange={({ url: newUrl, opensInNewTab: newTab }) => {
                props.setAttributes({
                  url: newUrl,
                  linkTarget: newTab ? "_blank" : undefined,
                  rel: newTab ? "noreferrer noopener" : undefined,
                });
              }}
              onRemove={() => {
                props.setAttributes({
                  url: undefined,
                  linkTarget: undefined,
                  rel: undefined,
                });
                setIsLinkPickerOpen(false);
              }}
            />
          </Popover>
        )}
        {isIconPickerOpen && (
          <Popover
            anchor={blockRef.current}
            placement="bottom"
            shift
            onClose={() => setIsIconPickerOpen(false)}
            focusOnMount="firstElement"
            className="jvm-richtext-icons-popover"
          >
            <IconPicker
              classPrefix={classPrefix}
              selectedIcon={selectectValue}
              onSelect={(iconName) => props.setAttributes({ icon: iconName })}
            />
          </Popover>
        )}
        {isLabelOpen && (
          <Popover
            anchor={blockRef.current}
            placement="bottom"
            shift
            onClose={() => setIsLabelOpen(false)}
            focusOnMount="firstElement"
          >
            <div className="jvm-richtext-icon-label-popover">{labelControl}</div>
          </Popover>
        )}
        {isColorPickerOpen && (
          <Popover
            anchor={blockRef.current}
            placement="bottom"
            shift
            onClose={() => setIsColorPickerOpen(false)}
            focusOnMount="firstElement"
          >
            <div className="jvm-richtext-icon-color-popover">
              <ColorPalette
                colors={colorPalette}
                value={iconColor}
                onChange={(color) => props.setAttributes({ iconColor: color })}
                clearable
              />
            </div>
          </Popover>
        )}
        <InspectorControls>
          <PanelBody label={__("Icon", "jvm-rich-text-icons")}>
            <IconPicker
              classPrefix={classPrefix}
              selectedIcon={selectectValue}
              onSelect={(iconName) => props.setAttributes({ icon: iconName })}
            />
            {labelControl}
            <RangeControl
              __next40pxDefaultSize
              __nextHasNoMarginBottom
              label={__("Font Size (px)", "jvm-rich-text-icons")}
              value={currentFontSize}
              min={10}
              max={200}
              onChange={(size) => {
                if (size) {
                  props.setAttributes({ fontSize: size });
                }
              }}
            />
            <BaseControl
              __nextHasNoMarginBottom
              label={__("Icon Color Override", "jvm-rich-text-icons")}
              className="jvm-richtext-icon-color"
            >
              <ColorPalette
                colors={colorPalette}
                value={iconColor}
                onChange={(color) => props.setAttributes({ iconColor: color })}
                clearable
              />
            </BaseControl>
          </PanelBody>
        </InspectorControls>
        <PatternOverridesControl clientId={props.clientId} attributes={props.attributes} />
        <div {...blockProps}>
          {hasLink ? (
            <a
              href={url}
              target={linkTarget}
              rel={rel}
              aria-label={ariaLabel?.trim() || undefined}
              onClick={(e) => e.preventDefault()}
            >
              {iconElement}
            </a>
          ) : (
            iconElement
          )}
        </div>
      </>
    );
  },

  save: (props) => {
    const blockProps = useBlockProps.save();
    const { url, linkTarget, rel, ariaLabel } = props.attributes;
    const iconElement = getIconElement(props.attributes);

    return (
      <div {...blockProps}>
        {url ? (
          <a
            href={url}
            target={linkTarget}
            rel={rel}
            aria-label={ariaLabel?.trim() || undefined}
          >
            {iconElement}
          </a>
        ) : (
          iconElement
        )}
      </div>
    );
  },
});
