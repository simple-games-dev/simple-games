/* sg-i18n.js — the English / Greek switch.

   The pages and the rules are written in English. When the visitor picked Greek, this file swaps every English
   text for the Greek one as it appears on the page, before it is painted. Nothing is translated by a machine:
   each Greek text was written by hand and sits in a table:

     shared/el/common.js        buttons, sign-in, rooms, lobby, chat: every page
     shared/el/home.js          the menu
     shared/el/<game id>.js     one game, loaded on games/<game id>/
     shared/sg-words.js         the drawing words (SGWords.el)

   A table is  SGi18n.add({'English text': 'Greek text', …}).  In the English text
     {}            is anything that changes (a name, a number). The Greek text has as many {} in the same order.
     {#}           is the same for numbers only.
     <1>…</1>, <2/> are the tags inside the text, numbered in the order they open. The Greek text may move them.
   Emoji and signs around a text are left out of the table. A text that isn't in the table stays English.

   SGi18n.lang        'en' or 'el' (kept in this browser, localStorage sg_lang)
   SGi18n.set('el')   switch and load the page again (rooms and same-device games carry on where they were)
   SGi18n.t('…')      translate one text by hand (for text that isn't on the page, like a notification)
   SGi18n.button()    the switch itself
   data-notr on an element leaves it alone. */
