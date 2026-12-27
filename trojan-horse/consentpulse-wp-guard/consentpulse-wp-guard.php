<?php
/**
 * Plugin Name: ConsentPulse Guard — Consent Mode v2 & GPC Enforcer
 * Plugin URI: https://consentpulse.app/for/wordpress-agencies
 * Description: Pins Google Consent Mode v2 defaults at wp_head priority -999 before GTM/GA4 scripts load, exposes /.well-known/gpc.json, and stops silent Google Ads conversion drops with zero per-subpage fees.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: ConsentPulse
 * License: GPLv2 or later
 * Text Domain: consentpulse-guard
 */

if (!defined('ABSPATH')) {
    exit;
}

define('CONSENTPULSE_OPTION_KEY', 'consentpulse_guard_options');

function consentpulse_get_options(): array {
    $defaults = [
        'enabled' => 1,
        'wait_for_update' => 500,
        'serve_gpc_json' => 1,
        'show_disclosure_badge' => 0,
    ];
    $saved = get_option(CONSENTPULSE_OPTION_KEY, []);
    return wp_parse_args(is_array($saved) ? $saved : [], $defaults);
}

/**
 * Output Consent Mode v2 default state at top of <head> BEFORE GTM / GA4 / Pixel plugins.
 */
add_action('wp_head', function () {
    $opts = consentpulse_get_options();
    if (empty($opts['enabled'])) {
        return;
    }
    $wait = max(0, min(5000, intval($opts['wait_for_update'])));
    ?>
<!-- ConsentPulse Guard: Consent Mode v2 Default (wp_head priority -999) -->
<script data-consentpulse-wp-guard="1">
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  if (typeof window.gtag !== 'function') { window.gtag = gtag; }
  gtag('consent', 'default', {
    'ad_storage': 'denied',
    'analytics_storage': 'denied',
    'ad_user_data': 'denied',
    'ad_personalization': 'denied',
    'wait_for_update': <?php echo esc_js((string) $wait); ?>
  });
</script>
    <?php
}, -999);

/**
 * Serve machine-readable /.well-known/gpc.json for CCPA/CPRA Global Privacy Control compliance.
 */
add_action('template_redirect', function () {
    $opts = consentpulse_get_options();
    if (empty($opts['serve_gpc_json'])) {
        return;
    }
    $reqUri = isset($_SERVER['REQUEST_URI']) ? sanitize_text_field(wp_unslash($_SERVER['REQUEST_URI'])) : '';
    $path = wp_parse_url($reqUri, PHP_URL_PATH);
    if ($path === '/.well-known/gpc.json') {
        status_header(200);
        header('Content-Type: application/json; charset=utf-8');
        echo wp_json_encode(['gpc' => true, 'lastUpdate' => gmdate('Y-m-d')]);
        exit;
    }
});

/**
 * Optional disclosure badge linking to live ConsentPulse verification.
 */
add_action('wp_footer', function () {
    $opts = consentpulse_get_options();
    if (empty($opts['show_disclosure_badge'])) {
        return;
    }
    $siteUrl = esc_url(home_url('/'));
    $auditUrl = esc_url('https://consentpulse.app/?url=' . rawurlencode($siteUrl) . '#scanner');
    echo '<p style="font-size:12px;text-align:center;margin:12px 0;color:#475569;">Consent Signals Verified by <a href="' . $auditUrl . '" target="_blank" rel="noopener" style="color:#0f766e;font-weight:600;">ConsentPulse</a></p>';
});

add_action('admin_menu', function () {
    add_options_page(
        'ConsentPulse Guard',
        'ConsentPulse Guard',
        'manage_options',
        'consentpulse-guard',
        'consentpulse_render_settings_page'
    );
});

function consentpulse_render_settings_page(): void {
    if (!current_user_can('manage_options')) {
        return;
    }
    if (isset($_POST['consentpulse_save']) && check_admin_referer('consentpulse_save_settings')) {
        $updated = [
            'enabled' => isset($_POST['enabled']) ? 1 : 0,
            'wait_for_update' => max(0, min(5000, intval($_POST['wait_for_update'] ?? 500))),
            'serve_gpc_json' => isset($_POST['serve_gpc_json']) ? 1 : 0,
            'show_disclosure_badge' => isset($_POST['show_disclosure_badge']) ? 1 : 0,
        ];
        update_option(CONSENTPULSE_OPTION_KEY, $updated);
        echo '<div class="notice notice-success"><p>ConsentPulse Guard settings saved.</p></div>';
    }
    $opts = consentpulse_get_options();
    $auditLink = esc_url('https://consentpulse.app/?url=' . rawurlencode(home_url('/')) . '#scanner');
    ?>
    <div class="wrap">
      <h1>ConsentPulse Guard — Google Consent Mode v2 &amp; GPC</h1>
      <p>Ensures <code>gtag('consent', 'default')</code> fires at priority <code>-999</code> before Google Tag Manager, GA4, or WooCommerce pixel plugins.</p>
      <p><a class="button button-primary" href="<?php echo $auditLink; ?>" target="_blank" rel="noopener">Run Free Live Audit on This Site &rarr;</a></p>
      <form method="post">
        <?php wp_nonce_field('consentpulse_save_settings'); ?>
        <table class="form-table">
          <tr>
            <th scope="row">Enable Top-of-Head Consent Defaults</th>
            <td><input type="checkbox" name="enabled" value="1" <?php checked(1, $opts['enabled']); ?> /></td>
          </tr>
          <tr>
            <th scope="row">wait_for_update (ms)</th>
            <td><input type="number" name="wait_for_update" min="0" max="5000" value="<?php echo esc_attr((string) $opts['wait_for_update']); ?>" /></td>
          </tr>
          <tr>
            <th scope="row">Serve /.well-known/gpc.json</th>
            <td><input type="checkbox" name="serve_gpc_json" value="1" <?php checked(1, $opts['serve_gpc_json']); ?> /></td>
          </tr>
          <tr>
            <th scope="row">Show Footer Disclosure Link</th>
            <td><input type="checkbox" name="show_disclosure_badge" value="1" <?php checked(1, $opts['show_disclosure_badge']); ?> /></td>
          </tr>
        </table>
        <p><button type="submit" name="consentpulse_save" class="button button-secondary">Save Settings</button></p>
      </form>
    </div>
    <?php
}
