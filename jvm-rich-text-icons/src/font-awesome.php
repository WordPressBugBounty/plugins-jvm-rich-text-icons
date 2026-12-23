<?php
if (!defined("ABSPATH")) {
    exit();
}

/**
 * Renders the bundled Font Awesome versions as SVG instead of as a webfont, and
 * makes them available in the native WordPress Icon block (core/icon).
 *
 * Post content always holds <i class="icon fas fa-phone">, so this only affects
 * how a page is displayed. The webfont is still enqueued on every page and is
 * only taken out of the HTML if nothing on that page needs it. That keeps icons
 * working that can't be replaced, such as those a theme adds itself.
 *
 * The block editor always uses the webfont: its icon picker shows thousands of
 * icons at once.
 */
class JVM_RTI_Font_Awesome
{
    /**
     * "collection" is stored in post content ("jvm-fa-6/fas-phone"), so it must
     * never change.
     */
    const SETS = [
        "default" => ["dir" => "fa-4.7", "css" => "font-awesome.min.css", "collection" => "jvm-fa-4", "label" => "Font Awesome 4.7", "vertical_align" => "-.143em"],
        "fa-5" => ["dir" => "fa-5", "css" => "css/all.min.css", "collection" => "jvm-fa-5", "label" => "Font Awesome 5", "vertical_align" => "-.125em"],
        "fa-6" => ["dir" => "fa-6", "css" => "css/all.min.css", "collection" => "jvm-fa-6", "label" => "Font Awesome 6", "vertical_align" => "-.125em"],
    ];

    const STYLES = ["fas" => "solid", "far" => "regular", "fab" => "brands"];

    const LICENSE_COMMENT = "<!-- Icons: Font Awesome by @fontawesome - https://fontawesome.com - License: https://fontawesome.com/license/free -->";

    /** Marks a page that still needs the webfont. */
    const WEBFONT_PATTERN = '/\bfa[srb]?\s+fa-[a-z0-9]|\bfa-[a-z0-9-]+\s+fa[srb]?\b|\bfa-(?:solid|regular|brands|classic)\b|Font ?Awesome/';

    public static function init()
    {
        // Before the buffer for uploaded icons, so that one runs first.
        add_action("template_redirect", [__CLASS__, "maybe_start_buffer"], 9);

        // Thousands of icons, so only register them when they are asked for.
        add_filter("rest_pre_dispatch", [__CLASS__, "register_for_rest"], 10, 3);
        add_filter("render_block_data", [__CLASS__, "register_for_block"]);
    }

    // =========================================================================
    // Settings
    // =========================================================================

    /**
     * @param string $icon_set
     * @return bool
     */
    public static function is_font_awesome($icon_set)
    {
        return isset(self::SETS[$icon_set]);
    }

    /**
     * URL of the webfont stylesheet of an icon set.
     *
     * @param string $icon_set
     * @return string
     */
    public static function get_css_url($icon_set)
    {
        return plugins_url("dist/" . self::SETS[$icon_set]["dir"] . "/" . self::SETS[$icon_set]["css"], dirname(__FILE__));
    }

    /**
     * The selected Font Awesome set, or null if another set is selected or the
     * webfont or icon list is replaced by a hook. In that case the icons are not
     * ours and nothing should be changed.
     *
     * @return string|null
     */
    public static function get_active_set()
    {
        $settings = JVM_Richtext_icons::get_settings();
        $set = $settings["icon_set"];
        if (!self::is_font_awesome($set)) {
            return null;
        }

        $css = self::get_css_url($set);
        $list = plugin_dir_path(__DIR__) . "dist/" . self::SETS[$set]["dir"] . "/icons.json";
        if (
            !apply_filters("jvm_richtext_icons_load_default_css", true, $settings) ||
            apply_filters("jvm_richtext_icons_css_file", $css) !== $css ||
            apply_filters("jvm_richtext_icons_iconset_file", $list) !== $list
        ) {
            return null;
        }

        return $set;
    }

    // =========================================================================
    // Icons
    // =========================================================================

    /**
     * @param string $set
     * @return array{ratios: array<string, float>, aliases: array<string, string>}
     */
    private static function get_index($set)
    {
        static $index = [];
        if (!isset($index[$set])) {
            $index[$set] = include plugin_dir_path(__DIR__) . "dist/" . self::SETS[$set]["dir"] . "/svg-index.php";
        }
        return $index[$set];
    }

