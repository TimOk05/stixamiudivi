<!doctype html>
<html <?php if ( is_front_page() ) { echo 'lang="ru"'; } else { language_attributes(); } ?>>
<head>
  <meta charset="<?php bloginfo( 'charset' ); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <?php if ( is_front_page() ) : ?>
    <meta name="theme-color" content="#4f2d47">
    <meta name="description" content="<?php echo esc_attr( stihi_data()['description'] ); ?>">
    <meta property="og:title" content="<?php echo esc_attr( stihi_data()['og_title'] ); ?>">
    <meta property="og:description" content="<?php echo esc_attr( stihi_data()['og_description'] ); ?>">
    <meta property="og:image" content="<?php echo esc_url( get_theme_file_uri( 'public/og.png' ) ); ?>">
    <meta property="og:locale" content="ru_RU">
  <?php endif; ?>
  <?php if ( ! has_site_icon() ) : ?>
    <link rel="icon" type="image/svg+xml" href="<?php echo esc_url( get_theme_file_uri( 'public/favicon.svg' ) ); ?>">
  <?php endif; ?>
  <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
