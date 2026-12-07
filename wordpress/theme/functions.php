<?php
defined( 'ABSPATH' ) || exit;

function stihi_data() {
    static $data;
    if ( null === $data ) {
        $data = json_decode( file_get_contents( get_theme_file_path( 'content.json' ) ), true );
    }
    return $data;
}

add_action( 'after_setup_theme', function () {
    add_theme_support( 'title-tag' );
    add_theme_support( 'html5', array( 'style', 'script' ) );
} );

add_filter( 'pre_get_document_title', function ( $title ) {
    return is_front_page() ? stihi_data()['title'] : $title;
} );

add_action( 'wp_enqueue_scripts', function () {
    $previous = array();
    $version = wp_get_theme()->get( 'Version' );
    foreach ( stihi_data()['styles'] as $name ) {
        $handle = 'stihi-' . basename( $name, '.css' );
        wp_enqueue_style( $handle, get_theme_file_uri( 'public/' . $name ), $previous, $version );
        $previous = array( $handle );
    }
    if ( is_front_page() ) {
        wp_enqueue_script( 'stihi-site', get_theme_file_uri( 'public/site.js' ), array(), $version, true );
    }
} );

function stihi_inline_html( $value ) {
    return wp_kses( $value, array( 'br' => array(), 'em' => array(), 'strong' => array() ) );
}

function stihi_text( $key ) {
    $default = stihi_data()['fields'][ $key ]['value'];
    echo stihi_inline_html( get_theme_mod( 'stihi_' . $key, $default ) );
}

add_action( 'customize_register', function ( $customizer ) {
    $customizer->add_panel( 'stihi_content', array( 'title' => 'Стихами удиви — тексты и цены', 'priority' => 20 ) );
    foreach ( stihi_data()['sections'] as $id => $label ) {
        $customizer->add_section( 'stihi_' . $id, array( 'title' => $label, 'panel' => 'stihi_content' ) );
    }
    foreach ( stihi_data()['fields'] as $key => $field ) {
        $id = 'stihi_' . $key;
        $customizer->add_setting( $id, array(
            'default' => $field['value'],
            'sanitize_callback' => 'stihi_inline_html',
        ) );
        $customizer->add_control( $id, array(
            'section' => 'stihi_' . $field['section'], 'label' => $field['label'],
            'type' => $field['type'],
        ) );
    }
} );

function stihi_gallery_items( $gallery ) {
    return get_theme_mod( 'stihi_gallery_' . $gallery, stihi_data()['galleries'][ $gallery ] );
}

function stihi_image_url( $source ) {
    if ( ctype_digit( (string) $source ) ) {
        return wp_get_attachment_image_url( (int) $source, 'full' );
    }
    return get_theme_file_uri( 'public/' . $source );
}

function stihi_gallery( $gallery ) {
    $items = array();
    foreach ( stihi_gallery_items( $gallery ) as $item ) {
        $item['url'] = stihi_image_url( $item['source'] );
        if ( $item['url'] ) {
            $items[] = $item;
        }
    }
    $counts = array_count_values( array_column( $items, 'work' ) );
    $pages = array();
    foreach ( $items as $index => $item ) {
        $src = esc_url( $item['url'] );
        $alt = esc_attr( $item['alt'] );
        if ( 'works' === $gallery ) {
            $work = (int) $item['work'];
            $page = ( $pages[ $work ] ?? 0 ) + 1;
            $pages[ $work ] = $page;
            $total = $counts[ $work ];
            $class = 'works-gallery-tile' . ( 1 === $page ? ' works-gallery-tile--new-work' : '' );
            echo '<button class="' . $class . '" type="button" data-work="' . $work . '" data-page="' . $page . '/' . $total . '" data-work-src="' . $src . '" data-work-alt="' . $alt . '" aria-label="Открыть работу ' . $work . ', страница ' . $page . ' из ' . $total . '">';
        } else {
            echo '<button class="review-tile" type="button" data-review-src="' . $src . '" data-review-alt="' . $alt . '" aria-label="Открыть отзыв ' . ( $index + 1 ) . '"' . ( $index >= 8 ? ' hidden' : '' ) . '>';
        }
        echo '<img src="' . $src . '" alt="' . $alt . '" loading="lazy"></button>' . "\n";
    }
}

if ( is_admin() ) {
    require_once __DIR__ . '/galleries-admin.php';
}