(function(){
  if(window.SGi18n) return;
  var KEY = 'sg_lang', lang = 'en';
  try{ if(localStorage.getItem(KEY)==='el') lang = 'el'; }catch(e){}
  var root = document.documentElement, EL = lang==='el';
  var exact = Object.create(null), pats = [], memo = Object.create(null), memoN = 0, dirty = false;
  root.lang = lang;

  function add(t){ for(var k in t){ if(/ 🤖$/.test(k)) exact[k.slice(0, -3)] = t[k].slice(0, -3); if(k.indexOf('{')===-1) exact[k] = t[k]; else pats.push({k:k.replace(/\{#\}/g, '{}'), g:t[k].replace(/\{#\}/g, '{}'), num:k.indexOf('{#}')!==-1}); } dirty = true; }
  function set(l){ try{ localStorage.setItem(KEY, l==='el' ? 'el' : 'en'); }catch(e){} location.reload(); }

  // ---------------- text -> text ----------------
  var TAG = /<\/?\d+\/?>/g, LAT = /[A-Za-z]{2}|\ds\b|\bP\d/;   // "30s" and "P2" count too
  function letters(s){ return (s.replace(TAG, '').match(/[A-Za-z]/g) || []).length; }
  function reEsc(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function prepare(){
    dirty = false;
    pats.forEach(function(p){
      if(p.re) return;
      var lits = p.k.split('{}'), n = 0; p.caps = []; p.tags = {};
      p.len = letters(p.k); p.inc = lits.map(function(l){ return l.split(TAG).sort(function(a, b){ return b.length-a.length; })[0]; }).sort(function(a, b){ return b.length-a.length; })[0];
      var src = '^';                           // groups: every {} and every tag number, from left to right
      p.k.split(/(\{\}|<\/?\d+\/?>)/).forEach(function(x){
        if(x==='{}'){ p.caps.push(++n); src += p.num ? '([\\d.,:/ +-]+)' : '([\\s\\S]*?)'; return; }
        var m = /^<(\/?)(\d+)(\/?)>$/.exec(x);
        if(!m){ src += reEsc(x); return; }
        if(p.tags[m[2]]) src += '<'+m[1]+'\\'+p.tags[m[2]]+m[3]+'>'; else { p.tags[m[2]] = ++n; src += '<'+m[1]+'(\\d+)'+m[3]+'>'; }
      });
      p.re = new RegExp(src+'$');
    });
    pats = pats.filter(function(p){ return p.len>0; }).sort(function(a, b){ return b.len-a.len; });
  }
  function balanced(s){ var open = 0, m, re = /<(\/?)\d+(\/?)>/g; while((m = re.exec(s))){ if(m[2]) continue; open += m[1] ? -1 : 1; if(open<0) return false; } return open===0; }
  var SEPS = [/( · |\n+)/, /(?<=[.!?…”»])(\s+)(?=[^a-z])/, /( — | – | → )/, /(: )/, /(; )/, /(, )/, /( & | \+ | \/ | and | or )/, /( \(|\)(?: |$))/], JOIN = {' and ':' και ', ' or ':' ή '};
  var EDGE = /^(?:\s|<\d+\/>|<(\d+)>[^A-Za-z{<]*<\/\1>|[^\p{L}\p{N}{<"“(«‘'])+/u;
  function low(s){ return s.charAt(0).toLowerCase()+s.slice(1); }
  function up(s){ return s.charAt(0).toUpperCase()+s.slice(1); }

  function tr(s){
    if(!LAT.test(s)) return s;
    if(dirty) prepare();
    if(s in memo) return memo[s];
    if(memoN>6000){ memo = Object.create(null); memoN = 0; }
    var r = work(s); memo[s] = r; memoN++;
    return r;
  }
  function work(s){
    if(s in exact) return exact[s];
    // signs and empty tags around the text
    var pre = '', suf = '', m = EDGE.exec(s), core = s;
    if(m){ pre = m[0]; core = s.slice(pre.length); }
    m = /(?:\s|<\d+\/>)+$/.exec(core); if(m && m.index>0){ suf = m[0]; core = core.slice(0, m.index); }
    if(core!==s){ if(core in exact) return pre+exact[core]+suf; }
    m = /[^\p{L}{}<>.,!?:;)"”»’']+$/u.exec(core); if(m && core.slice(0, m.index) in exact) return pre+exact[core.slice(0, m.index)]+m[0]+suf;   // a sign or a number at the end
    var best = core, left = letters(core), i, c, r, seen = 0;
    function offer(x){ var l = letters(x); if(l<left){ best = x; left = l; } return left===0; }
    // patterns, the most specific first
    for(i=0; i<pats.length && seen<8; i++){
      var p = pats[i]; if(core.indexOf(p.inc)===-1 || !(m = p.re.exec(core))) continue;
      if(!p.caps.every(function(k){ return balanced(m[k]); })) continue;
      seen++; c = 0;
      r = p.g.replace(/\{\}/g, function(){ return '\u0001'+(c++)+'\u0002'; }).replace(/<(\/?)(\d+)(\/?)>/g, function(_, a, d, b){ return '<'+a+(p.tags[d] ? m[p.tags[d]] : d)+b+'>'; })
        .replace(/\u0001(\d+)\u0002/g, function(_, k){ return tr(m[p.caps[k]]); });
      if(offer(r)) return pre+best+suf;
    }
    // the same text with another first letter
    c = low(core); if(c!==core && c in exact) offer(up(exact[c]));
    c = up(core); if(c!==core && c in exact) offer(low(exact[c]));
    m = /^(.*[A-Za-z].*?)([.!?:…]+)$/.exec(core);
    if(m && (m[1] in exact)) offer(exact[m[1]]+m[2].replace('?', ';')); else if(!m && (core+'.') in exact) offer(exact[core+'.'].replace(/\.$/, ''));
    if(left===0) return pre+best+suf;
    // piece by piece
    for(i=0; i<SEPS.length; i++){
      var parts = core.split(SEPS[i]); if(parts.length<3) continue;
      var ok = true; for(c=0; c<parts.length; c+=2) if(!balanced(parts[c])) ok = false;
      if(!ok) continue;
      if(offer(parts.map(function(x, k){ return k%2 ? JOIN[x] || x : tr(x); }).join(''))) return pre+best+suf;
      if(parts.length>3 && offer(tr(parts[0])+parts[1]+tr(parts.slice(2).join('')))) return pre+best+suf;   // the rest may be one text in the table
    }
    if(TAG.test(core)){ TAG.lastIndex = 0; offer(core.split(/(<\/?\d+\/?>)/).map(function(x, k){ return k%2 ? x : tr(x); }).join('')); }
    TAG.lastIndex = 0;
    return pre+best+suf;
  }
  function t(s){ return EL && s ? trim(String(s)) : s; }
  function trim(s){ var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s); return m[1]+tr(m[2].replace(/\s+/g, ' '))+m[3]; }

  // ---------------- page -> page ----------------
  var INLINE = {B:1, I:1, EM:1, STRONG:1, BR:1, SPAN:1, SMALL:1, A:1, U:1, SUP:1, SUB:1, CODE:1}, SKIP = {SCRIPT:1, STYLE:1, TEXTAREA:1, CANVAS:1, NOSCRIPT:1};
  var ATTR = ['title', 'placeholder', 'aria-label', 'data-name', 'alt', 'label'], NO = '[data-notr],.chat-msg:not(.move) > span:not(.who),.chat-msg .who,.chat-toast .who,.room-code';
  function off(el){ return SKIP[el.nodeName] || (el.matches && el.matches(NO)); }
  function isSvg(el){ return el.namespaceURI==='http://www.w3.org/2000/svg'; }
  function inline(el){ for(var c = el.firstElementChild; c; c = c.nextElementSibling){ if(isSvg(c)) continue; if(!INLINE[c.nodeName] || off(c) || !inline(c)) return false; } return true; }
  function hasText(el){ for(var c = el.firstChild; c; c = c.nextSibling) if(c.nodeType===3 && (/[A-Za-z\u0370-\u03ff]{2}/.test(c.nodeValue) || el.nodeName==='H1' && /[A-Za-z]/.test(c.nodeValue))) return true; return false; }
  function isUnit(el){ return el.nodeType===1 && !isSvg(el) && hasText(el) && !!el.firstElementChild && inline(el); }
  function attrs(el){ for(var i=0;i<ATTR.length;i++){ var v = el.getAttribute(ATTR[i]); if(v && LAT.test(v)){ var g = t(v); if(g!==v) el.setAttribute(ATTR[i], g); } } }
  function textNode(n){ var v = n.nodeValue; if(!LAT.test(v)) return; var g = trim(v); if(g!==v) n.nodeValue = g; }
  function unit(el){
    var tags = [null];
    function ser(e){ var o = ''; for(var c = e.firstChild; c; c = c.nextSibling){ if(c.nodeType===3) o += c.nodeValue; else if(c.nodeType===1){ var i = tags.push(c)-1; attrs(c); o += c.nodeName==='BR' || !c.firstChild || isSvg(c) ? '<'+i+'/>' : '<'+i+'>'+ser(c)+'</'+i+'>'; } } return o; }
    var raw = ser(el), m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw), s = m[2].replace(/\s+/g, ' '), g = tr(s);
    if(g===s) return;
    g = m[1]+g+m[3];
    var re = /<(\/?)(\d+)(\/?)>/g, stack = [{el:el, list:[]}], pos = 0, x;
    function top(){ return stack[stack.length-1]; }
    while((x = re.exec(g))){
      if(x.index>pos) top().list.push(g.slice(pos, x.index)); pos = re.lastIndex;
      if(x[1]){ var d = stack.pop(); lay(d.el, d.list); continue; }
      var e = tags[x[2]]; if(!e) continue; top().list.push(e); if(!x[3]) stack.push({el:e, list:[]});
    }
    if(pos<g.length) top().list.push(g.slice(pos));
    lay(el, stack[0].list);
  }
  // give el exactly these children, touching only what differs
  function lay(el, list){
    var texts = [], c; for(c = el.firstChild; c; c = c.nextSibling) if(c.nodeType===3) texts.push(c);
    var want = list.map(function(x){ if(typeof x!=='string') return x; var n = texts.shift() || document.createTextNode(''); if(n.nodeValue!==x) n.nodeValue = x; return n; });
    texts.forEach(function(n){ el.removeChild(n); });
    want.forEach(function(n, i){ if(el.childNodes[i]!==n) el.insertBefore(n, el.childNodes[i] || null); });
  }
  function walk(n){
    if(n.nodeType===3){ textNode(n); return; }
    if(n.nodeType!==1 && n.nodeType!==11) return;
    if(n.nodeType===1){ if(off(n)) return; attrs(n); if(isUnit(n)){ unit(n); return; } }
    for(var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  // the whole sentence a changed piece belongs to
  function rootOf(n){
    var best = n, e = n.nodeType===3 ? n.parentNode : n;
    if(e!==n && isUnit(e)) best = e;
    while(e && INLINE[e.nodeName] && (e = e.parentNode) && e.nodeType===1) if(isUnit(e)) best = e;
    return best;
  }
  function skipped(n){ var e = n.nodeType===1 ? n : n.parentNode; return !!(e && e.closest && (e.closest(NO) || SKIP[e.nodeName])); }

  var obs = null;
  if(EL){
    obs = new MutationObserver(function(list){
      var done = new Set();
      function go(n){ if(!n.isConnected || skipped(n)) return; n = rootOf(n); if(done.has(n)) return; done.add(n); walk(n); }
      list.forEach(function(r){
        if(r.type==='attributes'){ if(!skipped(r.target)) attrs(r.target); return; }
        if(r.type==='characterData'){ go(r.target); return; }
        for(var i=0;i<r.addedNodes.length;i++) go(r.addedNodes[i]);
        if(!r.addedNodes.length && r.target.isConnected && isUnit(r.target)) go(r.target);
      });
      obs.takeRecords();                       // our own edits
    });
    obs.observe(root, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:ATTR});
    ['alert', 'confirm', 'prompt'].forEach(function(f){ var was = window[f]; window[f] = function(m, d){ return was.call(window, t(String(m===undefined ? '' : m)), d); }; });
  }

  // ---------------- the switch ----------------
  var css = document.createElement('style');
  css.textContent =
    "@font-face{font-family:'Space Grotesk'; font-weight:200 800; font-display:swap; src:url('"+document.currentScript.src.replace(/sg-i18n\.js.*$/, '')+"fonts/manrope-greek.woff2') format('woff2'); unicode-range:U+0370-03FF,U+1F00-1FFF;}"+
    ".sg-lang{display:inline-flex; align-items:center; gap:7px; padding:6px 11px; border-radius:99px; border:1px solid var(--hair,rgba(255,255,255,.14)); background:rgba(255,255,255,.04); color:#C3CAE0; cursor:pointer; white-space:nowrap; box-shadow:none; font:600 12.5px 'Space Grotesk',sans-serif; letter-spacing:0; min-height:0; -webkit-tap-highlight-color:transparent; touch-action:manipulation;}"+
    ".sg-lang:hover:not(:disabled){border-color:rgba(245,179,66,.5); box-shadow:none; transform:none;} .sg-lang:focus-visible{outline:2px solid #fff; outline-offset:2px;}"+
    ".sg-lang b{font-weight:600; opacity:.55;} .sg-lang b.on{opacity:1; color:#FFD58A;}"+
    ".sg-lang i{position:relative; flex:0 0 32px; width:32px; height:18px; border-radius:99px; background:rgba(255,255,255,.14); box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);}"+
    ".sg-lang i::after{content:''; position:absolute; left:2px; top:2px; width:14px; height:14px; border-radius:50%; background:#fff;} .sg-lang[aria-checked=true] i::after{left:16px;}"+
    "@media (max-width:640px){.sg-hubs .sg-lang{padding:6px 8px; gap:5px;} .sg-hubs .sg-lang i{display:none;}}";
  (document.head || root).appendChild(css);
  function button(){
    var b = document.createElement('button'); b.type = 'button'; b.className = 'sg-lang'; b.setAttribute('data-notr', '');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', EL); b.setAttribute('aria-label', 'Ελληνικά / Greek'); b.title = EL ? 'Switch to English' : 'Αλλαγή σε ελληνικά';
    b.innerHTML = '<b class="'+(EL?'':'on')+'">EN</b><i></i><b class="'+(EL?'on':'')+'">ΕΛ</b>';
    b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); set(EL ? 'en' : 'el'); });
    return b;
  }

  window.SGi18n = {lang:lang, add:add, t:t, set:set, button:button, tree:function(n){ if(EL) walk(n); }, has:function(s){ return s in exact; }};
})();
