const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/inquiry-forms.js'), 'utf8');

function harness(consult, storage = new Map()) {
  const values = { phone: '(615) 555-0151', email: 'form+qa@sample.com', website: '', company: '',
    ...(consult ? { full_name: 'Alex De León', symptoms: '', accident_date: '' }
      : { first_name: 'Alex', last_name: 'De León', message: '', reason: 'General inquiry' }) };
  const calls = [], metrics = [], listeners = {};
  const node = () => ({ style: {}, classList: { add() {} }, focus() {} });
  const button = { disabled: true, textContent: 'Submit' };
  const error = { ...node(), querySelector: () => ({ textContent: 'Unable to confirm' }) };
  const success = node();
  const form = {
    ...node(), id: consult ? 'consultForm' : 'contactForm', dataset: { webhook: 'https://example.invalid' },
    elements: Object.fromEntries(Object.keys(values).map(k => [k, {
      ...node(), get value() { return values[k]; }, matches: () => false
    }])),
    querySelector: () => button, reportValidity: () => true,
    addEventListener(key, fn) { listeners[key] = fn; }
  };
  let respond = () => Response.json({ success: true });
  vm.runInNewContext(source, {
    document: { querySelector: () => form, getElementById: id => id.endsWith('Success') ? success : error },
    window: { location: { href: 'https://example.invalid/' }, gtag: (...args) => metrics.push(args) },
    localStorage: { getItem: key => storage.get(key), setItem: (key, val) => storage.set(key, val) },
    FormData: class { forEach(fn) { for (const [k, v] of Object.entries(values)) fn(v, k); } },
    fetch(url, opts) {
      assert.equal(url, form.dataset.webhook);
      assert.equal(opts.method, 'POST');
      calls.push(JSON.parse(opts.body));
      return respond();
    }, AbortController, setTimeout, clearTimeout
  });
  listeners.input();
  return { button, calls, error, metrics, success, values, respond: fn => { respond = fn; },
    submit: () => listeners.submit({ preventDefault() {} }) };
}

test('the two live forms still have separate workflow destinations and a non-GET fallback', () => {
  const destinations = ['auto-accident-consultation', 'contact-us'].map(route => {
    const html = fs.readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(html, /<form[^>]*method="post"/);
    assert.match(html, /src="\/assets\/js\/inquiry-forms\.js/);
    assert.doesNotMatch(html, /silentDrop/);
    return html.match(/data-webhook="([^"]+)"/)[1];
  });
  assert.equal(new Set(destinations).size, 2);
});

for (const consult of [true, false]) {
  const name = consult ? 'consultation' : 'contact';
  test(name + ' accepts ordinary email domains and preserves the CRM fields', async () => {
    for (const host of ['sample.com', 'sample.net', 'sample.org', 'sample.io', 'sample.health']) {
      const h = harness(consult);
      h.values.email = 'form+qa@' + host;
      await h.submit();
      assert.equal(h.calls.length, 1);
      const body = h.calls[0];
      assert.equal(body.email, h.values.email);
      assert.equal(body.phone, h.values.phone);
      assert.equal(body.full_name, 'Alex De León');
      assert.equal(body.first_name, 'Alex');
      assert.equal(body.last_name, 'De León');
      assert.equal('company' in body || 'website' in body, false);
      if (consult) {
        assert.equal(body.accident_date, '');
        assert.equal(body.symptoms, '');
        assert.match(body.source, /^Auto Accident/);
      } else {
        assert.equal(body.tag, 'contact-form-general');
        assert.equal(body.reason, 'General inquiry');
      }
      assert.equal(h.success.style.display, 'block');
      assert.deepEqual(JSON.parse(JSON.stringify(h.metrics)), [['event', 'generate_lead',
        {form_name: consult ? 'auto_accident_consult' : 'contact_us'}]]);
    }
  });

  test(name + ' rejects invalid fields or spam visibly, with no success, throttle or conversion', async () => {
    const store = new Map();
    for (const change of [{ email: 'no-at-sign' }, { email: 'test@mailinator.com' }, { phone: '555' },
        { website: 'link' }, { company: 'spam' }, { [consult ? 'symptoms' : 'message']: 'https://spam.invalid' }]) {
      const h = harness(consult, store);
      Object.assign(h.values, change);
      await h.submit();
      assert.equal(h.calls.length, 0);
      assert.equal(h.error.style.display, 'block');
      assert.equal(h.button.disabled, false);
      assert.notEqual(h.success.style.display, 'block');
      assert.equal(h.metrics.length, 0);
    }
    assert.equal(store.size, 0);
  });

  test(name + ' recovers from failed requests and only counts an accepted response once', async () => {
    const store = new Map();
    const h = harness(consult, store);
    for (const fail of [() => { throw Error('offline'); }, () => new Response('', {status: 503}),
        () => Response.json({success: false}), () => Response.json({error: 'inactive'}),
        () => new Response('Unavailable', {headers: {'Content-Type': 'text/html'}}),
        () => Response.json({status: 'Error'})]) {
      h.respond(fail);
      await h.submit();
      assert.equal(h.error.style.display, 'block');
      assert.equal(h.button.disabled, false);
      assert.notEqual(h.success.style.display, 'block');
      assert.equal(h.metrics.length, 0);
      assert.equal(store.size, 0);
    }
    let finish;
    h.respond(() => new Promise(resolve => { finish = resolve; }));
    const pending = h.submit();
    await h.submit();
    assert.equal(h.calls.length, 7);
    assert.equal(h.metrics.length, 0);
    assert.notEqual(h.success.style.display, 'block');
    finish(new Response(null, {status: 204}));
    await pending;
    await h.submit();
    assert.equal(h.calls.length, 7);
    assert.equal(h.metrics.length, 1);
    const duplicate = harness(consult, store);
    await duplicate.submit();
    assert.equal(duplicate.calls.length, 0);
    assert.notEqual(duplicate.success.style.display, 'block');
    assert.equal(duplicate.error.style.display, 'block');
  });
}
