(function ($) {
  // The webfont can only be used with Font Awesome.
  var $technology = $('select[name="jvm-rich-text-icons[technology]"]');
  $("#jvm-rich-text-icons_icon_set").on("change", function () {
    var isFontAwesome = ["default", "fa-5", "fa-6"].indexOf(this.value) !== -1;
    $technology
      .find('option[value="webfont"]')
      .prop({ disabled: !isFontAwesome, hidden: !isFontAwesome });
    if (!isFontAwesome && ($technology.val() || "webfont") === "webfont") {
      $technology.val("inline-svg");
    }
    $(".jvm-rti-webfont-description").toggle(isFontAwesome);
  });

  // Show uploader?
  $("#add_icon_btn, #jvm-rich-text-icons_custom_icon_uploader .close").on(
    "click",
    function (e) {
      e.preventDefault();
      $("#jvm-rich-text-icons_custom_icon_uploader").toggle();
    },
  );

  var $svgFileList = $("#svg-file-list");

  // Dropzone for uploader
  var $dismissErrors = $("#upload-dismiss-errors");
  var $uploadErrors = $("#upload-errors");
  var $uploadStatus = $("#media-uploader-status");
  var $uploadTotalProgress = $("#upload-progess-bar-inner");
  var $uploadIndex = $("#upload-index");
  var $uploadTotal = $("#upload-total");
  var $uploadFilename = $("#upload-filename");

  function showError(filename, message) {
    $('<div class="upload-error"></div>')
      .append($('<span class="upload-error-filename"></span>').text(filename))
      .append($('<span class="upload-error-message"></span>').text(message))
      .appendTo($uploadErrors);
    $uploadStatus.addClass("errors");
    $dismissErrors.show();
  }

  var iconDropZone = $('#jvm-rich-text-icons_custom_icon_uploader').length ? new Dropzone("#jvm-rich-text-icons_custom_icon_uploader", {
    paramName: "file", // The name that will be used to transfer the file
    maxFilesize: 2, // MB
    acceptedFiles: ".svg",
    clickable: ".browser.button",
    disablePreviews: true,
    maxFilesize: jvm_richtext_icon_settings.max_upload_size,
    parallelUploads: 1,
    error: function (file, message) {
      showError(file.name, message);
    },
    queuecomplete: function () {
      // Not removeAllFiles(): after a refused file others can still be waiting.
      this.files
        .filter(function (file) {
          return [Dropzone.SUCCESS, Dropzone.ERROR, Dropzone.CANCELED].indexOf(file.status) !== -1;
        })
        .forEach(this.removeFile, this);
      $uploadStatus.removeClass("uploading");
      $uploadTotalProgress.css({ width: "0%" });
    },
    processing: function (file) {
      var index = 1;
      var files = this.getAcceptedFiles();
      // Get the index
      index = files.indexOf(file) + 1;
      var totalFileCount = files.length;

      $uploadStatus.addClass("uploading");
      $uploadFilename.text(file.name);
      $uploadIndex.html(index);

      $uploadTotal.html(totalFileCount);

      var totalUploadProgress = (index / totalFileCount) * 100;
      $uploadTotalProgress.css({ width: totalUploadProgress + "%" });
    },
    complete: function (file) {
      // Also called for files that are refused before they are sent.
      if (!file.xhr) {
        return;
      }
      var res;
      try {
        res = JSON.parse(file.xhr.response);
      } catch (e) {
        return;
      }
      if (res.success) {
        // The SVG was sanitized by the server, everything else is plain text.
        var $svg = res.svg
          ? $('<span class="icon-dialog-svg" aria-hidden="true"></span>').html(res.svg)
          : $('<i aria-hidden="true"> </i>').addClass("icon " + res.icon_class_full);
        $('<a href="#icon-dialog" class="icon-dialog-link icon"></a>')
          .attr({
            id: "icon-dialog-link-" + res.icon_class,
            "data-icon-class-full": res.icon_class_full,
            "data-icon-class": res.icon_class,
            "data-file": res.file,
            "data-nonce": res.nonce,
          })
          .append($svg)
          .append($('<span class="icon-dialog-label"></span>').text(res.icon_class))
          .prependTo($svgFileList);
        $svgFileList.show();
        $("#svg-file-list-empty").hide();

        // Refresh the css as we have a new icon in it.
        $("#jvm-rich-text-icons-svg-inline-css").html(res.css_code);
      } else if (res.message) {
        showError(file.name, res.message);
      }
    },
  }) : null;

  // Clear upload errors
  $dismissErrors.on("click", function (e) {
    e.preventDefault();
    $uploadErrors.html("");
    $dismissErrors.hide();
    $uploadStatus.removeClass("errors");
  });

  // initialize the dialog
  $("#icon-dialog").dialog({
    dialogClass: "wp-dialog",
    autoOpen: false,
    draggable: false,
    width: "300px",
    modal: true,
    resizable: false,
    closeOnEscape: true,
    buttons: [
      {
        text: jvm_richtext_icon_settings.text.delete_icon,
        click: function () {
          //if (confirm(jvm_richtext_icon_settings.text.delete_icon_confirm)) {
          var className = $(this).data("icon-class");

          // Ajax call for delete file
          var data = {
            action: "jvm-rich-text-icons-delete-icon",
            file: $(this).data("file"),
            nonce: $(this).data("nonce"),
          };
          $.ajax({
            type: "POST",
            url: jvm_richtext_icon_settings.ajax_url,
            data: data,
            success: function (r) {
              if (r.success) {
                $("#icon-dialog-link-" + className).remove();

                if ($svgFileList.find("a").length == 0) {
                  $svgFileList.hide();
                  $("#svg-file-list-empty").show();
                }
              }
            },
          });
          //}

          $(this).dialog("close");
        },
      },
    ],
    position: {
      my: "center",
      at: "center",
      of: window,
    },
    open: function () {
      // close dialog by clicking the overlay behind it
      $(".ui-widget-overlay").bind("click", function () {
        $("#my-dialog").dialog("close");
      });
    },
    create: function () {
      // style fix for WordPress admin
      $(".ui-dialog-titlebar-close").addClass("ui-button");
    },
  });

  // bind a button or a link to open the dialog
  //$('a.icon-dialog-link').click(function(e) {
  $svgFileList.on("click", "a", function (e) {
    e.preventDefault();
    var $this = $(this);
    var href = $this.attr("href");
    var $info = $(href);

    // Modify the title
    $info.dialog({
      title: $this.data("icon-class"),
    });

    // Modify the icon preview
    var $svgSource = $this.find(".icon-dialog-svg");
    if ($svgSource.length) {
      $("#icon-dialog-preview").html($svgSource.html());
    } else {
      $("#icon-dialog-preview").attr("class", $this.data("icon-class-full"));
    }
    $info.data("file", $this.data("file"));
    $info.data("nonce", $this.data("nonce"));
    $info.data("icon-class", $this.data("icon-class"));

    $info.dialog("open");
  });
  // ---- Bulk Sanitize (Tools tab) ----

  var $bulkBtn    = $('#jvm-rti-bulk-sanitize-btn');
  var $bulkProgress = $('#jvm-rti-bulk-progress');
  var $bulkBar    = $('#jvm-rti-bulk-bar-inner');
  var $bulkStatus = $('#jvm-rti-bulk-status');
  var $bulkErrors = $('#jvm-rti-bulk-errors');

  $bulkBtn.on('click', function () {
    $bulkBtn.prop('disabled', true);
    $bulkErrors.hide().html('');
    $bulkProgress.show();
    $bulkBar.css('width', '0%');
    $bulkStatus.text(jvm_richtext_icon_settings.text.bulk_sanitize_running);
    runBatch(0, []);
  });

  function runBatch(offset, allErrors) {
    $.post(
      jvm_richtext_icon_settings.ajax_url,
      {
        action: 'jvm-rich-text-icons-bulk-sanitize',
        nonce:  jvm_richtext_icon_settings.bulk_sanitize_nonce,
        offset: offset,
      },
      function (r) {
        if (!r.success) {
          $bulkStatus.text('Error: ' + (r.message || 'Unknown error'));
          $bulkBtn.prop('disabled', false);
          return;
        }

        var pct = r.total > 0 ? Math.round((r.processed / r.total) * 100) : 100;
        $bulkBar.css('width', pct + '%');
        $bulkStatus.text(r.processed + ' / ' + r.total);

        allErrors = allErrors.concat(r.errors || []);

        if (r.done) {
          $bulkBtn.prop('disabled', false);
          if (allErrors.length > 0) {
            var html = '<p><strong>' + jvm_richtext_icon_settings.text.bulk_sanitize_errors + '</strong></p><ul>';
            allErrors.forEach(function (e) {
              html += '<li>' + $('<span>').text(e).html() + '</li>';
            });
            html += '</ul>';
            $bulkErrors.html(html).show();
          }
          var doneMsg = jvm_richtext_icon_settings.text.bulk_sanitize_done.replace('%d', r.total);
          $bulkStatus.text(doneMsg);
        } else {
          runBatch(r.processed, allErrors);
        }
      },
      'json'
    );
  }

})(jQuery);
