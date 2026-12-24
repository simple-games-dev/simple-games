/* ==========================================================================
   sg-setup.js — the ONE "New game" screen and the ONE set of table rules every game uses.

   Same rules everywhere:
     • Who goes first is drawn at random for the first game. Every game after that,
       the next player in line starts (with two players: the other player).
     • Nicknames are prefilled (your saved name, then the names used last time) and
       can always be changed before a game starts.
     • Same-device setup always looks the same: number of players, opponents
       (people or Easy / Normal / Hard computer), one row per player with colour + name,
       the game's own options, the turn timer, then Back / Start game.

   Usage in a game page (loaded by boot.js, after sg.js):
     SG.localSetup({
       key: 'hedgerow',                      // remembers choices + who started last, per game
       el: homeCard,                         // the card to fill
       counts: [2,4],                        // player counts offered
       colors: colorizer.defaults,           // default colour per seat
       bots: true,                           // offer computer opponents
       botLevels: [[null,'Humans'],['easy','Easy'],…],   // optional: this game's own levels (default SG.bots.levels)
       timer: true,                          // offer the per-turn timer (false for games with their own clock)
       options: [{key:'size', label:'Board size', choices:[[7,'7×7'],[9,'9×9']], def:9}],
       extra(el, st){ … },                   // optional: game-specific controls (st = remembered choices)
       onBack(){ … },
       onStart(cfg){ … }                     // cfg = {n, bot, timer, opts, players:[{name,color,bot}], humanSeat}
     });                                     //   players are already in play order: players[0] moves first
   For "Play again" on the same device:  SG.localSetup.again('hedgerow') -> the next cfg (next player starts).
   Online rooms use SG.assignSides (sg.js) for the same rule, and SG.names.seat(i) for the prefilled name.
   ========================================================================== */
