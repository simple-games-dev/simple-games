/* sg-kit.js — the page around a card / party game. Builds header, stage, player strip, turn card, log and
   rules sheet, and runs the game on sg-table-party.js. A game page only brings its rules and a draw function.
   Load after boot.js, sg-table-party.js and sg-logic.js; call SG.kit({...}) from inside <body>:

     SG.kit({
       R,                         // rules object (standard shape), with bot(view, seat, level)
       title:'Snappy <span>Croc</span>', tagline, how:'<p>…</p>', icon:'🐊',
       rooms:'crocRooms',         // Firestore collection (also in firestore.rules)
       colors, botNames, defaultCount, options, countWord, result(c)   // passed on to SG.table
       draw(c) -> html            // the stage. Repainted with SG.cards.paint, so elements that stay are kept
       after(c, stage)            // optional: runs after each paint (canvas, listeners…)
       status(c, i) -> text       // short text under each player's name
       instr(c) -> text           // what to do now
       event(ev, c)               // optional: once per new state.ev, for sounds and animations
       ui: {name(el, c){…}}       // handlers for elements with data-ui="name"; return true to repaint
       auto(c) -> {key, ms, move} // optional: a move the host's browser makes by itself (next round…)
       botWait(c) -> {key, ms}    // optional: how long computers wait (races)
       botSeat(seats, c) -> seat  // optional: which computer acts when several may
       people:true                // no computer players (drawing and talking games)
       ownClock:true              // the game has its own clock: don't offer the turn timer
       open:true                  // nothing is secret: no pass-the-device screen
       shared(g) -> bool          // optional: on one device everybody looks at the screen together in this part (c.table is true)
       defaultBot:null            // optional: empty seats are for people unless the computer is asked for
       race:true                  // same-device play is one person against computers
     })
   Elements with data-mv='{"t":"…"}' send that move when tapped. */
