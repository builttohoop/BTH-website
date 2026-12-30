/* BTH unified conversion tracking
 *
 * Fires identical events to GA4, Meta Pixel, and TikTok Pixel.
 * Also pushes to dataLayer so GTM can pick them up if tags are configured there.
 *
 * Events:
 *   ViewContent      — on tier/addon/knee/mobility/bounce page load
 *   Lead             — NOT fired here. assets/bth-form.js fires it on the submitting
 *                      page once /api/subscribe confirms a real contact write, then
 *                      redirects to thank-you.html, which fires nothing. One fire per
 *                      real opt-in (BTH-GOAL-0032 removed this file's old submit
 *                      listener; 2026-10-06 moved the fire off thank-you.html, which
 *                      TikTok's in-app browser opens in a different browser).
 *   InitiateCheckout — on the owned Stripe Payment Link CTA (STRIPE_LINK_MAP), any
 *                      legacy Gumroad CTA link (kept live through the cutover parallel
 *                      window), OR any element carrying data-bth-checkout (e.g. coaching)
 *
 * PageView fires automatically from each pixel's base code in <head>.
 * Purchase is tracked server-side via the Mail OS Stripe/payment webhook.
 */
(function () {
  "use strict";

  window.dataLayer = window.dataLayer || [];

  var PRODUCT_MAP = {
    // Legacy Gumroad slugs — after the BTH-GOAL-0031 Stripe cutover only the Injury Bundle
    // still checks out on Gumroad (multi-file delivery pending); the rest cover old links.
    "stay-ready":        { name: "BTH Stay Ready ($27/mo)",        value: 27,    currency: "USD" },
    "bth-rise":          { name: "BTH Rise (12-Week Program)",     value: 97,    currency: "USD" },
    "bth-foundation":    { name: "BTH Foundation",                 value: 31.99, currency: "USD" },
    "hip-reset":         { name: "BTH Hip Reset",                value: 41.99, currency: "USD" },
    "knee-protection":   { name: "BTH Knee Protection",          value: 41.99, currency: "USD" },
    "ankle-rebuild":     { name: "BTH Ankle Strength Track",            value: 41.99, currency: "USD" },
    "skill-builder":     { name: "BTH Skill Builder",                    value: 41.99, currency: "USD" },
    "recovery-system":   { name: "BTH Recovery System",                 value: 41.99, currency: "USD" },
    "bth-injury-bundle": { name: "The Lower-Body Bundle",                  value: 79.99, currency: "USD" },
    // Old random slugs kept as aliases (legacy links / redirects still resolve to value).
    "thxqs":  { name: "BTH Stay Ready ($27/mo)",    value: 27,    currency: "USD" },
    "groedz": { name: "BTH Rise (12-Week Program)", value: 97,    currency: "USD" },
    "ecyzaa": { name: "BTH Foundation",             value: 31.99, currency: "USD" },
    "dwcyc":  { name: "BTH Hip Reset",            value: 41.99, currency: "USD" },
    "novpg":  { name: "BTH Knee Protection",      value: 41.99, currency: "USD" },
    "mtqyvi": { name: "BTH Ankle Strength Track",        value: 41.99, currency: "USD" },
    "axona":  { name: "BTH Skill Builder",                value: 41.99, currency: "USD" },
    "xbxhqc": { name: "BTH Recovery System",             value: 41.99, currency: "USD" },
    "esgvfq": { name: "The Lower-Body Bundle",              value: 79.99, currency: "USD" },
  };

  // Owned Stripe Payment Links (post-Gumroad cutover, BTH-GOAL-0026). Keyed by the
  // buy.stripe.com URL. Only fires InitiateCheckout on click-through; the Purchase is
  // confirmed server-side by the Mail OS Stripe webhook.
  var STRIPE_LINK_MAP = {
    "https://buy.stripe.com/4gMaEXbvh7nu1sccHJaAw00":
      { content_id: "stay-ready", content_name: "BTH Stay Ready ($27/mo)", content_type: "product", value: 27, currency: "USD" },
    "https://buy.stripe.com/8x228rczlePW2wg6jlaAw09":
      { content_id: "stay-ready-annual", content_name: "BTH Stay Ready Annual ($197/yr)", content_type: "product", value: 197, currency: "USD" },
    "https://buy.stripe.com/fZuaEX8j56jqfj24bdaAw01":
      { content_id: "bth-foundation", content_name: "BTH Foundation", content_type: "product", value: 31.99, currency: "USD" },
    "https://buy.stripe.com/00w3cv9n923agn64bdaAw02":
      { content_id: "bth-rise", content_name: "BTH Rise (12-Week Program)", content_type: "product", value: 97, currency: "USD" },
    "https://buy.stripe.com/00w28rbvhgY43AkgXZaAw03":
      { content_id: "hip-reset", content_name: "BTH Hip Reset", content_type: "product", value: 41.99, currency: "USD" },
    "https://buy.stripe.com/28E28rfLx8rygn65fhaAw04":
      { content_id: "knee-protection", content_name: "BTH Knee Protection", content_type: "product", value: 41.99, currency: "USD" },
    "https://buy.stripe.com/fZueVd7f1ePW1sc7npaAw05":
      { content_id: "ankle-rebuild", content_name: "BTH Ankle Strength Track", content_type: "product", value: 41.99, currency: "USD" },
    "https://buy.stripe.com/5kQ14nczlePWfj24bdaAw06":
      { content_id: "recovery-system", content_name: "BTH Recovery System", content_type: "product", value: 41.99, currency: "USD" },
    "https://buy.stripe.com/7sYaEX56T6jq5Is8rtaAw07":
      { content_id: "skill-builder", content_name: "BTH Skill Builder", content_type: "product", value: 41.99, currency: "USD" },
    // Staged ahead of the Injury Bundle cutover (checkout still on Gumroad until
    // multi-file delivery lands in Mail OS — BTH-0035/Codex):
    "https://buy.stripe.com/9B68wP8j5bDK9YI8rtaAw08":
      { content_id: "bth-injury-bundle", content_name: "The Lower-Body Bundle", content_type: "product", value: 79.99, currency: "USD" },
  };

  function stripePropsFromHref(href) {
    if (!href) return null;
    var base = String(href).split(/[?#]/)[0];
    return STRIPE_LINK_MAP[base] || STRIPE_LINK_MAP[href] || { content_id: "stripe-checkout", content_type: "product" };
  }

  // dataLayer `event` names, EXACTLY as the GTM container's custom-event triggers spell
  // them (verified against the live public payload, GTM-T9SFFTB7, 2026-10-27):
  // bth_view_content, bth_initiate_checkout, bth_lead. The old derivation
  // ("bth_" + lowercased name) produced bth_viewcontent / bth_initiatecheckout, which no
  // trigger listens for, so the GTM tags behind them never fired (DKT-0042).
  // Lead is pushed by assets/bth-form.js; Purchase by welcome.html.
  var GTM_EVENT_NAMES = {
    ViewContent:      "bth_view_content",
    InitiateCheckout: "bth_initiate_checkout",
    Lead:             "bth_lead",
  };

  function gtmEventName(eventName) {
    return GTM_EVENT_NAMES[eventName] ||
      "bth_" + String(eventName).replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/\s+/g, "_");
  }

  function fire(eventName, props) {
    props = props || {};

    // GA4
    try {
      if (window.gtag) window.gtag("event", eventName, props);
    } catch (e) {}

    // Meta Pixel
    try {
      if (window.fbq) window.fbq("track", eventName, props);
    } catch (e) {}

    // TikTok Pixel
    try {
      if (window.ttq) window.ttq.track(eventName, props);
    } catch (e) {}

    // GTM dataLayer (for any tags configured in the container)
    try {
      window.dataLayer.push({
        event:                gtmEventName(eventName),
        bth_event_name:       eventName,
        bth_content_id:       props.content_id       || null,
        bth_content_name:     props.content_name     || null,
        bth_content_type:     props.content_type     || null,
        bth_content_category: props.content_category || null,
        bth_value:            props.value            || null,
        bth_currency:         props.currency         || "USD",
      });
    } catch (e) {}
  }

  function slugFromHref(href) {
    var m = /gumroad\.com\/l\/([^?#\/]+)/i.exec(href || "");
    return m ? m[1] : null;
  }

  function productProps(slug) {
    var p = PRODUCT_MAP[slug];
    if (p) {
      return {
        content_id:   slug,
        content_name: p.name,
        content_type: "product",
        value:        p.value,
        currency:     p.currency,
      };
    }
    if (slug) {
      console.warn("[BTH] Unknown Gumroad slug:", slug, "— add it to PRODUCT_MAP in bth-tracking.js");
    }
    return { content_id: slug || "unknown", content_type: "product" };
  }

  // ViewContent — fires on product/info pages
  function fireViewContent() {
    var path = (window.location.pathname || "").toLowerCase();
    if (/\/(tier-[123]|addons|knee|mobility|bounce|coaching)(\.html|\/?$)/.test(path)) {
      var slug = (path.match(/\/([^\/]+?)(\.html)?$/) || [])[1] || "unknown";
      fire("ViewContent", {
        content_id:   slug,
        content_type: "product_group",
      });
    }
  }

  // InitiateCheckout — fires on any Gumroad link click
  function bindCheckoutClicks() {
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("a[href*='gumroad.com/l/']");
      if (!a) return;
      if (a.dataset.bthFired === "1") return;
      a.dataset.bthFired = "1";
      fire("InitiateCheckout", productProps(slugFromHref(a.href)));
      setTimeout(function () { delete a.dataset.bthFired; }, 2000);
    }, true);
  }

  // InitiateCheckout — fires on any owned/off-Gumroad CTA carrying data-bth-checkout.
  // Reads content from data attributes so it works without a Gumroad slug (coaching,
  // and any future owned Mail OS checkout). Attributes:
  //   data-bth-checkout            (presence = bind)
  //   data-bth-id / -name / -value / -currency
  function bindDataCheckoutClicks() {
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("[data-bth-checkout]");
      if (!a) return;
      if (a.dataset.bthFired === "1") return;
      a.dataset.bthFired = "1";
      var val = parseFloat(a.getAttribute("data-bth-value"));
      fire("InitiateCheckout", {
        content_id:   a.getAttribute("data-bth-id")   || "unknown",
        content_name: a.getAttribute("data-bth-name") || null,
        content_type: "product",
        value:        isNaN(val) ? null : val,
        currency:     a.getAttribute("data-bth-currency") || "USD",
      });
      setTimeout(function () { delete a.dataset.bthFired; }, 2000);
    }, true);
  }

  // InitiateCheckout — fires on any owned Stripe Payment Link click (buy.stripe.com).
  // This is the post-Gumroad membership checkout (join.html + any swapped CTAs).
  function bindStripeCheckoutClicks() {
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("a[href*='buy.stripe.com']");
      if (!a) return;
      if (a.dataset.bthFired === "1") return;
      a.dataset.bthFired = "1";
      fire("InitiateCheckout", stripePropsFromHref(a.href));
      setTimeout(function () { delete a.dataset.bthFired; }, 2000);
    }, true);
  }

  // Lead — fired by bth-form.js, NOT here: only after /api/subscribe confirms a real
  // contact write, on the submitting page, before the redirect to /thank-you.html
  // (which fires nothing since 2026-10-06). This file's old submit-side listener
  // double-counted (it fired on submit AND thank-you.html) and mis-fired on
  // invalid-email / 429 / network-fail submits; its legacy-embed (ml-*) detection
  // was already dead since the embeds were removed in BTH-GOAL-0027.
  // Removed in BTH-GOAL-0032.

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      fireViewContent();
      bindCheckoutClicks();
      bindStripeCheckoutClicks();
      bindDataCheckoutClicks();
    });
  } else {
    fireViewContent();
    bindCheckoutClicks();
    bindStripeCheckoutClicks();
    bindDataCheckoutClicks();
  }
})();
