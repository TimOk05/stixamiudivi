<?php get_header(); ?>
<main class="container section">
  <p><a class="underlined-link" href="<?php echo esc_url( home_url( '/' ) ); ?>">Стихами удиви · На главную</a></p>
  <?php if ( is_404() ) : ?>
    <h1>Страница не найдена</h1>
  <?php elseif ( have_posts() ) : ?>
    <?php while ( have_posts() ) : the_post(); ?>
      <article <?php post_class(); ?>>
        <?php if ( is_singular() ) : ?>
          <h1><?php the_title(); ?></h1>
          <?php the_content(); wp_link_pages(); ?>
        <?php else : ?>
          <h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
          <?php the_excerpt(); ?>
        <?php endif; ?>
      </article>
    <?php endwhile; ?>
    <?php the_posts_pagination(); ?>
  <?php endif; ?>
</main>
<?php get_footer(); ?>
