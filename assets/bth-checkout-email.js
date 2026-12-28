/* Built to Hoop: optional email box for the Stay Ready buttons.
 *
 * Same behavior as the box on join.html (approval #70a), for pages with more than one Stay Ready
 * button. Markup: one [data-bth-checkout-email] wrapper holding an email input and a
 * [data-bth-checkout-note] line. A valid address is
 *   1. added as ?prefilled_email= to every Stay Ready payment link on the page, and
 *   2. posted once to Mail OS as source=checkout_intent (no sequence, no Lead pixel).
 *
 * RULES
 * - Never gates a button. Empty, invalid or a network failure leaves checkout as it was.
 * - Stay Ready links only. The abandoned-checkout email names Stay Ready at $27/month, so naming a
 *   buyer of any other product here would send them the wrong email.
 */
(function () {
  "use strict";
  var ENDPOINT = "https://bth-mail-os.tyrell-38b.workers.dev/api/subscribe";
  var STAY_READY = [
    "https://buy.stripe.com/4gMaEXbvh7nu1sccHJaAw00", // monthly
    "https://buy.stripe.com/8x228rczlePW2wg6jlaAw09"  // annual
  ];

  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || ""); }

  function clickRec() {
    try {
      var r = JSON.parse(window.localStorage.getItem("bth_click") || "null");
      if (r && r.ts && Date.now() - r.ts <= 90 * 864e5) return r;
    } catch (e) {}
    return null;
  }

  function gaCid() {
    try {
      var m = document.cookie.match(/(?:^|;\s*)_ga=([^;]+)/);
      if (!m) return "";
      var p = decodeURIComponent(m[1]).split(".");
      if (p.length < 4) return "";
      var a = p[p.length - 2], b = p[p.length - 1];
      return (/^\d{1,20}$/.test(a) && /^\d{1,20}$/.test(b)) ? a + "." + b : "";
    } catch (e) { return ""; }
  }

  function isStayReady(a) {
    return !!a && STAY_READY.indexOf(String(a.href).split(/[?#]/)[0]) !== -1;
  }

  function wire() {
    var box = document.querySelector("[data-bth-checkout-email]");
    var input = box && box.querySelector('input[type="email"]');
    var note = box && box.querySelector("[data-bth-checkout-note]");
    if (!input || !note) return;
    var defaultNote = note.textContent;
    var lastPosted = "";
    var timer = null;

    function setPrefill(email) {
      var links = document.querySelectorAll('a[href*="buy.stripe.com"]');
      for (var i = 0; i < links.length; i++) {
        if (!isStayReady(links[i])) continue;
        try {
          var u = new URL(links[i].href);
          if (email) u.searchParams.set("prefilled_email", email);
          else u.searchParams.delete("prefilled_email");
          links[i].href = u.toString();
        } catch (e) {}
      }
    }

    // The shared typo guard (assets/bth-form.js, #74a). Hint only.
    function typoHint(v) {
      var sug = window.BTHTypo && window.BTHTypo.suggest && window.BTHTypo.suggest(v);
      if (!sug) return false;
      note.textContent = "Did you mean " + sug.fixed + "? ";
      var yes = document.createElement("button");
      yes.type = "button";
      yes.className = "checkout-email-yes";
      yes.textContent = "Yes, use that";
      yes.addEventListener("click", function () { input.value = sug.fixed; capture(); });
      note.appendChild(yes);
      return true;
    }

    function post(v) {
      var key = v.toLowerCase();
      if (key === lastPosted) return;
      lastPosted = key;
      var fd = new FormData();
      fd.append("email", v);
      fd.append("source", "checkout_intent");
      fd.append("consent_version", "bth-checkout-intent-v1");
      fd.append("signup_url", String(window.location.href || "").split("#")[0]);
      // BTH-0090 (approval #126): JS proof for the Mail OS bot check, ms since page load.
      try { fd.append("bth_elapsed", String(Math.round(window.performance.now()))); } catch (e) {}
      var cid = gaCid();
      if (cid) fd.append("ga_client_id", cid);
      var rec = clickRec();
      if (rec) {
        if (rec.gclid) fd.append("gclid", rec.gclid);
        if (Date.now() - rec.ts <= 30 * 864e5) {
          ["utm_term", "utm_campaign", "utm_source", "utm_medium"].forEach(function (k) {
            if (rec[k]) fd.append(k, rec[k]);
          });
        }
      }
      fetch(ENDPOINT, { method: "POST", body: fd, keepalive: true })
        .then(function (res) { return res.ok ? res.json().catch(function () { return {}; }) : {}; })
        .then(function (data) {
          // Never sets bth_lead: checkout intent is not a Lead conversion.
          if (data && data.lead_ref) {
            try { window.localStorage.setItem("bth_lead_ref", String(data.lead_ref)); } catch (e) {}
          }
        })
        .catch(function () { lastPosted = ""; });
    }

    function capture() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      var v = String(input.value || "").trim();
      if (!validEmail(v)) { setPrefill(""); note.textContent = defaultNote; return; }
      if (typoHint(v)) { setPrefill(""); return; }
      setPrefill(v);
      note.textContent = "✓ Set. Checkout will use this email.";
      post(v);
    }

    input.addEventListener("input", function () {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(capture, 700);
    });
    input.addEventListener("blur", capture);
    // Some phones do not blur the field when a link is tapped, so a quick tap would leave without
    // the address. Capture again on the tap itself, before the browser follows the link.
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href*="buy.stripe.com"]');
      if (isStayReady(a) && input.value) capture();
    }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
