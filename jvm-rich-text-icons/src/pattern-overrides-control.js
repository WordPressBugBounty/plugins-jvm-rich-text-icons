import { __ } from "@wordpress/i18n";
import { useState } from "@wordpress/element";
import { useDispatch, useSelect } from "@wordpress/data";
import {
  BlockControls,
  InspectorControls,
  useBlockBindingsUtils,
  store as blockEditorStore,
} from "@wordpress/block-editor";
import { BaseControl, Button, TextControl, ToolbarButton, ToolbarGroup } from "@wordpress/components";

const PATTERN_OVERRIDES_SOURCE = "core/pattern-overrides";

/**
 * WordPress core only auto-injects its "Enable overrides" / "Reset override"
 * controls for a hardcoded list of block types (paragraph, heading, button,
 * image). This component reimplements the same `metadata.name` /
 * `metadata.bindings.__default` data shape for the Single icon block, using
 * the same public `useBlockBindingsUtils` API core uses internally, so the
 * block participates in Pattern Overrides too.
 */
export default function PatternOverridesControl({ clientId, attributes, setAttributes }) {
  const { updateBlockBindings } = useBlockBindingsUtils(clientId);
  const { updateBlockAttributes } = useDispatch(blockEditorStore);
  const [pendingName, setPendingName] = useState(attributes.metadata?.name || "icon");

  const { patternClientId, overrides } = useSelect(
    (select) => {
      const { getBlockParentsByBlockName, getBlockAttributes } = select(blockEditorStore);
      const [parentId] = getBlockParentsByBlockName(clientId, "core/block", true);
      return {
        patternClientId: parentId,
        overrides: parentId ? getBlockAttributes(parentId)?.content : undefined,
      };
    },
    [clientId],
  );

  const name = attributes.metadata?.name;
  const hasOverridesEnabled = attributes.metadata?.bindings?.__default?.source === PATTERN_OVERRIDES_SOURCE;

  // Placed inside a pattern instance: offer to reset this instance back to the pattern
  // default. This must use the on-canvas toolbar (BlockControls), not InspectorControls:
  // WordPress always treats a synced pattern reference ("core/block") as a "section
  // block", and the Inspector sidebar redirects to that section block's own overview
  // whenever any of its descendants is selected — so a sidebar control here would
  // never actually be reachable from within a placed instance.
  if (patternClientId) {
    const isOverridden = !!name && !!overrides && Object.prototype.hasOwnProperty.call(overrides, name);
    if (!hasOverridesEnabled || !isOverridden) {
      return null;
    }
    return (
      <BlockControls>
        <ToolbarGroup>
          <ToolbarButton
            icon="undo"
            label={__("Reset override", "jvm-rich-text-icons")}
            onClick={() => {
              const newOverrides = { ...overrides };
              delete newOverrides[name];
              updateBlockAttributes(patternClientId, { content: newOverrides });
            }}
          />
        </ToolbarGroup>
      </BlockControls>
    );
  }

  // Editing the pattern's own source: offer to enable/disable overrides for this block.
  return (
    <InspectorControls group="advanced">
      <BaseControl
        __nextHasNoMarginBottom
        label={__("Overrides", "jvm-rich-text-icons")}
        help={
          hasOverridesEnabled
            ? __(
                "This icon and its color can be changed in each instance of this pattern.",
                "jvm-rich-text-icons",
              )
            : __(
                "Allow this icon and its color to be changed per pattern instance.",
                "jvm-rich-text-icons",
              )
        }
      >
        {hasOverridesEnabled ? (
          <Button
            __next40pxDefaultSize
            variant="secondary"
            onClick={() => updateBlockBindings({ __default: undefined })}
          >
            {__("Disable overrides", "jvm-rich-text-icons")}
          </Button>
        ) : (
          <div className="jvm-richtext-icon-overrides">
            <TextControl
              __next40pxDefaultSize
              __nextHasNoMarginBottom
              placeholder={__("Name this block", "jvm-rich-text-icons")}
              value={pendingName}
              onChange={setPendingName}
            />
            <Button
              __next40pxDefaultSize
              variant="secondary"
              disabled={!pendingName.trim()}
              onClick={() => {
                setAttributes({
                  metadata: { ...attributes.metadata, name: pendingName.trim() },
                });
                updateBlockBindings({ __default: { source: PATTERN_OVERRIDES_SOURCE } });
              }}
            >
              {__("Enable overrides", "jvm-rich-text-icons")}
            </Button>
          </div>
        )}
      </BaseControl>
    </InspectorControls>
  );
}
