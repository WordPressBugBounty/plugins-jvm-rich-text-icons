<?php
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
    exit;
}

// Remove any uploaded icon files, and the copies made for the native Icon block
$upload = wp_upload_dir();
foreach (['/jvm-rich-text-icons/', '/jvm-rich-text-icons-native/'] as $folder) {
    $upload_dir_files = $upload['basedir'].$folder;

    if (is_dir($upload_dir_files)) {
        $files = glob($upload_dir_files . '*', GLOB_MARK);
        foreach ($files as $file) {
            if (!is_dir($file)) {
                unlink($file);
            }
        }
        rmdir($upload_dir_files);
    }
}
delete_transient('jvm_rti_native_icons_v1');
delete_transient('jvm_rti_css_v1');

// Delete the settings
delete_option('jvm-rich-text-icons');
delete_option('jvm_richtext_icons_activated');
delete_option('jvm_richtext_icons_review_dismissed');
delete_option('jvm_rti_content_version');
delete_option('jvm_rti_migration_offset');
