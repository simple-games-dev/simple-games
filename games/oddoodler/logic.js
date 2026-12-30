/* Odd Doodler — everybody adds to one drawing, one player has no idea what it is. Standard game shape, people only.
   State: cat, word, odd (seat of the odd one), pic (strokes, colour = seat), turnNo, laps, start, ph draw|vote|guess|score, votes[] (-1 = not yet), opts[6 words], pts[], round, rounds, ok[].
   Moves: {t:'line',d} (one stroke) {t:'vote',p,q} {t:'guess',w} {t:'next',p} */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('../../shared/sg-logic.js') : root.SGLogic, D = N ? require('../../shared/sg-draw.js') : root.SGDraw, W = N ? require('../../shared/sg-words.js') : root.SGWords;
  function deal(s){
    var c, tries = 0; do c = K.int(s, W.cats.length); while(s.used.indexOf(c)>=0 && ++tries<40); s.used.push(c); var w = K.shuffle(s, W.cats[c].w.slice()); s.cat = W.cats[c].n; s.word = w[0]; s.opts = K.shuffle(s, w.slice(0, 6)); s.odd = K.int(s, s.n); s.pic = ''; s.turnNo = 0; s.start = (s.round-1)%s.n; s.ph = 'draw'; s.votes = K.range(s.n).map(function(){ return -1; }); s.ok = K.range(s.n).map(function(){ return false; }); s.guess = ''; s.caught = false; K.log(s, 'Round '+s.round+': '+s.cat+'.');
  }
  function setup(n, o){ var s = K.base(n, o); s.rounds = (o && o.rounds) || 3; s.laps = n===3 ? 3 : 2; s.round = 1; s.pts = K.range(n).map(function(){ return 0; }); s.used = []; deal(s); return s; }
  function turn(s){ return s.over || s.ph==='vote' || s.ph==='score' ? -1 : s.ph==='guess' ? s.odd : (s.start+s.turnNo)%s.n; }
  function legalMoves(s, seat){
    if(s.over) return []; var t = turn(s), all = K.range(s.n).filter(function(p){ return seat<0 || p===seat; }), out = []; if(t>=0 && seat>=0 && seat!==t) return [];
    if(s.ph==='draw') return [{t:'line', d:t+',9:'+D.sample(1).split(':')[1]}]; if(s.ph==='guess') return s.opts.map(function(w){ return {t:'guess', w:w}; });
    if(s.ph==='vote') all.forEach(function(p){ if(s.votes[p]<0) for(var q=0;q<s.n;q++) if(q!==p) out.push({t:'vote', p:p, q:q}); }); if(s.ph==='score') all.forEach(function(p){ if(!s.ok[p]) out.push({t:'next', p:p}); }); return out;
  }
  function isLegal(s, m, seat){ if(!m || s.over) return false; if(m.t==='line') return s.ph==='draw' && (seat===undefined || seat<0 || seat===turn(s)) && D.ok(m.d, 1) && m.d.length<9000 && +m.d.split(',')[0]===turn(s); return legalMoves(s, seat===undefined ? -1 : seat).some(function(x){ return x.t===m.t && x.p===m.p && x.q===m.q && x.w===m.w; }); }
  function score(s, oddWins){ s.ph = 'score'; s.oddWins = oddWins; if(oddWins) s.pts[s.odd] += 2; else s.pts = s.pts.map(function(x, p){ return p===s.odd ? x : x+1; }); K.log(s, 'The odd one was '+K.name(s, s.odd)+', the word was “'+s.word+'”. '+(oddWins ? K.name(s, s.odd)+' gets 2 points.' : 'Everyone else gets a point.')); K.ev(s, 'score', {odd:s.odd, w:oddWins}); }
  function applyMove(s, m){
    if(m.t==='line'){ s.pic = s.pic ? s.pic+'|'+m.d : m.d; s.turnNo++; K.ev(s, 'line', {}); if(s.turnNo>=s.n*s.laps){ s.ph = 'vote'; K.log(s, 'Pens down! Who had no idea?'); } return; }
    if(m.t==='vote'){ s.votes[m.p] = m.q; if(s.votes.some(function(x){ return x<0; })) return; var c = K.range(s.n).map(function(q){ return s.votes.filter(function(x){ return x===q; }).length; }), b = K.best(c); s.caught = b.length===1 && b[0]===s.odd; if(s.caught){ s.ph = 'guess'; K.log(s, K.name(s, s.odd)+' is caught, but may still guess the word.'); K.ev(s, 'caught', {p:s.odd}); } else score(s, true); return; }
    if(m.t==='guess'){ s.guess = m.w; score(s, m.w===s.word); return; }
    s.ok[m.p] = true; if(!s.ok.every(Boolean)) return; if(s.round>=s.rounds) K.finishBest(s, s.pts); else { s.round++; deal(s); K.ev(s, 'round', {}); }
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; delete v.used; v.me = seat; if(s.ph!=='score' && !s.over){ if(s.ph!=='guess') v.odd = seat===s.odd ? seat : -1; if(seat===s.odd || seat<0) delete v.word; if(s.ph!=='guess' || seat!==s.odd) delete v.opts; if(s.ph==='vote') v.votes = v.votes.map(function(x, p){ return p===seat || x<0 ? x : 99; }); } return v; }
  var G = {id:'oddoodler', title:'Odd Doodler', minPlayers:3, maxPlayers:6, setup:setup, turn:turn, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view};
  if(N) module.exports = G; else root.OddDoodler = G;
})(this);
