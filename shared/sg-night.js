/* sg-night.js — rules for "night falls" games (Palermo, Wolf Night): secret killers, a town that votes, and no narrator,
   because the phones do that job. Standard game shape. Needs sg-logic.js. Pure: no DOM, no clock.

   SGNight.make({id, title, roles(n, extra) -> [role names, one per player]})   (games/palermo/logic.js, games/wolves/logic.js)

   Roles:  killer   picks the victim with the other killers          hidden   a killer who looks innocent to the detective
           cop      learns every night whether somebody is a killer   seer     learns somebody's exact role
           doc      saves one person a night, never the same twice   witch    one save and one poison in the whole game
           hunter   takes somebody along when they die               fool     wins alone when voted out
           snitch   on the killers' side and knows them; they don't know the snitch
           cit      no power: names the person they suspect, and the most named one becomes the talk of the town

   State: role[], alive[], day, ph, step[] (0 choosing, 1 looking at the answer, 2 done), pick[], act[] ('save'|'kill' for the witch),
          seen[{p,q,r}] (what cop and seer learned), guard[] (who each doc saved last), pot[{s,k}] (the witch's bottles), votes[] (-2 not yet, -1 nobody),
          ready[], talk (talk of the town or -1), dead[] (last night), out (voted out or -1), hunt (hunter who may shoot), quiet, open, show.
   Phases: night -> day (talking) -> vote -> dusk (the result) -> night …; shot = a dying hunter aims.
   Moves:  {t:'pick',p,q[,a]} {t:'ok',p} at night; {t:'ready',p[,all]} by day and at dusk; {t:'vote',p,q}; {t:'hands',p,q} (one device, show of hands); {t:'shoot',p,q}.
   In every night each living player does the same two taps, so passing one phone around gives nothing away. */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('./sg-logic.js') : root.SGLogic;
  var BAD = {killer:1, hidden:1}, EVIL = {killer:1, hidden:1, snitch:1};
  function living(s){ return K.range(s.n).filter(function(p){ return s.alive[p]; }); }
  function fill(s, x){ return K.range(s.n).map(function(){ return x; }); }

  function make(cfg){
    var NAME = cfg.names;
    function setup(n, o){
      var s = K.base(n, o); o = o || {};
      s.role = K.shuffle(s, cfg.roles(n, o.extra!=='few')); s.alive = fill(s, true); s.day = 0; s.show = o.show!=='no'; s.open = o.vote==='open'; s.deadly = o.first==='deadly';
      s.seen = []; s.guard = fill(s, -1); s.pot = K.range(n).map(function(){ return {s:true, k:true}; }); s.talk = -1; s.dead = []; s.out = -1; s.hunt = -1; s.after = ''; s.last = [];
      night(s); return s;
    }
    function night(s){ s.day++; s.ph = 'night'; s.step = fill(s, 0); s.pick = fill(s, -1); s.act = fill(s, ''); s.votes = fill(s, -2); s.ready = fill(s, false); s.quiet = s.day===1 && !s.deadly; K.log(s, 'Night '+s.day+' falls.'); K.ev(s, 'night', {}); }
    // may this player choose somebody tonight? (on a quiet first night most people only look at their role)
    function asks(s, p){ var r = s.role[p]; if(!s.quiet) return true; return r==='cop' || r==='seer'; }
    function targets(s, p){
      var r = s.role[p], a = living(s);
      if(BAD[r]) return a.filter(function(q){ return !BAD[s.role[q]]; });
      if(r==='doc') return a.filter(function(q){ return q!==s.guard[p]; });
      return a.filter(function(q){ return q!==p; });
    }
    function legalMoves(s, seat){
      var out = []; if(s.over) return out;
      if(s.ph==='shot'){ if(seat<0 || seat===s.hunt) living(s).forEach(function(q){ out.push({t:'shoot', p:s.hunt, q:q}); }); return out; }
      living(s).forEach(function(p){
        if(seat>=0 && seat!==p) return;
        if(s.ph==='night'){
          if(s.step[p]===1){ out.push({t:'ok', p:p}); return; } if(s.step[p]===2) return;
          if(!asks(s, p)){ out.push({t:'ok', p:p}); return; }
          if(s.role[p]==='witch'){ out.push({t:'pick', p:p, q:-1, a:''}); if(s.pot[p].s) living(s).forEach(function(q){ out.push({t:'pick', p:p, q:q, a:'save'}); }); if(s.pot[p].k) targets(s, p).forEach(function(q){ out.push({t:'pick', p:p, q:q, a:'kill'}); }); return; }
          targets(s, p).forEach(function(q){ out.push({t:'pick', p:p, q:q}); });
        } else if(s.ph==='vote'){ if(s.votes[p]===-2){ out.push({t:'vote', p:p, q:-1}); living(s).forEach(function(q){ if(q!==p) out.push({t:'vote', p:p, q:q}); }); } }
        else if(!s.ready[p]) out.push({t:'ready', p:p});
      });
      return out;
    }
    function isLegal(s, m, seat){
      if(!m || s.over || (seat>=0 && m.p!==seat)) return false;
      if(m.t==='hands') return s.ph==='vote' && s.open && !!s.alive[m.p] && (m.q===-1 || !!s.alive[m.q]);
      if(m.t==='ready' && m.all) return (s.ph==='day' || s.ph==='dusk') && !!s.alive[m.p];
      return legalMoves(s, m.p).some(function(x){ return x.t===m.t && x.q===m.q && (x.a||'')===(m.a||''); });
    }
    function die(s, p, how){ s.alive[p] = false; s.last.push({p:p, how:how}); if(s.role[p]==='hunter') s.hunt = p; }
    function tell(s, p){ return s.show ? ' They were: '+NAME[s.role[p]]+'.' : ''; }
    function top(list, n){ var c = K.range(n).map(function(q){ return list.filter(function(x){ return x===q; }).length; }), m = Math.max.apply(null, c), w = K.range(n).filter(function(q){ return c[q]===m; }); return m ? {w:w, m:m} : {w:[], m:0}; }
    function dawn(s){
      var kill = [], safe = [], poison = [], word = [];
      living(s).forEach(function(p){
        var q = s.pick[p], r = s.role[p]; if(r==='doc' && asks(s, p)) s.guard[p] = q; if(q<0) return;
        if(BAD[r]) kill.push(q); else if(r==='doc') safe.push(q);
        else if(r==='witch'){ if(s.act[p]==='save'){ safe.push(q); s.pot[p].s = false; } else { poison.push(q); s.pot[p].k = false; } }
        else if(r!=='cop' && r!=='seer') word.push(q);
      });
      s.dead = []; s.last = []; s.out = -1; var v = top(kill, s.n).w, hit = v.length ? v[K.int(s, v.length)] : -1;
      if(hit>=0 && safe.indexOf(hit)===-1) s.dead.push(hit);
      poison.forEach(function(q){ if(s.dead.indexOf(q)===-1) s.dead.push(q); });
      s.dead.sort(function(a, b){ return a-b; });
      s.dead.forEach(function(p){ die(s, p, 'night'); K.log(s, K.name(s, p)+' did not wake up.'+tell(s, p)); });
      if(!s.dead.length) K.log(s, 'Morning comes and everybody is alive.');
      var t = top(word.filter(function(q){ return s.alive[q]; }), s.n); s.talk = t.w.length===1 && t.m>1 ? t.w[0] : -1;
      if(s.talk>=0) K.log(s, 'The whole town is whispering about '+K.name(s, s.talk)+'.');
      K.ev(s, 'dawn', {n:s.dead.length}); go(s, 'day');
    }
    // after a death: the hunter shoots first, then see whether somebody has won, then the next phase
    function go(s, ph){
      if(s.hunt>=0){ s.after = ph; s.ph = 'shot'; K.log(s, K.name(s, s.hunt)+' was the hunter, and takes one last shot.'); K.ev(s, 'hunter', {p:s.hunt}); return; }
      var a = living(s), bad = a.filter(function(p){ return BAD[s.role[p]]; }).length;
      if(!bad) return K.finish(s, K.range(s.n).filter(function(p){ return !EVIL[s.role[p]] && s.role[p]!=='fool'; }), cfg.town);
      if(bad*2>=a.length) return K.finish(s, K.range(s.n).filter(function(p){ return EVIL[s.role[p]]; }), cfg.evil);
      if(ph==='night') return night(s);
      s.ph = ph; s.ready = fill(s, false); s.votes = fill(s, -2);
    }
    function count(s, q){
      s.last = []; s.dead = []; s.out = q;
      if(q<0) K.log(s, 'The town cannot agree. Nobody is sent away.');
      else {
        K.log(s, K.name(s, q)+' is voted out.'+tell(s, q)); K.ev(s, 'out', {p:q}); die(s, q, 'vote');
        if(s.role[q]==='fool') return K.finish(s, [q], K.name(s, q)+' was the fool and wanted exactly this. The fool wins!');
      }
      if(q<0) K.ev(s, 'none', {});
      go(s, 'dusk');
    }
    function applyMove(s, m){
      if(m.t==='pick'){ s.pick[m.p] = m.q; s.act[m.p] = m.a || ''; s.step[m.p] = 1; var r = s.role[m.p]; if(r==='cop') s.seen.push({p:m.p, q:m.q, r:s.role[m.q]==='killer' ? 'yes' : 'no', d:s.day}); if(r==='seer') s.seen.push({p:m.p, q:m.q, r:s.role[m.q], d:s.day}); return; }
      if(m.t==='ok'){ s.step[m.p] = 2; if(living(s).every(function(p){ return s.step[p]===2; })) dawn(s); return; }
      if(m.t==='ready'){ s.ready[m.p] = true; if(!m.all && !living(s).every(function(p){ return s.ready[p]; })) return; if(s.ph==='dusk') go(s, 'night'); else { go(s, 'vote'); K.ev(s, 'vote', {}); } return; }
      if(m.t==='hands') return count(s, m.q);
      if(m.t==='vote'){ s.votes[m.p] = m.q; var a = living(s); if(a.some(function(p){ return s.votes[p]===-2; })) return; var v = a.map(function(p){ return s.votes[p]; }), t = top(v, s.n), none = v.filter(function(q){ return q<0; }).length; return count(s, t.w.length===1 && t.m>none ? t.w[0] : -1); }
      if(m.t==='shoot'){ var h = s.hunt; s.hunt = -1; K.log(s, K.name(s, h)+' takes '+K.name(s, m.q)+' along.'+tell(s, m.q)); K.ev(s, 'shoot', {p:m.q}); die(s, m.q, 'shot'); go(s, s.after); }
    }
    // what one player may know; the dead see everything
    function view(s, seat){
      var v = K.clone(s), all = !!s.over || (seat>=0 && !s.alive[seat] && seat!==s.hunt), me = seat>=0 ? s.role[seat] : ''; delete v.rng; v.me = seat;
      v.role = s.role.map(function(r, p){ return all || p===seat || (!s.alive[p] && s.show) || p===s.hunt || (r!=='snitch' && EVIL[me] && BAD[r]) ? r : ''; });
      v.seen = s.seen.filter(function(x){ return all || x.p===seat; });
      if(!all){ var mates = function(p){ return p===seat || (BAD[me] && BAD[s.role[p]]); }; v.pick = s.pick.map(function(q, p){ return mates(p) ? q : -1; }); v.act = s.act.map(function(a, p){ return p===seat ? a : ''; }); v.guard = s.guard.map(function(g, p){ return p===seat ? g : -1; }); v.pot = s.pot.map(function(x, p){ return p===seat ? x : {s:true, k:true}; }); }
      if(s.ph==='vote' && !s.open) v.votes = s.votes.map(function(q, p){ return p===seat || q===-2 ? q : 99; });
      if(seat>=0 && s.alive[seat] && s.ph==='night'){ v.can = asks(s, seat); v.to = targets(s, seat); }
      return v;
    }
    // computers can't talk, so they listen: to what they know, to the talk of the town and to votes on the table
    function bot(v, seat, level){
      var r = v.role[seat], a = K.range(v.n).filter(function(p){ return v.alive[p]; }), others = a.filter(function(p){ return p!==seat; }), P = function(l){ return K.pick(l); };
      if(v.ph==='shot') return {t:'shoot', p:seat, q:P(a)};
      if(v.ph==='day' || v.ph==='dusk') return {t:'ready', p:seat};
      var known = v.seen.filter(function(x){ return v.alive[x.q] && (x.r==='yes' || BAD[x.r]); }).map(function(x){ return x.q; }), cleared = v.seen.filter(function(x){ return x.r!=='yes' && !BAD[x.r]; }).map(function(x){ return x.q; });
      if(v.ph==='night'){
        if(v.step[seat]===1 || !v.can) return {t:'ok', p:seat};
        if(r==='witch'){ var x = Math.random(); if(v.pot[seat].s && x<.3) return {t:'pick', p:seat, q:x<.15 ? seat : P(others), a:'save'}; if(v.pot[seat].k && v.day>2 && x>.75) return {t:'pick', p:seat, q:v.talk>=0 && v.talk!==seat && v.alive[v.talk] ? v.talk : P(others), a:'kill'}; return {t:'pick', p:seat, q:-1, a:''}; }
        if(BAD[r]){ var mate = a.filter(function(p){ return p!==seat && BAD[v.role[p]] && v.pick[p]>=0; })[0]; if(mate!==undefined) return {t:'pick', p:seat, q:v.pick[mate]}; }
        if(r==='cop' || r==='seer'){ var fresh = v.to.filter(function(q){ return !v.seen.some(function(x){ return x.q===q; }); }); return {t:'pick', p:seat, q:P(fresh.length ? fresh : v.to)}; }
        return {t:'pick', p:seat, q:P(v.to)};
      }
      if(v.votes[seat]!==-2) return null;
      if(known.length && !EVIL[r]) return {t:'vote', p:seat, q:known[0]};
      var pool = others.filter(function(q){ return EVIL[r] ? !BAD[v.role[q]] : cleared.indexOf(q)===-1; }); if(!pool.length) pool = others;
      var seenVotes = v.open ? top(v.votes.filter(function(q){ return q>=0 && q<99 && pool.indexOf(q)!==-1; }), v.n) : {w:[], m:0};
      if(seenVotes.m>1 && Math.random()<.7) return {t:'vote', p:seat, q:seenVotes.w[0]};
      if(pool.indexOf(v.talk)!==-1 && Math.random()<.6) return {t:'vote', p:seat, q:v.talk};
      return {t:'vote', p:seat, q:P(pool)};
    }
    return {id:cfg.id, title:cfg.title, minPlayers:5, maxPlayers:12, setup:setup, turn:function(s){ return s.ph==='shot' && !s.over ? s.hunt : -1; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
      clock:function(s){ return s.ph+s.day; }, slow:function(s){ return s.ph==='day' ? 4 : 1; }, NAME:NAME, BAD:BAD, EVIL:EVIL, living:living, targets:targets, randomGames:120};
  }
  var S = {make:make};
  if(N) module.exports = S; else root.SGNight = S;
})(this);
