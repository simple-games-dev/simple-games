/* Impostor — everybody knows the secret word, except the impostor. Standard game shape, people only.
   State: cat, word, other (the similar word), imp[] (who is an impostor), ph card|talk|vote|guess|score, seen[], turnNo, start, clues[{p,w}] (w '' = said out loud),
          votes[] (-2 not yet, -1 nobody), out, caught, guess, opts[6], pts[], round, rounds, laps, mode classic|similar, hint, open.
   Moves: {t:'seen',p} {t:'clue',p,w} {t:'talked',p} (one device: everybody has spoken) {t:'vote',p,q} {t:'hands',p,q} (show of hands) {t:'guess',p,w} {t:'next',p[,all]} */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('../../shared/sg-logic.js') : root.SGLogic, W = N ? require('./words.js') : root.ImpostorWords;
  function fill(s, x){ return K.range(s.n).map(function(){ return x; }); }
  function deal(s){
    if(s.used.length>=W.cats.length) s.used = [];
    var c; do c = K.int(s, W.cats.length); while(s.used.indexOf(c)>=0); s.used.push(c);
    var w = W.cats[c].w, i = K.int(s, w.length), pair = i-i%2, o = [w[pair], w[pair+1]];
    s.cat = W.cats[c].n; s.word = w[i]; s.other = o[i%2 ? 0 : 1];
    s.opts = K.shuffle(s, o.concat(K.shuffle(s, w.filter(function(_, k){ return k!==pair && k!==pair+1; })).slice(0, 4)));
    var who = K.shuffle(s, K.range(s.n)).slice(0, s.two && s.n>5 ? 2 : 1); s.imp = K.range(s.n).map(function(p){ return who.indexOf(p)>=0; });
    s.seen = fill(s, false); s.votes = fill(s, -2); s.ok = fill(s, false); s.clues = []; s.turnNo = 0; s.start = K.int(s, s.n); s.out = -1; s.caught = false; s.guess = ''; s.ph = 'card'; s.win = '';
    K.log(s, 'Round '+s.round+(s.hint ? ': '+s.cat : '')+'.'); K.ev(s, 'deal', {});
  }
  function setup(n, o){ o = o || {}; var s = K.base(n, o); s.rounds = o.rounds || 3; s.laps = o.laps || 2; s.two = o.imps===2; s.mode = o.mode==='similar' ? 'similar' : 'classic'; s.hint = o.hint!=='no'; s.open = o.vote==='open'; s.round = 1; s.pts = fill(s, 0); s.used = []; deal(s); return s; }
  function turn(s){ return s.over ? -1 : s.ph==='talk' ? (s.start+s.turnNo)%s.n : s.ph==='guess' ? s.out : -1; }
  function legalMoves(s, seat){
    var out = [], t = turn(s); if(s.over) return out; if(t>=0 && seat>=0 && seat!==t) return out;
    if(s.ph==='talk') return [{t:'clue', p:t, w:''}]; if(s.ph==='guess') return s.opts.map(function(w){ return {t:'guess', p:t, w:w}; });
    K.range(s.n).forEach(function(p){ if(seat>=0 && p!==seat) return;
      if(s.ph==='card'){ if(!s.seen[p]) out.push({t:'seen', p:p}); }
      else if(s.ph==='vote'){ if(s.votes[p]===-2){ for(var q=0;q<s.n;q++) if(q!==p) out.push({t:'vote', p:p, q:q}); } }
      else if(!s.ok[p]) out.push({t:'next', p:p}); });
    return out;
  }
  function isLegal(s, m, seat){
    if(!m || s.over || !(m.p>=0 && m.p<s.n) || (seat>=0 && m.p!==seat)) return false;
    if(m.t==='clue') return s.ph==='talk' && m.p===turn(s) && typeof m.w==='string' && m.w.length<=30;
    if(m.t==='talked') return s.ph==='talk'; if(m.t==='hands') return s.ph==='vote' && s.open && m.q>=-1 && m.q<s.n && m.q%1===0; if(m.t==='next' && m.all) return s.ph==='score';
    return legalMoves(s, m.p).some(function(x){ return x.t===m.t && x.q===m.q && x.w===m.w; });
  }
  function names(s){ return K.range(s.n).filter(function(p){ return s.imp[p]; }).map(function(p){ return K.name(s, p); }).join(' & '); }
  function score(s, win){
    s.ph = 'score'; s.win = win; s.pts = s.pts.map(function(x, p){ return win==='imp' ? x+(s.imp[p] ? 2 : 0) : x+(s.imp[p] ? 0 : 1); });
    K.log(s, 'Impostor: '+names(s)+'. The word was “'+s.word+'”.'); K.log(s, win==='imp' ? 'The impostor gets 2 points.' : 'Everyone else gets a point.'); K.ev(s, 'score', {w:win==='imp'});
  }
  function count(s, q){
    s.out = q; if(q<0){ K.log(s, 'The votes are tied. Nobody is caught.'); return score(s, 'imp'); }
    s.caught = s.imp[q]; if(!s.caught){ K.log(s, K.name(s, q)+' is innocent!'); return score(s, 'imp'); }
    if(s.mode==='similar'){ K.log(s, K.name(s, q)+' is caught!'); return score(s, 'crew'); }        // their own word would give the answer away
    s.ph = 'guess'; K.log(s, K.name(s, q)+' is caught, but may still guess the word.'); K.ev(s, 'caught', {p:q});
  }
  function toVote(s){ s.ph = 'vote'; K.log(s, 'Time to vote: who is the impostor?'); K.ev(s, 'vote', {}); }
  function applyMove(s, m){
    if(m.t==='seen'){ s.seen[m.p] = true; if(s.seen.every(Boolean)){ s.ph = 'talk'; K.log(s, K.name(s, s.start)+' gives the first clue.'); K.ev(s, 'talk', {}); } return; }
    if(m.t==='clue'){ s.clues.push({p:m.p, w:m.w.trim()}); s.turnNo++; K.ev(s, 'clue', {p:m.p}); if(s.turnNo>=s.n*s.laps) toVote(s); return; }
    if(m.t==='talked') return toVote(s);
    if(m.t==='hands') return count(s, m.q);
    if(m.t==='vote'){ s.votes[m.p] = m.q; if(s.votes.indexOf(-2)>=0) return; var c = K.range(s.n).map(function(q){ return s.votes.filter(function(x){ return x===q; }).length; }), b = K.best(c); return count(s, b.length===1 ? b[0] : -1); }
    if(m.t==='guess'){ s.guess = m.w; K.log(s, K.name(s, m.p)+' guesses “'+m.w+'”.'); return score(s, m.w===s.word ? 'imp' : 'crew'); }
    s.ok[m.p] = true; if(!m.all && !s.ok.every(Boolean)) return; if(s.round>=s.rounds) K.finishBest(s, s.pts); else { s.round++; deal(s); }
  }
  function view(s, seat){
    var v = K.clone(s); delete v.rng; delete v.used; v.me = seat; if(s.ph==='score' || s.over) return v;
    var known = s.mode==='classic' || s.ph==='guess', imp = seat>=0 && s.imp[seat];
    v.imp = s.imp.map(function(x, p){ return known && ((p===seat && x) || (s.ph==='guess' && p===s.out) || (imp && x)); });
    v.card = seat<0 ? '' : !imp ? s.word : s.mode==='similar' ? s.other : '';
    if(imp && s.mode==='classic' && !s.hint) v.cat = ''; if(seat<0 && !s.hint) v.cat = '';
    delete v.word; delete v.other; if(!(s.ph==='guess' && seat===s.out)) delete v.opts;
    if(s.ph==='vote' && !s.open) v.votes = s.votes.map(function(x, p){ return p===seat || x===-2 ? x : 99; });
    return v;
  }
  // people only, but somebody whose time is up still needs a move
  function bot(v, seat){ var a = legalMoves(Object.assign({}, v, {opts:v.opts || []}), seat); return a.length ? K.pick(a) : null; }
  var G = {id:'impostor', title:'Impostor', minPlayers:3, maxPlayers:12, setup:setup, turn:turn, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, clock:function(s){ return s.ph+s.round+':'+turn(s)+':'+s.turnNo; }};
  if(N) module.exports = G; else root.Impostor = G;
})(this);