(function(){
  const SG = window.SG;
  const lsGet = k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const lsSet = (k,v)=>{ try{ localStorage.setItem(k, v); }catch(e){} };
  const esc = s=> SG.escapeHtml(String(s==null ? '' : s));
  const clean = s=> String(s||'').replace(/\s+/g,' ').trim().slice(0,20);

  // ---------------------------------------------------------------- nicknames
  SG.names = {
    // the name this device's player goes by: saved name, else the signed-in account's first name
    mine(){
      let n = lsGet('sg_name');
      if(!n && window.SGAuth && SGAuth.user){
        const u = SGAuth.user;
        n = (u.displayName || '').split(/\s+/)[0] || (u.email || '').split('@')[0];
      }
      return clean(n);
    },
    setMine(n){ n = clean(n); if(n) lsSet('sg_name', n); },
    local(){ try{ const a = JSON.parse(lsGet('sg_local_names') || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } },
    saveLocal(arr){ lsSet('sg_local_names', JSON.stringify(arr.map(clean))); },
    // prefilled name for seat i in an online room (the person sitting down is "me")
    seat(i){ return SG.names.mine() || ('Player ' + (i+1)); },
    // prefilled name for row i of a same-device game
    row(i){
      if(i===0) return SG.names.mine() || 'Player 1';
      const prev = SG.names.local()[i];
      return clean(prev) || ('Player ' + (i+1));
    },
    clean
  };

  // ---------------------------------------------------------------- who starts
  // Random the first time a table sits down; after that the next player in line starts.
  // Returns the play order as a list of row numbers, e.g. [1,2,0].
  const startMem = {};
  SG.starter = {
    order(key, n){
      const m = startMem[key];
      const start = (!m || m.n!==n) ? Math.floor(Math.random()*n) : (m.start + 1) % n;
      startMem[key] = {n, start};
      const o = []; for(let i=0;i<n;i++) o.push((start + i) % n);
      return o;
    },
    reset(key){ delete startMem[key]; }
  };

  // dark or light text for a coloured label
  function ink(hex){
    const m = /^#?([0-9a-f]{6})$/i.exec(hex||''); if(!m) return '#1b1204';
    const v = parseInt(m[1],16), r = v>>16, g = (v>>8)&255, b = v&255;
    return (0.299*r + 0.587*g + 0.114*b) > 140 ? '#1b1204' : '#FFFFFF';
  }
  // ---------------------------------------------------------------- the setup screen
  const mem = {};       // remembered choices per game
  SG.localSetup = function(o){
    const counts = o.counts && o.counts.length ? o.counts : [2];
    const st = mem[o.key] = mem[o.key] || {
      n: o.defaultCount || counts[0],
      bot: o.bots ? (o.defaultBot!==undefined ? o.defaultBot : null) : null,
      timer: o.defaultTimer || 0,
      opts: {}, names: [], botNames: []
    };
    st.o = o;
    (o.options || []).forEach(op=>{ if(st.opts[op.key]===undefined) st.opts[op.key] = op.def; });
    if(counts.indexOf(st.n)===-1) st.n = counts[0];
    if(!o.bots) st.bot = null;
    const maxN = Math.max.apply(null, counts);
    for(let i=0;i<maxN;i++){
      if(st.names[i]===undefined) st.names[i] = SG.names.row(i);
      if(st.botNames[i]===undefined) st.botNames[i] = botName(i);
    }
    function botName(i){ return o.botNames ? o.botNames[(i-1+o.botNames.length) % o.botNames.length] : (SG.bots ? SG.bots.name(i-1) : 'Computer ' + i); }
    const choicesOf = op=> typeof op.choices==='function' ? op.choices(st.n) : op.choices;
    const el = o.el;
    el.classList.add('sg-setup');

    function nameFor(i){ return (st.bot && i>0) ? st.botNames[i] : st.names[i]; }
    const colorsNow = ()=> o.fixedColors ? o.colors.slice() : SG.getLocalColors(o.colors, Math.max(maxN, o.colors.length));
    function paint(){
      const cols = colorsNow();
      el.innerHTML =
        `<h2>${esc(o.title || 'New game')}</h2>` +
        (counts.length>1 ? `<div class="su-block"><p class="su-label">Players</p><div class="su-seg" data-seg="n">${
          counts.map(n=>`<button type="button" class="${n===st.n?'on':''}" data-n="${n}">${n}</button>`).join('')}</div></div>` : '') +
        (o.bots ? `<div class="su-block"><p class="su-label">Opponents</p><div class="su-seg" data-seg="bot">${
          (o.botLevels || SG.bots.levels).map(([v,l])=>`<button type="button" class="${(v||null)===(st.bot||null)?'on':''}" data-bot="${v||''}" title="${v ? 'Computer opponents: ' + l : 'Everyone is a person on this device'}">${v ? l : 'People'}</button>`).join('')}</div></div>` : '') +
        `<div class="su-block"><p class="su-label">Nicknames <span>(tap a name to change it${o.fixedColors ? '' : ', a dot for the colour'})</span></p><div class="su-seats"></div></div>` +
        (o.options || []).map(op=> `<div class="su-block"><p class="su-label">${esc(op.label)}</p><div class="su-seg${choicesOf(op).length>4 ? ' many' : ''}" data-opt="${esc(op.key)}">${
          choicesOf(op).map(([v,l])=> `<button type="button" class="${st.opts[op.key]===v?'on':''}" data-v="${esc(JSON.stringify(v))}">${esc(l)}</button>`).join('')}</div></div>`).join('') +
        `<div class="su-extra"></div>` +
        (o.timer!==false ? `<div class="su-block su-timer"></div>` : '') +
        `<p class="su-note">🎲 Who goes first is drawn at random. After that, the next player starts each new game.</p>` +
        `<div class="su-btns"><button type="button" class="secondary" data-back>Back</button><button type="button" data-start>Start game</button></div>`;
      const seats = el.querySelector('.su-seats');
      for(let i=0;i<st.n;i++){
        const isBot = !!st.bot && i>0;
        const row = document.createElement('div'); row.className = 'su-seat' + (isBot ? ' bot' : '');
        row.style.setProperty('--seat', cols[i]);
        row.style.setProperty('--seat-ink', ink(cols[i]));
        const chip = document.createElement('div'); chip.className = 'chip';
        SG.colorChip(chip, {mine:!o.fixedColors, current:cols[i], used: cols.filter((c,j)=> j!==i && j<st.n),
          onPick: hex=>{ SG.localColors[i] = hex; SG.setPrefColor && i===0 && SG.setPrefColor(hex); paint(); }});
        const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 20; inp.value = nameFor(i);
        inp.setAttribute('aria-label', 'Name of player ' + (i+1)); inp.spellcheck = false; inp.autocomplete = 'off';
        inp.addEventListener('input', ()=>{ if(isBot) st.botNames[i] = inp.value; else st.names[i] = inp.value; });
        inp.addEventListener('focus', ()=> inp.select());
        const tag = document.createElement('span'); tag.className = 'su-tag';
        tag.textContent = isBot ? 'computer' : (st.bot ? 'you' : 'P' + (i+1));
        row.appendChild(chip); row.appendChild(inp); row.appendChild(tag);
        seats.appendChild(row);
      }
      if(o.timer!==false) SG.renderTimerPicker(el.querySelector('.su-timer'), secs=>{ st.timer = secs; paint(); }, st.timer, o.timerLabel || 'Turn timer');
      if(o.extra) o.extra(el.querySelector('.su-extra'), st, paint);
    }
    el.onclick = e=>{
      const b = e.target.closest('button'); if(!b || !el.contains(b)) return;
      if(b.dataset.n){ st.n = +b.dataset.n; paint(); return; }
      if(b.dataset.bot!==undefined && b.closest('[data-seg="bot"]')){ st.bot = b.dataset.bot || null; paint(); return; }
      const optBox = b.closest('[data-opt]');
      if(optBox && b.dataset.v!==undefined){ st.opts[optBox.dataset.opt] = JSON.parse(b.dataset.v); paint(); return; }
      if(b.hasAttribute('data-back')){ o.onBack && o.onBack(); return; }
      if(b.hasAttribute('data-start')){ start(); return; }
    };
    el.onkeydown = e=>{ if(e.key==='Enter' && e.target.tagName==='INPUT'){ e.preventDefault(); start(); } };
    function start(){
      const cols = colorsNow();
      const typed = [];
      for(let i=0;i<st.n;i++){
        const isBot = !!st.bot && i>0;
        const fallback = isBot ? botName(i) : 'Player ' + (i+1);
        const nm = clean(isBot ? st.botNames[i] : st.names[i]) || fallback;
        if(isBot) st.botNames[i] = nm; else st.names[i] = nm;
        typed.push({name:nm, color:cols[i], bot:isBot});
      }
      // two players with the same name would be confusing
      typed.forEach((p,i)=>{ if(typed.findIndex(q=> q.name.toLowerCase()===p.name.toLowerCase())!==i) p.name = p.name.slice(0,17) + ' ' + (i+1); });
      SG.names.setMine(typed[0].name);
      if(!st.bot) SG.names.saveLocal(typed.map(p=>p.name));
      st.typed = typed;
      launch(o.key);
    }
    paint();
  };
  function launch(key){
    const st = mem[key];
    const order = SG.starter.order(key, st.typed.length);
    const players = order.map(i=> Object.assign({}, st.typed[i]));
    const cfg = {n: players.length, bot: st.bot, timer: st.timer, opts: Object.assign({}, st.opts), players,
                 humanSeat: players.findIndex(p=> !p.bot), order, game: (st.games = (st.games||0) + 1)};
    if(SG.fx && SG.fx.starter){ SG.fx.setNames(players.map(p=> p.name), players.map(p=> p.color)); SG.fx.starter(players[0].name, players[0].color, players.length); }
    st.o.onStart(cfg);
    return cfg;
  }
  // Same players, same options, the next player goes first. Returns null if there was no game yet.
  SG.localSetup.again = function(key){
    const st = mem[key];
    if(!st || !st.typed) return null;
    return launch(key);
  };
  SG.localSetup.memory = key=> mem[key] || null;
  // hand the card back to the page (before it paints its own home buttons into it)
  SG.localSetup.clear = function(el){ if(!el) return; el.classList.remove('sg-setup'); el.onclick = null; el.onkeydown = null; };

  // ---------------------------------------------------------------- looks
  const css = document.createElement('style');
  css.textContent = `
    .sg-setup{text-align:left;} .menu-card.sg-setup{padding:20px 20px;}
    .sg-setup h2{justify-content:flex-start;}
    .su-block{margin-top:14px;}
    .su-block:first-of-type{margin-top:4px;}
    .su-label{font:600 12px 'Space Grotesk',sans-serif; color:var(--paper-dim); margin:0 0 8px; letter-spacing:.02em;}
    .su-label span{font-weight:500; opacity:.7;}
    .su-seg{display:flex; gap:4px; padding:4px; border-radius:12px; background:var(--inset); border:1px solid var(--hair);}
    .su-seg button{flex:1 1 0; min-width:0; padding:8px 4px; font-size:12.5px; background:transparent; color:var(--paper-dim);
      box-shadow:none; border:1px solid transparent; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
    @media (hover:hover){ .su-seg button:not(.on):hover:not(:disabled){background:rgba(255,255,255,.06); color:var(--paper); transform:none; box-shadow:none; filter:none;} }
    .su-seg.many{flex-wrap:wrap;} .su-seg.many button{flex:1 1 30%;}
    .su-seg button::after,.su-timer button::after{display:none !important;}
    .su-seg button.on{background:linear-gradient(180deg,#FFC864,#F2A93A); color:#1b1204; box-shadow:0 6px 16px -8px rgba(245,179,66,.9), inset 0 1px 0 rgba(255,255,255,.5);}
    .su-seats{display:flex; flex-direction:column; gap:7px;}
    .su-seat{display:flex; align-items:center; gap:10px; padding:6px 8px 6px 12px; border-radius:12px; border:1px solid var(--hair);
      background:linear-gradient(90deg, color-mix(in srgb, var(--seat) 16%, transparent), rgba(255,255,255,.02) 60%);
      box-shadow:inset 3px 0 0 var(--seat); animation:su-in .35s var(--ease) both;}
    .su-seat:nth-child(2){animation-delay:.04s} .su-seat:nth-child(3){animation-delay:.08s} .su-seat:nth-child(4){animation-delay:.12s}
    .su-seat:nth-child(5){animation-delay:.16s} .su-seat:nth-child(6){animation-delay:.2s}
    @keyframes su-in{from{opacity:0; transform:translateX(-8px);} to{opacity:1; transform:none;}}
    .su-seat .chip{width:20px; height:20px; color:var(--seat);}
    .su-seat input[type=text]{flex:1 1 auto; min-width:0; padding:7px 10px; background:rgba(0,0,0,.25); border-color:transparent; font-weight:600;}
    @media (hover:hover){ .su-seat input[type=text]:hover{border-color:var(--hair);} }
    .su-tag{font:700 10px 'Space Grotesk',sans-serif; letter-spacing:.1em; text-transform:uppercase; color:var(--paper-dim);
      padding:3px 8px; border-radius:99px; border:1px solid var(--hair); white-space:nowrap;}
    .su-seat:not(.bot) .su-tag{color:var(--seat-ink,#1b1204); background:var(--seat); border-color:rgba(255,255,255,.25);}
    .su-timer .timer-preset-row{margin-top:0; gap:4px; padding:4px; border-radius:12px; background:var(--inset); border:1px solid var(--hair);}
    .su-timer .timer-preset-btn{background:transparent; border-color:transparent; color:var(--paper-dim);}
    @media (hover:hover){ .su-timer .timer-preset-btn:not(.chosen):hover{background:rgba(255,255,255,.06); color:var(--paper);} }
    .su-timer .timer-preset-btn.chosen{background:linear-gradient(180deg,#FFC864,#F2A93A); color:#1b1204;}
    .su-timer > p, .su-timer > div > p{font:600 12px 'Space Grotesk',sans-serif !important; color:var(--paper-dim); text-align:left !important; margin:0 0 8px !important; opacity:1 !important;}
    .su-note{font-size:12px; color:var(--paper-dim); margin:14px 0 0; line-height:1.5;}
    .su-btns{display:flex; gap:10px; margin-top:14px;}
    .su-btns button{flex:1 1 0;}
    .su-btns [data-start]{flex:2 1 0;}
    .su-extra:empty{display:none;}
  `;
  document.head.appendChild(css);
})();
