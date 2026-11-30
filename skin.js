/* Quezt skin engine — ONE source of truth for the customer's widget brand.
   Store: localStorage "qz:skin" = { brand, font, brandName, logo, site, palette }
   From one brand hex it derives every widget token (strong, tint, ink, on-brand, glow)
   and keeps WCAG AA: text ≥ 4.5:1, UI ≥ 3:1 (DESIGN.md Section 1, Constraint 1).
   Loaded before dc.js on every page. */
(function () {
  'use strict';
  const KEY = 'qz:skin';
  const FIELDS = ['brand', 'font', 'brandName', 'logo', 'site', 'palette', 'scheme', 'shot'];
  const ROLES = ['background', 'surface', 'border', 'muted', 'text', 'brand', 'accent']; // back → front
  const HEX = /^#[0-9a-f]{6}$/i;
  const NIGHT = { ground: '#0E0B2B', surface: '#18143F' };   // player.css Night theme
  const LIGHT = { surface: '#FFFFFF', dark: '#1D1B26' };      // quezt.css .w / .w.dark
  const SAFE_FONTS = /^(satoshi|clash display|general sans|system-ui)$/i; // already loaded from Fontshare

  /* ---------- color math ---------- */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  function lum(h) {
    return rgb(h).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
      .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  }
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // text color that sits ON the brand: whichever of white / ink has more contrast
  const onColor = (bg) => (contrast(bg, '#FFFFFF') >= contrast(bg, '#0F0E17') ? '#FFFFFF' : '#0F0E17');
  // nudge a color toward white or black until it reaches the target ratio on bg
  function ensure(color, bg, target) {
    if (contrast(color, bg) >= target) return color;
    const toward = lum(bg) < 0.5 ? '#FFFFFF' : '#000000';
    for (let t = 0.05; t <= 1; t += 0.05) { const c = mix(color, toward, t); if (contrast(c, bg) >= target) return c; }
    return toward === '#FFFFFF' ? '#FFFFFF' : '#0F0E17';
  }
  const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };

  /* ---------- tokens from one brand color ---------- */
  function derive(brand) {
    const on = onColor(brand);
    const strong = lum(brand) > 0.4 ? mix(brand, '#000000', 0.25) : mix(brand, '#000000', 0.2);
    return {
      // Night widget (P* pages, WHub) — player.css tokens
      night: {
        '--qz-w-brand': brand,
        '--qz-w-on-brand': on,
        '--qz-w-brand-strong': strong,
        '--qz-w-brand-tint': mix(brand, NIGHT.ground, 0.62),            // chips, bar track
        '--qz-w-brand-ink': ensure(mix(brand, '#FFFFFF', 0.35), NIGHT.surface, 4.5), // links / brand text
        '--shadow-glow': `0 0 0 10px ${rgba(brand, 0.18)},0 0 48px ${rgba(brand, 0.55)}`,
      },
      // Light widget (W* pages) — quezt.css tokens
      light: {
        '--w-brand': ensure(brand, LIGHT.surface, 3),                    // UI ≥ 3:1 on white
        '--w-on-brand': onColor(ensure(brand, LIGHT.surface, 3)),
        '--w-brand-ink': ensure(brand, LIGHT.surface, 4.5),              // text ≥ 4.5:1 on white
        '--w-brand-ink-dark': ensure(brand, LIGHT.dark, 4.5),            // text on dark widget
      },
      report: { brand, on, onRatio: +contrast(brand, on).toFixed(1) },
    };
  }

  /* ---------- full site scheme (from the screenshot scan) → every surface + text token ---------- */
  function deriveScheme(sc, brand) {
    const bg = sc.background;
    const lift = lum(bg) < 0.2 ? '#FFFFFF' : '#000000';             // raise toward light on dark sites, toward dark on light
    const surface = sc.surface || mix(bg, lift, 0.05);
    const raised = mix(surface, lift, 0.06);
    const text = ensure(sc.text || onColor(surface), surface, 4.5);
    const muted = ensure(sc.muted || mix(text, surface, 0.4), surface, 4.5);
    const line = sc.border && contrast(sc.border, surface) >= 1.15 ? sc.border : mix(surface, text, 0.16);
    const accent = ensure(sc.accent || brand, surface, 3);                 // CTA: site accent (or brand), darkened until UI ≥ 3:1
    const ink = ensure(brand, surface, 4.5);
    const night = {
      '--qz-w-ground': bg, '--qz-w-surface': surface, '--qz-w-surface-raised': raised, '--qz-w-line': line,
      '--qz-w-text': text, '--qz-w-muted': muted, '--qz-w-disabled': mix(muted, surface, 0.45),
      '--qz-w-brand-tint': mix(brand, surface, 0.78), '--qz-w-brand-ink': ink,
      '--shadow-panel': lum(bg) < 0.2 ? '0 24px 60px rgba(0,0,0,.6)' : '0 24px 60px rgba(15,14,23,.16)',
    };
    Object.assign(night, {
      '--qz-w-cta': accent, '--qz-w-cta-strong': mix(accent, '#000000', 0.22), '--qz-w-on-cta': onColor(accent),
      '--qz-w-focus': accent, '--shadow-press': '0 3px 0 ' + mix(accent, '#000000', 0.22),
    });
    const light = {
      '--w-surface': surface, '--w-text': text, '--w-muted': muted, '--w-subtle': line,
      '--w-brand': ensure(brand, surface, 3), '--w-on-brand': onColor(ensure(brand, surface, 3)),
    };
    return { night, light, ink, page: bg };
  }

  /* ---------- store ---------- */
  function read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (s) return s;
    // one-time migration from the two old stores (qz:site + qz:props._shared.brand)
    s = {};
    try {
      const site = JSON.parse(localStorage.getItem('qz:site') || 'null');
      if (site) Object.assign(s, { brand: site.brand, font: site.font, brandName: site.name, logo: site.logo, site: site.site });
      const props = JSON.parse(localStorage.getItem('qz:props') || '{}');
      if (props._shared && props._shared.brand) s.brand = props._shared.brand;
    } catch (e) {}
    write(s);
    return s;
  }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function clean(patch) {
    const out = {};
    for (const k of FIELDS) {
      if (!(k in patch)) continue;
      let v = patch[k];
      if (k === 'brand') { if (!v) continue; v = String(v).trim(); if (v[0] !== '#') v = '#' + v; if (!HEX.test(v)) continue; v = v.toUpperCase(); }
      if (k === 'palette' && !Array.isArray(v)) continue;
      if (k === 'scheme') {                       // { mode, background, surface, border, muted, text, brand, accent }
        if (!v || typeof v !== 'object') { v = null; } else {
          const o = { mode: v.mode === 'dark' ? 'dark' : 'light' };
          ROLES.forEach((r) => { if (HEX.test(v[r] || '')) o[r] = v[r].toUpperCase(); });
          v = o.background ? o : null;
        }
      }
      out[k] = v;
    }
    return out;
  }

  /* ---------- apply ---------- */
  function loadFont(font) {
    if (!font || SAFE_FONTS.test(font)) return;
    const id = 'qz-skin-font', href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(font).replace(/%20/g, '+') + ':wght@400;500;600;700;800&display=swap';
    let l = document.getElementById(id);
    if (l && l.href === href) return;
    if (!l) { l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; document.head.appendChild(l); }
    l.href = href;
  }
  const decl = (o) => Object.entries(o).map(([k, v]) => `${k}:${v} !important`).join(';');
  function css(s) {
    if (!s.brand && !s.font && !s.scheme) return '';
    let out = '';
    if (s.brand) {
      const t = derive(s.brand);
      // !important so a design's inline "--qz-w-brand: {{brand}}" can't put the old color back
      out += `.qp{${decl(t.night)}}`;
      out += `.w{${decl({ '--w-brand': t.light['--w-brand'], '--w-on-brand': t.light['--w-on-brand'] })}}`;
      out += `.w a:not(.w-btn):not(.w-tab):not(.w-btn-ghost),.w .w-pill{color:${t.light['--w-brand-ink']}}`;
      out += `.w.dark a:not(.w-btn):not(.w-tab):not(.w-btn-ghost),.w.dark .w-pill{color:${t.light['--w-brand-ink-dark']}}`;
    }
    if (s.scheme && s.scheme.background) {
      // the site's own layers win over the Night / light presets (incl. .w.dark)
      const sc = deriveScheme(s.scheme, s.brand || s.scheme.brand || '#6D4DFF');
      out += `.qp{${decl(sc.night)}}`;
      out += `.w,.w.dark{${decl(sc.light)}}`;
      out += `.w a:not(.w-btn):not(.w-tab):not(.w-btn-ghost),.w .w-pill,.w.dark a:not(.w-btn):not(.w-tab):not(.w-btn-ghost),.w.dark .w-pill{color:${sc.ink}}`;
    }
    if (s.font) {
      const ff = `"${s.font}","Satoshi","Noto Sans","Noto Sans Armenian",system-ui,sans-serif`;
      out += `.qp,.w{--font-body:${ff} !important;--font-display:${ff} !important;--w-font:${ff} !important;--w-display:${ff} !important;font-family:${ff}}`;
    }
    return out;
  }
  function replaceText(root, s) {
    const name = s.brandName || (s.site ? s.site.replace(/^www\./, '') : '');
    if (!name && !s.site) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const v = n.nodeValue;
      if (!/\[Your brand\]|\[Your site\]|Your Brand/.test(v)) continue;
      n.nodeValue = v.replace(/\[Your brand\]|Your Brand/g, name || '[Your brand]').replace(/\[Your site\]/g, s.site || '[Your site]');
    }
    if (s.logo) root.querySelectorAll('.qp span, .w span').forEach((el) => {
      if (el.children.length === 0 && el.textContent.trim() === 'LOGO') {
        const img = document.createElement('img'); img.src = s.logo; img.alt = (name || 'Brand') + ' logo';
        img.style.cssText = 'max-width:80%;max-height:80%;object-fit:contain';
        el.textContent = ''; el.style.borderStyle = 'solid'; el.appendChild(img);
      }
    });
  }
  function apply(root) {
    const s = read();
    let st = document.getElementById('qz-skin');
    if (!st) { st = document.createElement('style'); st.id = 'qz-skin'; document.head.appendChild(st); }
    st.textContent = css(s);
    loadFont(s.font);
    const r = root || document.getElementById('qz-root');
    if (r && !/^Theme/.test(location.pathname.split('/').pop())) replaceText(r, s); // Theme studio shows its own fields
  }

  const listeners = [];
  function set(patch) {
    const next = Object.assign(read(), clean(patch || {}));
    write(next); apply(); listeners.forEach((fn) => fn(next));
    return next;
  }
  function reset() { try { localStorage.removeItem(KEY); localStorage.removeItem('qz:site'); } catch (e) {} write({}); apply(); listeners.forEach((fn) => fn({})); }

  // other tabs/iframes (e.g. editor preview) update live
  window.addEventListener('storage', (e) => { if (e.key === KEY) { apply(); listeners.forEach((fn) => fn(read())); } });

  window.QZSkin = { KEY, FIELDS, ROLES, deriveScheme, get: read, set, reset, apply, derive, contrast, onColor, onChange: (fn) => listeners.push(fn) };
  if (document.head) apply(); else document.addEventListener('DOMContentLoaded', () => apply());
})();
