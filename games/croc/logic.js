/* Snappy Croc — rules in the standard game shape (see README.md). Press a tooth; one of them is sore and the jaws snap.
   State: teeth '1111…' (0 = pressed), sore, lives[], t. Move: {t:'press', i} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic, N = 13;
  function jaw(s){ s.teeth = new Array(N+1).join('1'); s.sore = K.int(s, N); s.jaws++; }
  function setup(n, o){
    var s = K.base(n, o); s.lives = K.range(n).map(function(){ return (o && o.lives) || 2; }); s.t = 0; s.jaws = 0; jaw(s);
    K.log(s, 'The croc opens wide. '+K.name(s, 0)+' goes first.'); return s;
  }
  function next(s, p){ do{ p = (p+1) % s.n; } while(!s.lives[p]); return p; }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; return K.range(N).filter(function(i){ return s.teeth[i]==='1'; }).map(function(i){ return {t:'press', i:i}; }); }
  function applyMove(s, m){
    var p = s.t;
    if(m.i!==s.sore){ s.teeth = s.teeth.slice(0, m.i)+'0'+s.teeth.slice(m.i+1); K.ev(s, 'press', {p:p, i:m.i}); s.t = next(s, p); return; }
    s.lives[p]--; K.ev(s, 'snap', {p:p, i:m.i, out:!s.lives[p]});
    K.log(s, 'SNAP! The croc bites '+K.name(s, p)+(s.lives[p] ? ' ('+s.lives[p]+' '+(s.lives[p]===1?'life':'lives')+' left).' : ', who is out.'));
    var alive = K.range(s.n).filter(function(i){ return s.lives[i]; });
    if(alive.length===1){ K.finish(s, alive, K.name(s, alive[0])+' still has all their fingers and wins!'); return; }
    jaw(s); s.t = next(s, p);
  }
  function view(s){ var v = K.clone(s); delete v.rng; delete v.sore; return v; }
  function bot(v){ return K.pick(legalMoves(v, v.t)); }
  var G = {id:'croc', title:'Snappy Croc', minPlayers:2, maxPlayers:6, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, TEETH:N};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Croc = G;
})(this);
