// Shared by the consultation and contact forms. Each page keeps its own HighLevel workflow.
(function () {
  'use strict';
  var form = document.querySelector('form[data-webhook]');
  if (!form) return;
  var consult = form.id === 'consultForm';
  var button = form.querySelector('button[type="submit"]');
  var label = button.textContent;
  var success = document.getElementById(consult ? 'formSuccess' : 'cfSuccess');
  var error = document.getElementById(consult ? 'formError' : 'cfError');
  var message = error.querySelector('[data-error-message]');
  var fallback = message.textContent;
  var loadedAt = Date.now();
  var interacted = false;
  var busy = false;
  var rateKey = 'lc_inquiry_v2_' + form.id;
  var blockedDomains = new Set([
    'mailinator.com', 'guerrillamail.com', 'tempmail.com', 'tempmail.net', '10minutemail.com',
    'yopmail.com', 'trashmail.com', 'sharklasers.com', 'spam4.me', 'dispostable.com',
    'throwawaymail.com', 'fakeinbox.com', 'getairmail.com', 'maildrop.cc', 'mintemail.com',
    'tempr.email', 'emailondeck.com', 'dropmail.me', 'example.com', 'test.com'
  ]);
  // Apply link and solicitation rules only to free text. A real email contains a domain.
  var spam = [
    /https?:\/\/|www\.|\[url=|<a\s+href|\.(com|net|org|io|biz|info|ru|cn|xyz|top|club|site)\b/i,
    /\b(seo|backlink|rank.{0,4}(higher|website|google)|guest post|link.?building|website.{0,15}(redesign|build|design|service))\b/i,
    /\b(bitcoin|crypto(?:currency)?|forex|investment opportunity|business proposal|loan offer|free trial|wire transfer|inheritance)\b/i,
    /\b(viagra|cialis|casino|porn|escort|adult site|make money|earn (extra|fast)|passive income|click here|act now|limited time offer|congratulations you|exclusive offer|risk.?free)\b/i,
    /\b(ceo|founder|marketing director)\b.{0,40}\b(reach|contact|outreach|interested|opportunity)\b/i
  ];

  function recent() {
    try {
      return JSON.parse(localStorage.getItem(rateKey) || '[]').filter(function (t) {
        return typeof t === 'number' && Date.now() - t < 3600000;
      });
    } catch (_) { return []; }
  }

  function fail(reason, field) {
    message.textContent = reason || fallback;
    error.style.display = 'block';
    error.classList.add('error');
    (field ? form.elements[field] : error).focus();
  }

  function isTrap(field) {
    if (!field.value.trim()) return false;
    // Some browsers enter a company name even with autocomplete off.
    for (var selector of [':autofill', ':-webkit-autofill']) {
      try { if (field.matches(selector)) return false; } catch (_) {}
    }
    return true;
  }

  function validate(data) {
    var names = consult ? ['full_name'] : ['first_name', 'last_name'];
    for (var field of names) {
      var value = data[field];
      if (!/\p{L}/u.test(value) || /[\d@<>]|https?:|www\./i.test(value) || value.length > 100) {
        fail('Please check your name and try again.', field);
        return false;
      }
    }
    var digits = data.phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    if (!/^[2-9]\d{9}$/.test(digits) || /^(\d)\1{9}$/.test(digits) || /[a-z]/i.test(data.phone)) {
      fail('Please enter a 10-digit phone number with the area code.', 'phone');
      return false;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(data.email) ||
        blockedDomains.has(data.email.split('@')[1].toLowerCase())) {
      fail('Please enter an email address where we can reach you.', 'email');
      return false;
    }
    var notes = consult ? 'symptoms' : 'message';
    var text = names.concat(notes).map(function (k) { return data[k]; }).join('\n');
    if (spam.some(function (pattern) { return pattern.test(text); })) {
      fail('Please remove any links or promotional text and try again.', notes);
      return false;
    }
    return true;
  }

  ['focusin', 'input', 'pointerdown', 'keydown'].forEach(function (name) {
    form.addEventListener(name, function () { interacted = true; }, { once: true });
  });
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (busy) return;
    error.style.display = 'none';
    if (!form.reportValidity()) return;
    if (isTrap(form.elements.website) || isTrap(form.elements.company) ||
        (!interacted && Date.now() - loadedAt < 3000)) {
      return fail('We couldn’t verify this submission.');
    }
    var data = {};
    new FormData(form).forEach(function (v, k) {
      if (k !== 'website' && k !== 'company') data[k] = v.trim();
    });
    if (!validate(data)) return;
    var log = recent();
    if (log.length >= 3 || (log.length && Date.now() - log[log.length - 1] < 60000)) {
      return fail('A request was sent recently. Please wait before sending another.');
    }

    if (consult) {
      var parts = data.full_name.split(/\s+/);
      data.first_name = parts.shift();
      data.last_name = parts.join(' ');
      data.source = 'Auto Accident Landing - lifechargechiropractic.com';
    } else {
      data.full_name = data.first_name + ' ' + data.last_name;
      data.preferred_contact = 'Phone';
      data.source = 'Contact Form - lifechargechiropractic.com/contact-us/';
      data.tag = 'contact-form-general';
    }
    data.page_url = window.location.href;
    data.referrer = document.referrer || '';
    data.submitted_at = new Date().toISOString();
    data.fill_time_seconds = Math.round((Date.now() - loadedAt) / 1000);

    busy = button.disabled = true;
    button.textContent = 'Sending...';
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 20000);
    try {
      var response = await fetch(form.dataset.webhook, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: controller.signal, redirect: 'error'
      });
      var type = response.headers.get('content-type') || '';
      if (!response.ok || type.includes('text/html')) throw new Error('Request rejected');
      if (type.includes('application/json') && response.status !== 204) {
        var result = await response.json();
        if (result && (result.success === false || result.error || result.statusCode >= 400 ||
            /^(error|fail|failed|failure)$/i.test(result.status))) {
          throw new Error('Request rejected');
        }
      }
    } catch (_) {
      busy = button.disabled = false;
      button.textContent = label;
      return fail();
    } finally {
      clearTimeout(timer);
    }

    // Only an accepted submission can consume the limit, show success, or count as a lead.
    try { localStorage.setItem(rateKey, JSON.stringify(log.concat(Date.now()))); } catch (_) {}
    form.style.display = 'none';
    success.classList.add('success');
    success.style.display = 'block';
    success.focus();
    if (window.gtag) window.gtag('event', 'generate_lead', { form_name: consult ? 'auto_accident_consult' : 'contact_us' });
    if (window.lifeChargeMeta) window.lifeChargeMeta.track('Lead');
  });
  button.disabled = false;
})();