    /**
     * Find an icon by its classes, "fas fa-phone" for example.
     *
     * @param string $set
     * @param string $classes
     * @return array{name: string, file: string, ratio: float}|null
     */
    public static function find_icon($set, $classes)
    {
        $index = self::get_index($set);

        // Newer notation: "fa-solid fa-phone".
        if ($set === "fa-6") {
            $classes = strtr($classes, ["fa-solid " => "fas ", "fa-regular " => "far ", "fa-brands " => "fab "]);
        }
        // Version 5 and 6 treat the "fa" of version 4 as solid.
        if ($set !== "default") {
            $classes = preg_replace("/^fa /", "fas ", $classes);
        }

        $name = $index["aliases"][$classes] ?? $classes;
        if (!isset($index["ratios"][$name])) {
            return null;
        }

        [$style, $icon] = explode(" ", $name);
        $file = plugin_dir_path(__DIR__) . "dist/" . self::SETS[$set]["dir"] . "/svgs/";
        $file .= (isset(self::STYLES[$style]) ? self::STYLES[$style] . "/" : "") . substr($icon, 3) . ".svg";

        return ["name" => $name, "file" => $file, "ratio" => $index["ratios"][$name]];
    }

    /**
     * The SVG of an icon without the license comment, which is added to the page
     * once instead.
     *
     * @return string|null
     */
    private static function get_svg($file)
    {
        static $cache = [];
        if (!isset($cache[$file])) {
            $cache[$file] = is_readable($file) ? trim(preg_replace("/<!--.*?-->/s", "", file_get_contents($file))) : "";
        }
        return $cache[$file] === "" ? null : $cache[$file];
    }

    // =========================================================================
    // Front end
    // =========================================================================

    public static function maybe_start_buffer()
    {
        if (is_feed() || JVM_Richtext_icons::get_settings()["technology"] === "webfont" || !self::get_active_set()) {
            return;
        }
        ob_start([__CLASS__, "process_page"]);
    }

    /**
     * Replace the icons on a page and remove the webfont if it is not needed.
     *
     * @param string $html
     * @return string
     */
    public static function process_page($html)
    {
        $settings = JVM_Richtext_icons::get_settings();
        $set = $settings["icon_set"];
        $inline = $settings["technology"] === "inline-svg";
        $found = [];

        $replace = function ($matches) use ($set, $inline, &$found) {
            // Leave icons with other classes ("fa-spin") to the webfont CSS.
            $classes = trim(preg_replace('/(?:^|\s)is-(?:flip-(?:horizontal|vertical)|rotated-\d+)(?=\s|$)/', "", $matches[2]));
            $icon = self::find_icon($set, preg_replace("/\s+/", " ", $classes));
            $svg = $icon ? self::get_svg($icon["file"]) : null;
            if ($svg === null) {
                return $matches[0];
            }
            $found[$classes] = ["svg" => $svg, "ratio" => $icon["ratio"]];
            return $inline ? JVM_Richtext_icons::build_inline_svg($svg, $matches[2], $matches[1] . " " . $matches[3]) : "";
        };

        // In CSS mode this result is only used to see what is left.
        $replaced = preg_replace_callback(JVM_Richtext_icons::get_icon_pattern(), $replace, $html);
        if ($replaced === null) {
            return $html;
        }

        $prefix = preg_quote(esc_attr(JVM_Richtext_icons::get_class_prefix()), "/");
        $rest = preg_replace(['/<!--.*?-->/s', '/<svg class="' . $prefix . ' [^>]*>/'], "", $replaced);
        $needs_webfont = $rest === null || preg_match(self::WEBFONT_PATTERN, $rest) !== 0;
        $head_end = stripos($html, "</head>");

        // The webfont shows all icons anyway, so there is no use for the CSS.
        if (!$inline && ($needs_webfont || $head_end === false)) {
            return $html;
        }

        $result = $inline ? $replaced : $html;
        if ($found && $head_end !== false) {
            $head = self::LICENSE_COMMENT . "\n";
            if (!$inline) {
                $head .= '<style id="jvm-rich-text-icons-font-awesome">' . self::get_mask_css($found, $settings["technology"]) . "</style>\n";
            }
            $result = substr_replace($result, $head, stripos($result, "</head>"), 0);
        }
        if (!$needs_webfont) {
            $result = preg_replace('/<link\b[^>]*\bid=(["\'])jvm-rich-text-icons-icon-font-css-css\1[^>]*>\s*/', "", $result) ?? $result;
        }

        return $result;
    }

