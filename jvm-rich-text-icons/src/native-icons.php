<?php
if (!defined("ABSPATH")) {
    exit();
}

/**
 * Makes uploaded SVG icons available in the native WordPress Icon block
 * (core/icon) by registering them as an icon collection.
 *
 * Core only accepts a small set of SVG elements and attributes and silently
 * strips everything else, which can leave a broken icon. Icons are therefore
 * rewritten to that subset first (see prepare_svg()). Icons that can't be
 * rewritten without changing how they look are not registered.
 *
 * Prepared files are cached on disk and listed in a transient, so a normal
 * request does not parse any SVG.
 */
class JVM_RTI_Native_Icons
{
    /**
     * Collection slug. Stored in post content ("jvm-icons/my-icon"), so this
     * must never change.
     */
    const COLLECTION = "jvm-icons";

    const TRANSIENT = "jvm_rti_native_icons_v1";

    /** Presentation attributes that shapes inherit from <svg> and <g>. */
    const INHERITED = ["fill", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit"];

    /** Elements that have no visual output of their own. */
    const IGNORED_TAGS = ["defs", "title", "desc", "metadata", "symbol", "clippath", "lineargradient", "radialgradient", "mask", "filter", "pattern", "marker"];

    public static function init()
    {
        add_action("init", [__CLASS__, "register"], 20);
    }

    /**
     * WordPress 7.1 has the icon API too, but strips strokes and most shapes.
     *
     * @return bool
     */
    public static function is_supported()
    {
        $supported = function_exists("wp_register_icon") && version_compare(get_bloginfo("version"), "7.2-alpha", ">=");

        /**
         * Return false to keep the icons of this plugin out of the native Icon block.
         */
        return (bool) apply_filters("jvm_richtext_icons_register_native_icons", $supported) && $supported;
    }

    public static function register()
    {
        if (!self::is_supported()) {
            return;
        }

        $icons = self::get_icons()["icons"];
        if (!$icons) {
            return;
        }

        wp_register_icon_collection(self::COLLECTION, [
            // The plugin name, so users can tell where these icons come from.
            "label" => "JVM Rich Text Icons",
        ]);

        foreach ($icons as $name => $icon) {
            wp_register_icon(self::COLLECTION . "/" . $name, [
                "label" => $icon["label"],
                "file_path" => self::get_cache_directory() . $icon["file"],
            ]);
        }
    }

    /**
     * Get the icons that can be used in the native block, and the ones that can't.
     *
     * @return array{icons: array<string, array{label: string, file: string, ratio: float}>, skipped: string[]}
     */
    public static function get_icons()
    {
        $source = JVM_Richtext_icons::get_svg_directory();
        $cache_dir = self::get_cache_directory();
        $mtime = (int) @filemtime($source);

        $cached = get_transient(self::TRANSIENT);
        if (is_array($cached) && $cached["mtime"] === $mtime && $cached["dir"] === $cache_dir && is_dir($cache_dir)) {
            return $cached;
        }

        $result = ["mtime" => $mtime, "dir" => $cache_dir, "icons" => [], "skipped" => []];
        $files = JVM_Richtext_icons::get_svg_file_list();
        wp_mkdir_p($cache_dir);
        $failed = false;

        foreach ($files as $file) {
            $filename = pathinfo($file, PATHINFO_FILENAME);
            $name = sanitize_title($filename);
            if (isset($result["icons"][$name])) {
                continue;
            }

            $prepared = preg_match('/^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/', $name) ? self::prepare_svg((string) file_get_contents($file)) : null;
            if ($prepared === null) {
                $result["skipped"][] = $name;
                continue;
            }

            // The hash makes sure a changed icon never reuses an old file.
            $target = $name . "." . substr(md5($prepared["svg"]), 0, 8) . ".svg";
            if (!file_exists($cache_dir . $target) && @file_put_contents($cache_dir . $target, $prepared["svg"], LOCK_EX) === false) {
                $failed = true;
                continue;
            }

            $result["icons"][$name] = [
                "label" => ucfirst(trim(preg_replace('/[\s_-]+/', " ", $filename))),
                "file" => $target,
                "ratio" => $prepared["ratio"],
            ];
        }

        // Remove prepared files of deleted or changed icons.
        $current = array_column($result["icons"], "file");
        foreach (glob($cache_dir . "*.svg") ?: [] as $old) {
            if (!in_array(basename($old), $current, true)) {
                @unlink($old);
            }
        }

        // Try again on the next request if a file could not be written, or if the
        // directory just changed: the time is in seconds, so another file that is
        // added within the same second would not be noticed.
        if (!$failed && $mtime < time() - 1) {
            set_transient(self::TRANSIENT, $result, DAY_IN_SECONDS);
        }
        return $result;
    }

    /**
     * Forget the prepared icons. Needed when files are changed in place, as
     * that does not change the modification time of the directory.
     */
    public static function flush()
    {
        delete_transient(self::TRANSIENT);
    }

    /**
     * @return string
     */
    public static function get_cache_directory()
    {
        return wp_upload_dir()["basedir"] . "/jvm-rich-text-icons-native/";
    }

    /**
     * Rewrite an SVG to the elements and attributes the native Icon block
     * supports: groups are flattened and all shapes become paths.
     *
     * @param string $raw
     * @return array{svg: string, ratio: float}|null Null if the icon uses
     *                    something that can't be rewritten (masks, gradients...).
     */
    public static function prepare_svg($raw)
    {
        $previous = libxml_use_internal_errors(true);
        $dom = new DOMDocument();
        $loaded = trim($raw) !== "" && $dom->loadXML($raw, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $root = $loaded ? $dom->documentElement : null;
        if (!$root || strtolower($root->localName) !== "svg") {
            return null;
        }

        $box = array_map("floatval", preg_split('/[\s,]+/', trim($root->getAttribute("viewBox"))));
        if (count($box) !== 4) {
            $box = [0, 0, (float) $root->getAttribute("width"), (float) $root->getAttribute("height")];
        }
        if ($box[2] <= 0 || $box[3] <= 0) {
            return null;
        }

        $paths = [];
        if (!self::collect_paths($root, [], "", 1.0, $paths) || !$paths) {
            return null;
        }

        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' . implode(" ", array_map([__CLASS__, "number"], $box)) . '">';
        foreach ($paths as $attributes) {
            $svg .= "<path";
            foreach ($attributes as $name => $value) {
                $svg .= " " . $name . '="' . esc_attr($value) . '"';
            }
            $svg .= "/>";
        }

        return ["svg" => $svg . "</svg>", "ratio" => round($box[2] / $box[3], 4)];
    }

    /**
     * Walk the tree and collect a flat list of path attributes.
     *
     * @return bool False if something unsupported was found.
     */
    private static function collect_paths(DOMElement $element, array $inherited, $transform, $opacity, array &$paths)
    {
        $style = self::get_presentation($element);

        $cutout = self::get_cutout($element, $style["mask"] ?? "");
        if ($cutout) {
            unset($style["mask"]);
        }

        if (($style["display"] ?? "") === "none") {
            return true;
        }

        // Effects that change the look and have no equivalent in the native block.
        foreach (["mask", "filter", "marker", "marker-start", "marker-mid", "marker-end", "stroke-dasharray"] as $name) {
            if (!in_array($style[$name] ?? "none", ["none", ""], true)) {
                return false;
            }
        }
        if (($style["visibility"] ?? "visible") !== "visible" || ($style["mix-blend-mode"] ?? "normal") !== "normal") {
            return false;
        }
        if (!in_array($style["clip-path"] ?? "none", ["none", ""], true) && !self::is_full_size_clip($element, $style["clip-path"])) {
            return false;
        }

        foreach (self::INHERITED as $name) {
            if (isset($style[$name]) && $style[$name] !== "inherit") {
                $inherited[$name] = $style[$name];
            }
        }
        foreach (["fill-opacity", "stroke-opacity"] as $name) {
            if (isset($style[$name])) {
                $inherited[$name] = self::opacity($style[$name]);
            }
        }
        $opacity *= self::opacity($style["opacity"] ?? "1");
        $transform = trim($transform . " " . ($style["transform"] ?? ""));

        $tag = strtolower($element->localName);
        if ($tag === "g" || $element === $element->ownerDocument->documentElement) {
            foreach ($element->childNodes as $child) {
                if (!$child instanceof DOMElement || in_array(strtolower($child->localName), self::IGNORED_TAGS, true)) {
                    continue;
                }
                if (!self::collect_paths($child, $inherited, $transform, $opacity, $paths)) {
                    return false;
                }
            }
            // The white shapes, as they were in the original file.
            $first = count($paths);
            foreach ($cutout as $shape) {
                if (!self::collect_paths($shape, $inherited, $transform, $opacity, $paths)) {
                    return false;
                }
            }
            for ($i = $first; $i < count($paths); $i++) {
                $paths[$i]["fill"] = "#fff";
            }
            return true;
        }

        $d = self::shape_to_path($element, $tag);
        if ($d === null) {
            return false;
        }
        if ($d === "") {
            return true;
        }

        $fill = $inherited["fill"] ?? "currentColor";
        $stroke = $inherited["stroke"] ?? "none";
        // Gradients and patterns.
        if (stripos($fill . $stroke, "url(") !== false) {
            return false;
        }

        $fill_opacity = $fill === "none" ? null : $inherited["fill-opacity"] ?? 1.0;
        $stroke_opacity = $stroke === "none" ? null : $inherited["stroke-opacity"] ?? 1.0;
        if ($fill_opacity === null && $stroke_opacity === null) {
            return true;
        }
        // Only one opacity value is available for the whole path.
        if ($fill_opacity !== null && $stroke_opacity !== null && $fill_opacity !== $stroke_opacity) {
            return false;
        }
        $opacity *= $fill_opacity ?? $stroke_opacity;

        // Always set fill: the native block has "fill: currentColor" on the
        // svg element, which would fill in outline icons.
        $path = ["d" => $d, "fill" => $fill];
        foreach (self::INHERITED as $name) {
            if ($name !== "fill" && isset($inherited[$name]) && ($name === "fill-rule" || $stroke !== "none")) {
                $path[$name] = $inherited[$name];
            }
        }
        if ($transform !== "") {
            $path["transform"] = $transform;
        }
        if ($opacity < 1) {
            $path["opacity"] = self::number($opacity);
        }
        $paths[] = $path;

        return true;
    }

    /**
     * Get the attributes of an element, with inline styles taking precedence.
     *
     * @return array<string, string>
     */
    private static function get_presentation(DOMElement $element)
    {
        $values = [];
        foreach ($element->attributes as $attribute) {
            $values[$attribute->nodeName] = trim($attribute->value);
        }
        foreach (explode(";", $values["style"] ?? "") as $declaration) {
            $parts = explode(":", $declaration, 2);
            if (count($parts) === 2) {
                $values[strtolower(trim($parts[0]))] = trim(str_ireplace("!important", "", $parts[1]));
            }
        }
        // CSS transforms use a different syntax (units, commas).
        if (isset($values["transform"]) && preg_match("/[a-z%]\s*[,)]/i", $values["transform"])) {
            $values["mask"] = "unsupported-transform";
        }
        return $values;
    }

    /**
     * The sanitizer turns white shapes on top of an icon into a mask, which the
     * native block does not support. Get those shapes back.
     *
     * @return DOMElement[] Empty if there is no mask, or another one.
     */
    private static function get_cutout(DOMElement $element, $value)
    {
        if (strtolower($element->localName) !== "g" || !preg_match('/^url\(#([^"\')]+)\)$/', $value, $match)) {
            return [];
        }
        foreach ($element->ownerDocument->getElementsByTagName("mask") as $mask) {
            if ($mask->getAttribute("id") === $match[1] && $mask->hasAttribute("data-jvm-cutout")) {
                $shapes = array_filter(iterator_to_array($mask->childNodes), function ($node) {
                    return $node instanceof DOMElement;
                });
                // The first one is the background.
                return array_slice($shapes, 1);
            }
        }
        return [];
    }

    /**
     * Figma wraps nearly every export in a clip path that covers the whole
     * canvas. That has no visual effect, so it can be ignored.
     */
    private static function is_full_size_clip(DOMElement $element, $value)
    {
        if (!preg_match('/^url\(\s*["\']?#([^"\')]+)["\']?\s*\)$/', $value, $match)) {
            return false;
        }

        $root = $element->ownerDocument->documentElement;
        $box = array_map("floatval", preg_split('/[\s,]+/', trim($root->getAttribute("viewBox"))));
        if (count($box) !== 4) {
            $box = [0, 0, (float) $root->getAttribute("width"), (float) $root->getAttribute("height")];
        }

        foreach ($element->ownerDocument->getElementsByTagName("clipPath") as $clip) {
            if ($clip->getAttribute("id") !== $match[1]) {
                continue;
            }
            $shapes = [];
            foreach ($clip->childNodes as $child) {
                if ($child instanceof DOMElement) {
                    $shapes[] = $child;
                }
            }
            if (count($shapes) !== 1 || $shapes[0]->localName !== "rect" || $shapes[0]->hasAttribute("transform") || $clip->hasAttribute("transform")) {
                return false;
            }
            $x = (float) $shapes[0]->getAttribute("x");
            $y = (float) $shapes[0]->getAttribute("y");
            return $x <= $box[0]
                && $y <= $box[1]
                && $x + (float) $shapes[0]->getAttribute("width") >= $box[0] + $box[2]
                && $y + (float) $shapes[0]->getAttribute("height") >= $box[1] + $box[3]
                && !(float) $shapes[0]->getAttribute("rx")
                && !(float) $shapes[0]->getAttribute("ry");
        }

        return false;
    }

    /**
     * Convert a basic shape to path data.
     *
     * @return string|null Empty string if the shape is not visible, null if it is not supported.
     */
    private static function shape_to_path(DOMElement $element, $tag)
    {
        $get = function ($name) use ($element) {
            $value = trim($element->getAttribute($name));
            if ($value === "") {
                return 0.0;
            }
            return preg_match('/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(px)?$/i', $value) ? (float) $value : null;
        };
        $n = [__CLASS__, "number"];

        switch ($tag) {
            case "path":
                return trim($element->getAttribute("d"));

            case "polygon":
            case "polyline":
                preg_match_all('/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i', $element->getAttribute("points"), $match);
                $points = array_chunk($match[0], 2);
                if ($points && count(end($points)) < 2) {
                    array_pop($points);
                }
                if (count($points) < 2) {
                    return "";
                }
                $points = array_map(function ($point) {
                    return implode(" ", $point);
                }, $points);
                return "M" . implode("L", $points) . ($tag === "polygon" ? "Z" : "");

            case "line":
                $v = array_map($get, ["x1", "y1", "x2", "y2"]);
                return in_array(null, $v, true) ? null : "M{$n($v[0])} {$n($v[1])}L{$n($v[2])} {$n($v[3])}";

            case "circle":
            case "ellipse":
                $v = array_map($get, $tag === "circle" ? ["cx", "cy", "r", "r"] : ["cx", "cy", "rx", "ry"]);
                if (in_array(null, $v, true)) {
                    return null;
                }
                [$cx, $cy, $rx, $ry] = $v;
                if ($rx <= 0 || $ry <= 0) {
                    return "";
                }
                $arc = "a{$n($rx)} {$n($ry)} 0 1 0 ";
                return "M{$n($cx - $rx)} {$n($cy)}" . $arc . "{$n(2 * $rx)} 0" . $arc . "{$n(-2 * $rx)} 0Z";

            case "rect":
                $v = array_map($get, ["x", "y", "width", "height", "rx", "ry"]);
                if (in_array(null, $v, true)) {
                    return null;
                }
                [$x, $y, $w, $h, $rx, $ry] = $v;
                if ($w <= 0 || $h <= 0) {
                    return "";
                }
                $rx = $element->hasAttribute("rx") ? $rx : $ry;
                $ry = $element->hasAttribute("ry") ? $ry : $rx;
                $rx = min($rx, $w / 2);
                $ry = min($ry, $h / 2);
                if ($rx <= 0 || $ry <= 0) {
                    return "M{$n($x)} {$n($y)}h{$n($w)}v{$n($h)}h{$n(-$w)}Z";
                }
                $arc = "a{$n($rx)} {$n($ry)} 0 0 1 ";
                return "M{$n($x + $rx)} {$n($y)}h{$n($w - 2 * $rx)}{$arc}{$n($rx)} {$n($ry)}"
                    . "v{$n($h - 2 * $ry)}{$arc}{$n(-$rx)} {$n($ry)}"
                    . "h{$n(2 * $rx - $w)}{$arc}{$n(-$rx)} {$n(-$ry)}"
                    . "v{$n(2 * $ry - $h)}{$arc}{$n($rx)} {$n(-$ry)}Z";
        }

        // <use>, <text>, <image>, nested <svg>...
        return null;
    }

    private static function opacity($value)
    {
        $number = (float) $value;
        return max(0.0, min(1.0, substr($value, -1) === "%" ? $number / 100 : $number));
    }

    private static function number($value)
    {
        $number = rtrim(rtrim(number_format((float) $value, 4, ".", ""), "0"), ".");
        return $number === "-0" ? "0" : $number;
    }
}
