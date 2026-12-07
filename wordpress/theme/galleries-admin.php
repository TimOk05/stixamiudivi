<?php
defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', function () {
    add_theme_page( 'Галереи сайта', 'Галереи сайта', 'edit_theme_options', 'stihi-galleries', 'stihi_galleries_screen' );
} );

add_action( 'admin_enqueue_scripts', function ( $hook ) {
    if ( 'appearance_page_stihi-galleries' === $hook ) {
        wp_enqueue_media();
        wp_enqueue_script( 'stihi-galleries', get_theme_file_uri( 'galleries-admin.js' ), array( 'media-editor' ), wp_get_theme()->get( 'Version' ), true );
    }
} );

function stihi_gallery_names() {
    return array( 'works' => 'Новые работы', 'reviews' => 'Отзывы' );
}

function stihi_gallery_admin_url( $gallery ) {
    return add_query_arg( array( 'page' => 'stihi-galleries', 'gallery' => $gallery ), admin_url( 'themes.php' ) );
}

function stihi_galleries_screen() {
    $names = stihi_gallery_names();
    $gallery = sanitize_key( $_GET['gallery'] ?? 'works' );
    if ( ! isset( $names[ $gallery ] ) ) {
        $gallery = 'works';
    }
    ?>
    <div class="wrap">
      <h1>Галереи сайта</h1>
      <?php if ( isset( $_GET['saved'] ) ) : ?>
        <div class="notice notice-success"><p>Галерея сохранена.</p></div>
      <?php endif; ?>
      <nav class="nav-tab-wrapper">
        <?php foreach ( $names as $key => $label ) : ?>
          <a class="nav-tab <?php echo $key === $gallery ? 'nav-tab-active' : ''; ?>" href="<?php echo esc_url( stihi_gallery_admin_url( $key ) ); ?>"><?php echo esc_html( $label ); ?></a>
        <?php endforeach; ?>
      </nav>
      <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" id="stihi-gallery-editor">
        <input type="hidden" name="action" value="stihi_save_gallery">
        <input type="hidden" name="gallery" value="<?php echo esc_attr( $gallery ); ?>">
        <?php wp_nonce_field( 'stihi_gallery_' . $gallery ); ?>
        <?php if ( 'works' === $gallery ) : ?>
          <p>Для страниц одного стихотворения укажите одинаковый номер работы и поставьте их подряд.</p>
        <?php endif; ?>
        <p><button class="button" type="button" data-action="add">Добавить фотографии</button></p>
        <table class="widefat striped">
          <thead><tr><th>Фото</th><th>Описание</th><?php if ( 'works' === $gallery ) : ?><th>№ работы</th><?php endif; ?><th>Действия</th></tr></thead>
          <tbody>
          <?php foreach ( stihi_gallery_items( $gallery ) as $item ) {
              stihi_gallery_row( $gallery, $item );
          } ?>
          </tbody>
        </table>
        <template id="stihi-gallery-row"><?php stihi_gallery_row( $gallery, null ); ?></template>
        <input type="hidden" name="items" value="">
        <?php submit_button( 'Сохранить галерею' ); ?>
      </form>
    </div>
    <?php
}

function stihi_gallery_row( $gallery, $item ) {
    ?>
    <tr data-source="<?php echo esc_attr( $item['source'] ?? '' ); ?>">
      <td><img width="66" height="66" style="object-fit:cover" loading="lazy" alt="" <?php if ( $item ) : ?>src="<?php echo esc_url( stihi_image_url( $item['source'] ) ); ?>"<?php endif; ?>></td>
      <td><input data-field="alt" aria-label="Описание фото" class="regular-text" value="<?php echo esc_attr( $item['alt'] ?? '' ); ?>"></td>
      <?php if ( 'works' === $gallery ) : ?>
        <td><input data-field="work" aria-label="Номер работы" type="number" min="1" class="small-text" required value="<?php echo (int) ( $item['work'] ?? 1 ); ?>"></td>
      <?php endif; ?>
      <td><button class="button" type="button" data-action="replace">Заменить</button>
        <button class="button" type="button" data-action="up" aria-label="Переместить выше">↑</button>
        <button class="button" type="button" data-action="down" aria-label="Переместить ниже">↓</button>
        <button class="button-link-delete" type="button" data-action="remove">Убрать</button></td>
    </tr>
    <?php
}

add_action( 'admin_post_stihi_save_gallery', function () {
    $gallery = sanitize_key( $_POST['gallery'] ?? '' );
    if ( ! current_user_can( 'edit_theme_options' ) || ! isset( stihi_gallery_names()[ $gallery ] ) ) {
        wp_die( 'Недостаточно прав.' );
    }
    check_admin_referer( 'stihi_gallery_' . $gallery );
    $submitted = json_decode( wp_unslash( $_POST['items'] ?? '' ), true );
    if ( ! is_array( $submitted ) ) {
        wp_die( 'Не удалось прочитать список. Обновите страницу и повторите сохранение.' );
    }
    $bundled = array_column( stihi_data()['galleries'][ $gallery ], 'source' );
    $rows = array();
    foreach ( $submitted as $row ) {
        $source = (string) ( $row['source'] ?? '' );
        if ( ! in_array( $source, $bundled, true ) && ! ( ctype_digit( $source ) && wp_attachment_is_image( (int) $source ) ) ) {
            wp_die( 'Одно из изображений недоступно. Уберите его или выберите замену.' );
        }
        $rows[] = array( 'source' => $source, 'alt' => sanitize_text_field( $row['alt'] ?? '' ), 'work' => max( 1, (int) ( $row['work'] ?? 1 ) ) );
    }
    set_theme_mod( 'stihi_gallery_' . $gallery, $rows );
    wp_safe_redirect( add_query_arg( 'saved', '1', stihi_gallery_admin_url( $gallery ) ) );
    exit;
} );