(function(){
  var SG = window.SG; if(!SG) return;
  var esc = SG.escapeHtml;
  var css = document.createElement('style');
  css.textContent = `
  .kit .board-col{flex:1 1 560px; max-width:680px; min-width:0; width:100%;}
  .kit-stage{position:relative; border-radius:var(--radius-md); border:1px solid var(--hair); padding:14px; min-height:220px;
    background:radial-gradient(120% 90% at 50% 0%, var(--st1,#1b2547), var(--st2,#080c18) 75%); box-shadow:0 30px 70px -28px rgba(0,0,0,.9), inset 0 1px 0 rgba(255,255,255,.07);}
  .kit-pl{display:flex; gap:7px; flex-wrap:wrap; margin-bottom:12px;}
  .kit-p{flex:1 1 92px; min-width:0; display:flex; gap:7px; align-items:center; padding:6px 8px; border-radius:12px; background:rgba(0,0,0,.28); border:1.5px solid transparent;}
  .kit-p .av{width:26px; height:26px; flex:none; border-radius:50%; display:grid; place-items:center; font:700 13px 'Space Grotesk',sans-serif; color:#0b0e1a; background:var(--c);}
  .kit-p .tx{min-width:0;} .kit-p b{display:block; font:600 12.5px 'Space Grotesk',sans-serif; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;} .kit-p small{display:block; font-size:11.5px; color:#C3CAE0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
  .kit-p.on{border-color:var(--c); box-shadow:0 0 16px -4px var(--c); background:rgba(255,255,255,.07);} .kit-p.off{opacity:.45;}
  .kit-pl.many{gap:5px;} .kit-pl.many .kit-p{padding:5px 6px; gap:5px;} .kit-pl.many .av{width:20px; height:20px; font-size:11px;} .kit-pl.many b{font-size:11.5px;}
  .kit-idle{display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; min-height:200px; text-align:center;}
  .kit-idle i{font-style:normal; font-size:64px; line-height:1.1;} .kit-idle p{margin:0; color:#C3CAE0; font-size:14px; max-width:340px; line-height:1.5;}
  .kit-msg{text-align:center; font:600 15px/1.4 'Space Grotesk',sans-serif; margin:8px 0; min-height:21px;} .kit-dim{color:#B4BCD6; font-size:12.5px; font-weight:500;}
  .kit-lbl{font:600 11px 'Space Grotesk',sans-serif; letter-spacing:.1em; text-transform:uppercase; color:#B4BCD6; margin:12px 0 6px;}
  .kit-row{display:flex; gap:8px; flex-wrap:wrap; justify-content:center; align-items:center;}
  .kit-res{display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid var(--hair); font-size:14px;} .kit-res .chip{width:12px; height:12px;} .kit-res .r{margin-left:auto; font-weight:700;}
  .kit .btns{display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:10px;} .kit .btns button{min-height:42px;}
  .kit [data-mv],.kit [data-ui]{cursor:pointer;}
  .kit button.bare{background:none; box-shadow:none; border:0; padding:0; color:inherit; letter-spacing:0;} .kit button.bare:hover:not(:disabled){box-shadow:none;} .kit button.bare:disabled{opacity:1; cursor:default;}
  @keyframes kit-in{from{opacity:0; transform:translateY(10px) scale(.92);} to{opacity:1; transform:none;}} .kit-in{animation:kit-in .35s var(--ease) both;}
  @media (max-width:640px){.kit-stage{padding:10px;} .kit main{gap:16px;} .kit .board-col{flex:none; max-width:none;} .kit.playing header{margin-bottom:12px; padding-bottom:10px; flex-wrap:nowrap; align-items:flex-end;} .kit.playing .tagline{display:none;} .kit.playing header button{padding:8px 12px; font-size:12.5px; white-space:nowrap;} .kit.playing .sg-hubs{margin-bottom:6px;} .kit .panel-col{max-width:none; flex-basis:100%;}}
  `;
  document.head.appendChild(css);

  SG.kit = function(o){
    var w = document.createElement('div'); w.className = 'wrap kit';
    w.innerHTML = '<header><div><h1>'+o.title+'</h1><p class="tagline">'+o.tagline+'</p></div><button class="secondary" id="newGameBtn">New game</button></header>'+
      '<main><div class="board-col"><div class="kit-stage" id="tblStage"></div></div>'+
      '<div class="panel-col" id="tblSide">'+
        '<div class="card hidden" id="turnCard"><h2>Now playing</h2><div class="turn-row"><div class="chip" id="turnChip"></div><div class="turn-name" id="turnName"></div><div class="turn-timer hidden" id="turnTimer"></div></div><p class="turn-instruction" id="turnInstr"></p></div>'+
        '<div class="card hidden" id="logCard"><h2>What happened</h2><div class="log" id="log"></div></div>'+
        '<div class="card"><details><summary>How to play</summary>'+o.how+'</details></div></div></main>';
    document.body.insertBefore(w, document.body.firstChild);
    var $ = function(id){ return document.getElementById(id); }, stage = $('tblStage');
    var ctx = null, lastEv = null, waitKey = null, waitUntil = 0, woke = true, autoKey = null, autoAt = 0;

    function people(c){
      return '<div class="kit-pl'+(c.n>6 ? ' many' : '')+'">'+c.names.slice(0, c.n).map(function(nm, i){
        var on = !c.over && c.pending.indexOf(i)!==-1, num = /^Player (\d+)$/.exec(nm), ini = num ? num[1] : (nm.replace(/[^\p{L}\p{N}]/gu,'').charAt(0) || '?').toUpperCase();   // "Player 3" shows a 3
        return '<div class="kit-p '+(on?'on':'')+(o.isOut && o.isOut(c, i) ? ' off':'')+'" data-seat="'+i+'" style="--c:'+c.colors[i]+'"><span class="av">'+esc(ini)+'</span><span class="tx"><b>'+(i===c.viewer && (c.mode==='online' || c.humans.length===1) ? 'You' : esc(nm))+'</b><small>'+(o.status ? o.status(c, i) : '')+'</small></span></div>';
      }).join('')+'</div>';
    }
    function render(c){
      ctx = c; w.classList.toggle('playing', !!c);
      $('turnCard').classList.toggle('hidden', !c); $('logCard').classList.toggle('hidden', !c);
      if(!c){ lastEv = null; return; }
      var key = (c.room.gamesPlayed||0)+':'+(c.g.evn||0), fresh = lastEv!==null && lastEv!==key && c.g.ev;
      if(lastEv===null || lastEv.split(':')[0]!==key.split(':')[0]) if(o.newGame) o.newGame(c);
      lastEv = key;
      if(o.botWait && !c.over){ var bw = o.botWait(c); if(bw && bw.key!==waitKey){ waitKey = bw.key; waitUntil = Date.now()+bw.ms; woke = false; } }
      SG.cards.paint(stage, people(c)+'<div class="kit-body">'+o.draw(c)+'</div>');
      if(o.after) o.after(c, stage);
      if(fresh && o.event) o.event(c.view.ev || c.g.ev, c);
      var t = c.over ? -1 : o.R.turn(c.g), mine = c.act>=0;
      $('turnChip').style.background = t>=0 ? c.colors[t] : 'transparent';
      $('turnName').textContent = c.over ? 'Game over' : t>=0 ? c.names[t] : (o.together || 'Everyone at once');
      $('turnInstr').textContent = c.over ? c.over.text : o.instr ? o.instr(c) : mine ? 'Your move.' : t>=0 ? 'Waiting for '+c.names[t]+'.' : '';
      $('log').innerHTML = (c.g.log||[]).slice(-16).map(function(e){ return '<div class="'+(e.win?'win':'')+'">'+esc(e.text)+'</div>'; }).join('');
    }
    stage.addEventListener('click', function(e){
      if(!ctx) return;
      var el = e.target.closest('[data-mv],[data-ui]'); if(!el || el.disabled || !stage.contains(el)) return;
      if(el.dataset.mv){ if(ctx.act<0){ if(!ctx.over) ctx.flash('Not your turn yet.'); return; } SG.sfx && SG.sfx.tick(); ctx.send(JSON.parse(el.dataset.mv)); return; }
      var f = o.ui && o.ui[el.dataset.ui]; if(f && f.call(o.ui, el, ctx, e)) table.render();
    });
    var table = SG.table({
      R:o.R, collection:o.rooms, countWord:o.countWord, defaultCount:o.defaultCount, options:o.options, people:o.people, race:o.race, open:o.open, shared:o.shared, defaultBot:o.defaultBot, ownClock:o.ownClock,
      colors:o.colors || ['#F0614F','#3FD9A0','#F5B342','#7B86FF','#E077B0','#46D2F0'],
      botNames:o.botNames || ['Ada 🤖','Turing 🤖','Hopper 🤖','Nova 🤖','Pixel 🤖','Gizmo 🤖','Echo 🤖','Vega 🤖','Orbit 🤖','Cosmo 🤖','Comet 🤖','Bolt 🤖'],
      botDelay:o.botWait ? 60 : o.botDelay, botSpread:o.botWait ? 200 : undefined,
      botSeat:o.botSeat ? function(seats){ return o.botSeat(seats, ctx); } : null,
      paused:function(){ return Date.now()<waitUntil || !!(o.paused && o.paused()); },
      render:render,
      idle:function(el){ SG.cards.paint(el, '<div class="kit-idle"><i>'+o.icon+'</i><p>'+o.tagline+'</p></div>'); },
      result:o.result || function(c){
        var sc = o.score && L(c.n).map(function(i){ return {i:i, v:o.score(c, i)}; });
        return '<p style="margin:0 0 8px">'+esc(c.over.text)+'</p>'+(sc ? sc.sort(function(a,b){ return (o.low?-1:1)*(b.v-a.v); }).map(function(r){ return '<div class="kit-res"><span class="chip" style="background:'+c.colors[r.i]+'"></span>'+esc(c.names[r.i])+'<span class="r">'+r.v+'</span></div>'; }).join('') : '');
      },
      tick:function(){
        if(!woke && Date.now()>=waitUntil){ woke = true; table.render(); }
        if(o.tick) o.tick(ctx);
        if(!o.auto || !ctx || ctx.over || !ctx.host) return;
        var a = o.auto(ctx); if(!a){ autoKey = null; return; }
        if(a.key!==autoKey){ autoKey = a.key; autoAt = Date.now()+a.ms; return; }
        if(Date.now()>=autoAt){ autoAt = Date.now()+4000; var s = ctx.act>=0 ? ctx.act : ctx.mySeat>=0 ? ctx.mySeat : ctx.pending[0]; if(s!==undefined) table.debug.send(a.move, s); }
      }
    });
    table.stage = stage; table.ctx = function(){ return ctx; };
    return table;
  };
  function L(n){ return window.SGLogic.range(n); }
  // a playing-card shaped button. o: {top, big, sub, color, on, small, mv, ui, attrs, dim}
  SG.kit.mv = function(m){ return "data-mv='"+JSON.stringify(m).replace(/'/g,'&#39;')+"'"; };
})();
