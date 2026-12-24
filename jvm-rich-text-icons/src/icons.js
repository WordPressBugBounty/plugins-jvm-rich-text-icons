import apiFetch from "@wordpress/api-fetch";
import { dispatch, select } from "@wordpress/data";
import { useEffect, useState } from "@wordpress/element";

import { addNativeIcon } from "./transforms";

const settings = jvm_richtext_icon_settings;
const STYLE_ID = "jvm-richtext-uploaded-icons";

const listeners = new Set();
let uploadedCss = "";
let observer;

/** The icons of the selected set, including icons uploaded in this session. */
export function useIcons() {
  const [icons, setIcons] = useState(settings.iconset);
  useEffect(() => {
    setIcons(settings.iconset);
    listeners.add(setIcons);
    return () => listeners.delete(setIcons);
  }, []);
  return icons;
}

function addStyle(doc) {
  if (!doc?.head) {
    return;
  }
  let style = doc.getElementById(STYLE_ID);
  if (!style) {
    style = doc.createElement("style");
    style.id = STYLE_ID;
    doc.head.appendChild(style);
  }
  if (style.textContent !== uploadedCss) {
    style.textContent = uploadedCss;
  }
}

const watchedFrames = new WeakSet();

function addStyleToFrames() {
  document.querySelectorAll("iframe").forEach((frame) => {
    try {
      // Null or an exception for other sites, such as embeds.
      if (!frame.contentDocument) {
        return;
      }
      addStyle(frame.contentDocument);
    } catch (e) {
      return;
    }
    if (!watchedFrames.has(frame)) {
      watchedFrames.add(frame);
      frame.addEventListener("load", addStyleToFrames);
    }
  });
}

/**
 * Show uploaded icons without a reload, in the editor page (icon picker) and
 * in the canvas. The canvas iframe is replaced when switching between editor
 * modes, so keep an eye on new ones.
 */
function showIcon(css) {
  uploadedCss += css;
  addStyle(document);
  addStyleToFrames();
  if (!observer) {
    observer = new window.MutationObserver((mutations) => {
      if (
        mutations.some(({ addedNodes }) =>
          [...addedNodes].some(
            (node) =>
              node.nodeName === "IFRAME" || node.querySelector?.("iframe"),
          ),
        )
      ) {
        addStyleToFrames();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

/** Make the native icon library load its lists again. */
function refreshIconLibrary() {
  const lists = [];
  select("core")
    .getCachedResolvers?.()
    ?.getEntityRecords?.forEach?.((status, args) => {
      if (args[0] === "root" && /^icon/.test(args[1])) {
        lists.push(args);
      }
    });
  lists.forEach((args) =>
    dispatch("core").invalidateResolution("getEntityRecords", args),
  );
}

/**
 * Upload SVG files, one at a time so they get unique names.
 *
 * @param {File[]} files
 * @return {Promise<{uploaded: string[], errors: {file: string, message: string}[]}>} Icon names and errors.
 */
export async function uploadIcons(files) {
  const uploaded = [];
  const errors = [];

  for (const file of files) {
    const body = new window.FormData();
    body.append("file", file, file.name);
    try {
      const icon = await apiFetch({
        path: "/jvm-rich-text-icons/v1/icons",
        method: "POST",
        body,
      });
      showIcon(icon.css);
      if (icon.native_width) {
        addNativeIcon(icon.name, icon.native_width);
      }
      // First, so it is visible right away. Sorted by name after a reload.
      settings.iconset = [icon.name, ...settings.iconset];
      uploaded.push(icon.name);
    } catch (error) {
      errors.push({ file: file.name, message: error?.message || "" });
    }
  }

  if (uploaded.length) {
    listeners.forEach((listener) => listener(settings.iconset));
    refreshIconLibrary();
  }
  return { uploaded, errors };
}
