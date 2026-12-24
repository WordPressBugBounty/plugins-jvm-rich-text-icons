import { speak } from "@wordpress/a11y";
import { __ } from "@wordpress/i18n";
import { useEffect, useMemo, useRef, useState } from "@wordpress/element";
import {
  Button,
  DropZone,
  FormFileUpload,
  Notice,
  TextControl,
} from "@wordpress/components";

import { uploadIcons, useIcons } from "./icons";

// Only for administrators, and only if "My SVG uploads" is the selected set.
const canUpload = !!jvm_richtext_icon_settings.can_upload;

export default function IconPicker({ classPrefix, selectedIcon, onSelect }) {
  const icons = useIcons();
  const [keyword, setKeyword] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [errors, setErrors] = useState([]);
  const panelRef = useRef();

  // The upload takes a while: use the latest callback, and none at all if the
  // picker was closed in the meantime.
  const onSelectRef = useRef();
  useEffect(() => {
    onSelectRef.current = onSelect;
  });
  useEffect(
    () => () => {
      onSelectRef.current = undefined;
    },
    [],
  );

  const filteredIcons = useMemo(() => {
    if (!keyword) return icons;
    const lower = keyword.toLowerCase();
    return icons.filter((icon) => icon.toLowerCase().indexOf(lower) !== -1);
  }, [icons, keyword]);

  async function onUpload(fileList) {
    const files = [...(fileList || [])];
    if (!files.length || isUploading) {
      return;
    }
    setIsUploading(true);
    setErrors([]);
    const result = await uploadIcons(files);
    if (result.uploaded.length) {
      speak(__("Upload complete.", "jvm-rich-text-icons"));
    }
    if (!onSelectRef.current) {
      return;
    }
    setIsUploading(false);
    setErrors(result.errors);
    if (result.uploaded.length) {
      setKeyword("");
      if (panelRef.current) {
        panelRef.current.scrollTop = 0;
      }
    }
    // With more than one icon it is not clear which one to use.
    if (files.length === 1 && result.uploaded.length === 1) {
      onSelectRef.current(result.uploaded[0]);
    }
  }

  return (
    <div className="jvm-richtext-icons-picker">
      <TextControl
        __next40pxDefaultSize
        __nextHasNoMarginBottom
        label={__("Search", "jvm-rich-text-icons")}
        hideLabelFromVision
        value={keyword}
        placeholder={__("Search", "jvm-rich-text-icons")}
        onChange={setKeyword}
      />
      <div className="jvm-richtext-icons-panel" ref={panelRef}>
        {filteredIcons.length > 0 ? (
          <ul className="jvm-richtext-icons-list">
            {filteredIcons.map((icon) => (
              <li key={icon} data-key={icon}>
                <Button
                  isTertiary
                  label={icon}
                  showTooltip
                  aria-current={icon === selectedIcon ? "true" : undefined}
                  className={icon === selectedIcon ? "is-selected" : ""}
                  onClick={() => onSelect(icon)}
                >
                  <i
                    className={classPrefix + " " + icon}
                    aria-hidden="true"
                  ></i>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{__("No icons found.", "jvm-rich-text-icons")}</p>
        )}
      </div>
      {errors.length > 0 && (
        <Notice
          status="error"
          politeness="assertive"
          className="jvm-richtext-icons-upload-errors"
          onRemove={() => setErrors([])}
        >
          {errors.map(({ file, message }, index) => (
            <div key={index}>
              <strong>{file}</strong>:{" "}
              {message || __("The upload failed.", "jvm-rich-text-icons")}
            </div>
          ))}
        </Notice>
      )}
      {canUpload && (
        <FormFileUpload
          __next40pxDefaultSize
          accept=".svg,image/svg+xml"
          multiple
          onChange={(event) => onUpload(event.target.files)}
          render={({ openFileDialog }) => (
            // Not disabled while uploading: losing focus closes the popover.
            <Button
              __next40pxDefaultSize
              variant="secondary"
              className="jvm-richtext-icons-upload"
              isBusy={isUploading}
              aria-disabled={isUploading}
              onClick={isUploading ? undefined : openFileDialog}
            >
              {__("Upload SVG icons", "jvm-rich-text-icons")}
            </Button>
          )}
        />
      )}
      {canUpload && (
        <DropZone
          label={__("Drop SVG icons to upload", "jvm-rich-text-icons")}
          onFilesDrop={onUpload}
        />
      )}
    </div>
  );
}