    /**
     * CSS for the "HTML + CSS" render technologies, for the given icons only.
     *
     * @param array  $found Classes => ["svg" => ..., "ratio" => ...]
     * @param string $technology
     * @return string
     */
    private static function get_mask_css($found, $technology)
    {
        $prefix = self::get_prefix_selector();
        $css = JVM_RTI_Renderer::base_css($technology);
        // Clipping puts the baseline at the bottom edge, as for an inline SVG.
        $css .= "i." . $prefix . "{overflow:hidden;vertical-align:" . self::get_vertical_align() . "}";
        foreach ($found as $classes => $icon) {
            $selector = "." . preg_replace("/\s+/", ".", $classes);
            $css .= JVM_RTI_Renderer::icon_css($selector, $icon["svg"], $technology, $icon["ratio"]);
            // The renderer only sets the width if there is no pseudo-element.
            $css .= "i." . $prefix . $selector . "{width:" . $icon["ratio"] . "em}";
        }
        return $css;
    }

    /**
     * CSS for inline SVG icons. Font Awesome icons differ in width.
     *
     * @return string
     */
    public static function get_inline_css()
    {
        return "svg." . self::get_prefix_selector() . '[class*="fa-"]{width:auto;height:1em;display:inline-block;overflow:visible;fill:currentColor;vertical-align:' . self::get_vertical_align() . "}";
    }

    private static function get_vertical_align()
    {
        return self::SETS[JVM_Richtext_icons::get_settings()["icon_set"]]["vertical_align"];
    }

    private static function get_prefix_selector()
    {
        return preg_replace("/\s+/", ".", trim(JVM_Richtext_icons::get_class_prefix()));
    }

    // =========================================================================
    // Native Icon block
    // =========================================================================

    /**
     * The collection of the selected set, for the editor.
     *
     * @return array{collection: string, icons: array<string, float>}|null Icon classes => width in em.
     */
    public static function get_native_icons()
    {
        $set = JVM_RTI_Native_Icons::is_supported() ? self::get_active_set() : null;
        if (!$set) {
            return null;
        }
        // The list can be shortened or extended with a hook.
        $icons = array_intersect_key(self::get_index($set)["ratios"], array_flip(array_filter((array) JVM_Richtext_icons::get_icons(), "is_string")));
        return $icons ? ["collection" => self::SETS[$set]["collection"], "icons" => $icons] : null;
    }

    /**
     * Register the selected set when the editor asks for the available icons,
     * or a single icon when it asks for that.
     */
    public static function register_for_rest($result, $server, $request)
    {
        $route = $request->get_route();
        if (strpos($route, "/wp/v2/icon") !== 0 || !JVM_RTI_Native_Icons::is_supported()) {
            return $result;
        }

        $native = self::get_native_icons();
        if ($native) {
            self::register_collection($native["collection"]);
            // The list of collections does not need the icons themselves.
            if (strpos($route, "/wp/v2/icon-collections") !== 0) {
                foreach ($native["icons"] as $classes => $ratio) {
                    self::register_icon($native["collection"], str_replace(" fa-", "-", $classes));
                }
            }
        }
        if (preg_match("#^/wp/v2/icons/(jvm-fa-\d)/([a-z0-9-]+)$#", $route, $match)) {
            self::register_icon($match[1], $match[2]);
        }

        return $result;
    }

    /**
     * Register the icon of a native Icon block just before it is displayed. Also
     * for sets that are not selected (anymore), so existing blocks keep working.
     */
    public static function register_for_block($block)
    {
        if (($block["blockName"] ?? "") === "core/icon" && is_string($block["attrs"]["icon"] ?? null)) {
            if (preg_match("#^(jvm-fa-\d)/([a-z0-9-]+)$#", $block["attrs"]["icon"], $match) && JVM_RTI_Native_Icons::is_supported()) {
                self::register_icon($match[1], $match[2]);
            }
        }
        return $block;
    }

    private static function register_collection($collection)
    {
        if (!WP_Icon_Collections_Registry::get_instance()->is_registered($collection)) {
            wp_register_icon_collection($collection, ["label" => array_column(self::SETS, "label", "collection")[$collection]]);
        }
    }

    /**
     * @param string $collection For example "jvm-fa-6".
     * @param string $name       For example "fas-phone".
     */
    private static function register_icon($collection, $name)
    {
        $set = array_search($collection, array_map(function ($set) {
            return $set["collection"];
        }, self::SETS), true);
        if ($set === false || WP_Icons_Registry::get_instance()->is_registered($collection . "/" . $name)) {
            return;
        }

        $icon = self::find_icon($set, preg_replace("/^(fa[srb]?)-/", '$1 fa-', $name));
        if (!$icon) {
            return;
        }

        self::register_collection($collection);
        [$style, $id] = explode("-", $name, 2);
        wp_register_icon($collection . "/" . $name, [
            // Many icons exist in both styles.
            "label" => ucfirst(str_replace("-", " ", $id)) . ($style === "far" ? " (regular)" : ""),
            "file_path" => $icon["file"],
        ]);
    }
}
