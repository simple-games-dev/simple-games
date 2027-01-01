/* Tidepool — the rules, in the standard game shape (see "The standard game shape" in README.md).
   A two-player game of hexagonal sea creatures. There is no board: the creatures themselves grow into
   one connected reef. Close all six sides of your rival's Pearl to win.
   Pure: no DOM, no Firebase, no clock. Works in the browser (window.Tidepool) and in Node.

   A turn is one of two things:
     place  a creature from your hand on an empty hex that touches your own creatures and no rival's
            (the very first two creatures just go side by side)
     move   one of your creatures already in the reef, once your Pearl is down
   The Pearl must be down by your 4th turn. The reef may never split, not even while a creature is moving,
   and a creature that slides can't squeeze through a gap that is too tight for it.

   Creatures (how many each player has):
     pearl    1   slides 1 step. Surrounded on all six sides = lost
     crab     2   1 step, and may climb on top of others. Whatever is underneath can't move
     shrimp   3   leaps in a straight line over one or more creatures to the first empty hex
     eel      3   slides any distance around the outside of the reef
     seahorse 2   slides exactly 3 steps
     urchin   1   never moves, but may be placed next to anybody, even right beside the rival's Pearl

   The tide: after 60 turns in a row without a new creature the tide comes in, and the Pearl with fewer
   neighbours wins. So every game ends.

   State (plain JSON): pieces[{id, p, k, q, r, z}] (axial hex coordinates, z = height in a stack),
     hands[{pearl, crab, …}, {…}], current, turns[2], quiet, last{id, k, p, from{q,r}|null, to{q,r}, t}|null,
     winner null|0|1|2 (2 = draw), endBy, log[{text,win}]
   Moves: {t:'place', k, q, r}   {t:'move', id, q, r}   {t:'pass'} (only when nothing else is possible)
*/
(function(root){
  var KINDS = ['pearl','crab','shrimp','eel','seahorse','urchin'];
  var COUNT = {pearl:1, crab:2, shrimp:3, eel:3, seahorse:2, urchin:1};
  var NAMES = {pearl:'Pearl', crab:'Crab', shrimp:'Shrimp', eel:'Eel', seahorse:'Seahorse', urchin:'Urchin'};
  var DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];      // in order around the hex
  var TIDE = 60;

  function key(q, r){ return q*1000 + r; }
  function nameOf(s, p){ return (s.players && s.players[p] && s.players[p].name) || ('Player '+(p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length>80) s.log.splice(0, s.log.length-80); }

  // what lies where: {h: height per hex, top: topmost piece per hex}
  function field(s, without){
    var h = {}, top = {};
    for(var i=0;i<s.pieces.length;i++){
      var x = s.pieces[i]; if(x===without) continue;
      var k = key(x.q, x.r); h[k] = (h[k]||0) + 1;
      if(!top[k] || top[k].z < x.z) top[k] = x;
    }
    return {h:h, top:top};
  }
  function isTop(s, x){ for(var i=0;i<s.pieces.length;i++){ var y = s.pieces[i]; if(y!==x && y.q===x.q && y.r===x.r && y.z>x.z) return false; } return true; }

  // is everything still one reef?
  function connected(f){
    var ks = Object.keys(f.h); if(ks.length<2) return true;
    var first = +ks[0], seen = {}, st = [f.top[first]], n = 1; seen[first] = 1;
    while(st.length){
      var x = st.pop();
      for(var d=0;d<6;d++){ var k = key(x.q+DIRS[d][0], x.r+DIRS[d][1]); if(f.h[k] && !seen[k]){ seen[k] = 1; n++; st.push(f.top[k]); } }
    }
    return n===ks.length;
  }

  // one step from (q,r) in direction d. climb: may go up, down and along the top (the crab)
  function step(f, q, r, d, climb){
    var a = DIRS[(d+5)%6], b = DIRS[(d+1)%6], nq = q+DIRS[d][0], nr = r+DIRS[d][1];
    var h1 = f.h[key(q+a[0], r+a[1])]||0, h2 = f.h[key(q+b[0], r+b[1])]||0, from = f.h[key(q,r)]||0, to = f.h[key(nq,nr)]||0;
    if(!climb){
      if(to) return false;
      return (h1>0) !== (h2>0);                   // one shoulder on the reef, the other free: not too tight, and never adrift
    }
    var lvl = Math.max(from, to);
    if(Math.min(h1, h2) > lvl) return false;      // too tight between two taller stacks
    return lvl>0 || h1>0 || h2>0;
  }

  // every hex piece x can go to
  function targets(s, x){
    if(x.k==='urchin' || !isTop(s, x)) return [];
    var f = field(s, x);
    if(!f.h[key(x.q,x.r)] && !connected(f)) return [];
    var out = [], d, k;
    if(x.k==='pearl' || x.k==='crab'){
      for(d=0;d<6;d++) if(step(f, x.q, x.r, d, x.k==='crab')) out.push({q:x.q+DIRS[d][0], r:x.r+DIRS[d][1]});
    } else if(x.k==='shrimp'){
      for(d=0;d<6;d++){
        var q = x.q+DIRS[d][0], r = x.r+DIRS[d][1]; if(!f.h[key(q,r)]) continue;
        while(f.h[key(q,r)]){ q += DIRS[d][0]; r += DIRS[d][1]; }
        out.push({q:q, r:r});
      }
    } else if(x.k==='eel'){
      var seen = {}, st = [[x.q,x.r]]; seen[key(x.q,x.r)] = 1;
      while(st.length){
        var c = st.pop();
        for(d=0;d<6;d++){ k = key(c[0]+DIRS[d][0], c[1]+DIRS[d][1]); if(!seen[k] && step(f, c[0], c[1], d)){ seen[k] = 1; st.push([c[0]+DIRS[d][0], c[1]+DIRS[d][1]]); out.push({q:c[0]+DIRS[d][0], r:c[1]+DIRS[d][1]}); } }
      }
    } else if(x.k==='seahorse'){
      var got = {};
      (function walk(q, r, n, path){
        for(var e=0;e<6;e++){
          var a = q+DIRS[e][0], b = r+DIRS[e][1], kk = key(a,b);
          if(path.indexOf(kk)>=0 || !step(f, q, r, e)) continue;
          if(n===3){ if(!got[kk]){ got[kk] = 1; out.push({q:a, r:b}); } } else walk(a, b, n+1, path.concat(kk));
        }
      })(x.q, x.r, 1, [key(x.q,x.r)]);
    }
    return out;
  }

  // empty hexes where player p may place. any: next to anybody (the urchin)
  function spots(s, p, any){
    if(!s.pieces.length) return [{q:0, r:0}];
    var f = field(s), out = [], seen = {}, first = s.pieces.length===1;
    for(var i=0;i<s.pieces.length;i++) for(var d=0;d<6;d++){
      var q = s.pieces[i].q+DIRS[d][0], r = s.pieces[i].r+DIRS[d][1], k = key(q,r);
      if(seen[k] || f.h[k]) continue; seen[k] = 1;
      var mine = false, theirs = false;
      for(var e=0;e<6;e++){ var t = f.top[key(q+DIRS[e][0], r+DIRS[e][1])]; if(t){ if(t.p===p) mine = true; else theirs = true; } }
      if(any || first || (mine && !theirs)) out.push({q:q, r:r});
    }
    return out;
  }
  function pearlOf(s, p){ for(var i=0;i<s.pieces.length;i++) if(s.pieces[i].k==='pearl' && s.pieces[i].p===p) return s.pieces[i]; return null; }
  // how many of the six sides of p's Pearl are closed (0 when it isn't down yet)
  function around(s, p){
    var x = pearlOf(s, p), n = 0; if(!x) return 0;
    var f = field(s); for(var d=0;d<6;d++) if(f.h[key(x.q+DIRS[d][0], x.r+DIRS[d][1])]) n++;
    return n;
  }

  function setup(){
    var hand = function(){ var h = {}; KINDS.forEach(function(k){ h[k] = COUNT[k]; }); return h; };
    return {pieces:[], hands:[hand(), hand()], current:0, turns:[0,0], quiet:0, last:null, winner:null, endBy:'',
            log:[{text:'Low tide. The pool is empty, so place the first creature.', win:false}]};
  }
  function turn(s){ return (s.winner===null || s.winner===undefined) ? s.current : -1; }
  function mustPearl(s, p){ return s.hands[p].pearl>0 && s.turns[p]>=3; }

  function legalMoves(s, seat){
    var p = turn(s); if(p<0 || (seat!==undefined && seat!==p)) return [];
    var out = [], h = s.hands[p], need = mustPearl(s, p), norm = null, any = null;
    KINDS.forEach(function(k){
      if(!h[k] || (need && k!=='pearl')) return;
      var list = k==='urchin' ? (any = any || spots(s, p, true)) : (norm = norm || spots(s, p, false));
      list.forEach(function(c){ out.push({t:'place', k:k, q:c.q, r:c.r}); });
    });
    if(!h.pearl) s.pieces.forEach(function(x){ if(x.p===p) targets(s, x).forEach(function(c){ out.push({t:'move', id:x.id, q:c.q, r:c.r}); }); });
    return out.length ? out : [{t:'pass'}];
  }

  // the move itself, without checks or log lines (the computer player uses this too)
  function play(s, m){
    var p = s.current;
    if(m.t==='place'){
      var x = {id:m.k+p+s.hands[p][m.k], p:p, k:m.k, q:m.q, r:m.r, z:0};
      s.hands[p][m.k]--; s.pieces.push(x); s.quiet = 0;
      s.last = {t:'place', id:x.id, k:m.k, p:p, from:null, to:{q:m.q, r:m.r}};
    } else if(m.t==='move'){
      var y = null; for(var i=0;i<s.pieces.length;i++) if(s.pieces[i].id===m.id) y = s.pieces[i];
      var z = 0; for(var j=0;j<s.pieces.length;j++){ var o = s.pieces[j]; if(o!==y && o.q===m.q && o.r===m.r) z = Math.max(z, o.z+1); }
      s.last = {t:'move', id:y.id, k:y.k, p:p, from:{q:y.q, r:y.r}, to:{q:m.q, r:m.r}};
      y.q = m.q; y.r = m.r; y.z = z; s.quiet++;
    } else { s.quiet++; s.last = {t:'pass', id:null, k:null, p:p, from:null, to:null}; }
    s.turns[p]++;
    var a = around(s, 0), b = around(s, 1);
    if(a===6 || b===6){ s.winner = a===6 && b===6 ? 2 : a===6 ? 1 : 0; s.endBy = 'pearl'; }
    else if(s.quiet>=TIDE){ s.winner = a===b ? 2 : a<b ? 0 : 1; s.endBy = 'tide'; }
    else s.current = 1-p;
  }

  function same(a, b){ return a.t===b.t && a.k===b.k && a.id===b.id && a.q===b.q && a.r===b.r; }
  function applyMove(s, m){
    var p = turn(s);
    if(p<0) return 'The game is over.';
    if(!legalMoves(s, p).some(function(x){ return same(x, m); })){
      if(m.t==='place') return mustPearl(s, p) ? 'Your Pearl has to go down this turn.' : 'That creature can\'t be placed there.';
      if(m.t==='move' && s.hands[p].pearl) return 'Place your Pearl first. Then your creatures can move.';
      return m.t==='pass' ? 'You still have a move.' : 'That creature can\'t get there.';
    }
    var under = m.t==='move' && s.pieces.some(function(x){ return x.q===m.q && x.r===m.r; });
    play(s, m);
    var n = nameOf(s, p), k = s.last.k ? NAMES[s.last.k] : '';
    if(m.t==='place') log(s, n+' placed '+(m.k==='pearl' ? 'the Pearl' : (/^[AEIOU]/.test(k) ? 'an ' : 'a ')+k)+'.');
    else if(m.t==='move') log(s, n+(under ? ' climbed on top with a '+k : ' moved '+(s.last.k==='pearl' ? 'the Pearl' : (/^[AEIOU]/.test(k) ? 'an ' : 'a ')+k))+'.');
    else log(s, n+' has no move and passes.');
    if(s.winner!==null) log(s, winner(s).text, true);
  }
  function winner(s){
    if(s.winner===null || s.winner===undefined) return null;
    var tide = s.endBy==='tide';
    if(s.winner===2) return {seats:[], text: tide ? 'The tide comes in over two equally crowded Pearls. A draw.' : 'Both Pearls were closed in at once. A draw.'};
    return {seats:[s.winner], text: nameOf(s, s.winner)+' wins: '+(tide ? 'the tide came in and '+nameOf(s, 1-s.winner)+'\'s Pearl was more crowded.' : nameOf(s, 1-s.winner)+'\'s Pearl is closed in.')};
  }

  var Tidepool = {
    id:'tidepool', title:'Tidepool', minPlayers:2, maxPlayers:2,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    KINDS:KINDS, COUNT:COUNT, NAMES:NAMES, DIRS:DIRS, TIDE:TIDE,
    key:key, field:field, isTop:isTop, targets:targets, spots:spots, around:around, pearlOf:pearlOf, mustPearl:mustPearl, play:play
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Tidepool; else root.Tidepool = Tidepool;
})(this);
