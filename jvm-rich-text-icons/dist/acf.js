// Turns the select of the "JVM Icon" field into a searchable list. The markup of
// the options is handled in src/acf_plugin_jvm_rich_text_icons.php.
(function ($) {
  if (typeof acf === "undefined") return;

  acf.add_action(
    "ready_field/type=jvm_rich_text_icon append_field/type=jvm_rich_text_icon show_field/type=jvm_rich_text_icon",
    function ($field) {
      $field.find("select.select2-jvm-rich-text-icon-edit").each(function () {
        var $select = $(this);
        acf.select2.init(
          $select,
          {
            allowNull: $select.data("allow_null"),
            ajax: 1,
            ajaxAction: "acf/fields/jvm-richtext-insert-icons/query",
          },
          $(),
        );
      });
    },
  );
})(jQuery);
