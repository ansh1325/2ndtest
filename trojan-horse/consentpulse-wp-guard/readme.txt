=== ConsentPulse Guard — Optional WordPress Connector for ConsentPulse ===
Contributors: consentpulse
Tags: google consent mode, gdpr, cookiebot alternative, google tag manager, gpc
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later

Optional free WordPress connector feeding automated Consent Mode v2 & drift checks into ConsentPulse (https://consentpulse.app/integrations).

== Description ==
WordPress theme updates and tag plugins frequently load `gtm.js` or `gtag.js` before `gtag('consent', 'default')`, silently wiping out Google Ads conversion modeling and EEA remarketing audiences under June 2026+ enforcement.

ConsentPulse Guard is an optional additive `/integrations` connector that injects all 4 required Consent Mode v2 signals (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`, plus `wait_for_update`) at `wp_head` priority `-999`, exposes `/.well-known/gpc.json`, and links one-click into ConsentPulse's continuous monitoring SaaS dashboard.
