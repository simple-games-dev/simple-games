/* Doodle Chain — draw it, guess it, draw the guess. Standard game shape, everyone at once, people only.
   State: step, steps, word[] per book, book[{e:[{p, d or w}]}], sent[], ph make|show, fav[{b,k}] per player ({b:-1} not yet), pts[], round, rounds.
   Book b is with player (b+step) % n. Even steps draw, odd steps guess. Moves: {t:'draw',p,d} {t:'guess',p,w} {t:'fav',p,b,k} (b -2: none) */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('../../shared/sg-logic.js') : root.SGLogic, D = N ? require('../../shared/sg-draw.js') : root.SGDraw, W = N ? require('../../shared/sg-words.js') : root.SGWords;
  function bare(x){ return String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').trim().replace(/^(the|an|a|ο|η|το|τα|οι|ενασ|ενα|μια)\s+(?=.{2})/, '').replace(/[^a-z0-9α-ω]/g, '').replace(/s$/, ''); }
  var EL = {}; W.all.forEach(function(w){ EL[bare(W.el[w])] = bare(w); });   // a Greek guess counts for the English word, and the other way round
  function norm(x){ x = bare(x); return EL[x] || x; }
  function deal(s){ s.word = K.range(s.n).map(function(){ return s.bag.pop(); }); s.book = K.range(s.n).map(function(){ return {e:[]}; }); s.step = 0; s.sent = K.range(s.n).map(function(){ return false; }); s.fav = K.range(s.n).map(function(){ return {b:-1, k:0}; }); s.ph = 'make'; }
  function setup(n, o){ var s = K.base(n, o); s.rounds = (o && o.rounds) || 1; s.steps = n===3 ? 4 : n-(n%2); s.round = 1; s.pts = K.range(n).map(function(){ return 0; }); s.bag = K.shuffle(s, W.all.slice()).slice(0, n*s.rounds); deal(s); K.log(s, 'Everyone draws a secret word.'); return s; }
  function holds(s, p){ return ((p-s.step)%s.n+s.n)%s.n; }
  function ent(s, m){ return s.book[m.b] && s.book[m.b].e[m.k]; }
  function legalMoves(s, seat){
    var out = []; if(s.over) return out; K.range(s.n).forEach(function(p){ if(seat>=0 && p!==seat) return;
      if(s.ph==='make'){ if(!s.sent[p]) out.push(s.step%2 ? {t:'guess', p:p, w:W.all[(p*7+s.step*13)%W.all.length]} : {t:'draw', p:p, d:D.sample(4)}); return; }
      if(s.fav[p].b===-1){ out.push({t:'fav', p:p, b:-2, k:0}); s.book.forEach(function(b, i){ b.e.forEach(function(e, k){ if(e.p!==p) out.push({t:'fav', p:p, b:i, k:k}); }); }); } }); return out;
  }
  function isLegal(s, m, seat){ if(!m || s.over || !(m.p>=0 && m.p<s.n) || (seat>=0 && seat!==m.p)) return false; if(s.ph==='make'){ if(s.sent[m.p]) return false; return s.step%2 ? m.t==='guess' && typeof m.w==='string' && m.w.trim().length>0 && m.w.length<=40 : m.t==='draw' && D.ok(m.d); } return m.t==='fav' && s.fav[m.p].b===-1 && (m.b===-2 || (!!ent(s, m) && ent(s, m).p!==m.p)); }
  function home(s, b){ var e = s.book[b].e; return norm(e[e.length-1].w)===norm(s.word[b]); }
  function applyMove(s, m){
    if(s.ph==='make'){ var b = holds(s, m.p); s.book[b].e.push(m.t==='draw' ? {p:m.p, d:m.d} : {p:m.p, w:m.w.trim()}); s.sent[m.p] = true; if(!s.sent.every(Boolean)) return; s.step++; s.sent = s.sent.map(function(){ return false; }); if(s.step>=s.steps){ s.ph = 'show'; s.book.forEach(function(x, i){ if(home(s, i)){ s.pts[i] += 2; K.log(s, 'The word “'+s.word[i]+'” made it all the way! +2 for '+K.name(s, i)+'.'); } }); K.log(s, 'Open the books!'); K.ev(s, 'show', {}); } else { K.log(s, s.step%2 ? 'Books move on: guess what it is.' : 'Books move on: draw what it says.'); K.ev(s, 'pass', {}); } return; }
    s.fav[m.p] = {b:m.b, k:m.k}; if(m.b>=0){ var p = ent(s, m).p; s.pts[p]++; } if(s.fav.some(function(f){ return f.b===-1; })) return;
    s.fav.forEach(function(f, p){ if(f.b>=0) K.log(s, K.name(s, p)+' loved the '+(ent(s, f).d ? 'drawing' : 'guess')+' by '+K.name(s, ent(s, f).p)+'.'); }); if(s.round>=s.rounds) K.finishBest(s, s.pts); else { s.round++; deal(s); K.log(s, 'Round '+s.round+': new words.'); K.ev(s, 'pass', {}); }
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; delete v.bag; if(s.ph==='make'){ v.task = null; if(seat>=0 && !s.sent[seat]){ var b = holds(s, seat), e = s.book[b].e; v.task = s.step ? K.clone(e[e.length-1]) : {w:s.word[b], first:true}; } delete v.book; delete v.word; } else if(!s.over) v.fav = v.fav.map(function(f, p){ return p===seat || f.b===-1 ? f : {b:-3, k:0}; }); return v; }
  var G = {id:'doodlechain', title:'Doodle Chain', minPlayers:3, maxPlayers:6, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, home:home, norm:norm, randomGames:80};
  if(N) module.exports = G; else root.DoodleChain = G;
})(this);
