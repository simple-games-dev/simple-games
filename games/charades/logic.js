/* Movie Charades — act out a movie without a sound while your side guesses. Standard game shape, people only.
   Sides: 2 seats = two whole teams sharing a seat each; 3 seats = everyone for themselves; 4–6 seats = even seats against odd seats.
   State: actor, ph ready|act|sum, at (when the clock started, ms), secs, deck[], i (movie), score[] per side, list[{en, el, r: ok|skip|buzz|miss}], turnNo, turns.
   Moves: {t:'start',p,at} {t:'ok',p} (3 seats: also by = who guessed it) {t:'skip',p} {t:'buzz',p,i} (also by a rival; i = the movie it was meant for)
   {t:'time',p} {t:'next',p} — turn() is -1 so the rivals can buzz. */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('../../shared/sg-logic.js') : root.SGLogic, M = N ? require('./movies.js') : root.CharadesMovies;
  var FREE = 2;   // skips per turn that cost nothing
  function sides(n){ return n===3 ? 3 : 2; }
  function side(s, p){ return p%sides(s.n); }
  function seatsOf(s, k){ return K.range(s.n).filter(function(p){ return side(s, p)===k; }); }
  function actorOf(s, t){ var k = sides(s.n), q = seatsOf(s, t%k); return q[Math.floor(t/k)%q.length]; }
  function count(s, r){ return s.list.filter(function(x){ return x.r===r; }).length; }
  function setup(n, o){
    o = o || {}; var s = K.base(n, o), k = sides(n), lv = o.level || 'all';
    s.secs = o.secs || 90; s.turnNo = 0; s.turns = k*Math.ceil(n/k)*(o.laps || 1);
    s.deck = K.shuffle(s, K.range(M.length).filter(function(i){ return lv==='all' || (lv==='easy' ? M[i].lv===1 : M[i].lv===3); })); s.i = 0;
    s.score = K.range(k).map(function(){ return 0; }); s.ph = 'ready'; s.at = 0; s.list = []; s.actor = 0;
    K.log(s, K.name(s, 0)+' acts first.'); return s;
  }
  function guessers(s){ return s.n===3 ? K.range(3).filter(function(p){ return p!==s.actor; }) : []; }
  function legalMoves(s, seat){
    var p = s.actor; if(s.over || (seat>=0 && seat!==p)) return [];
    if(s.ph==='ready') return [{t:'start', p:p, at:1}];
    if(s.ph==='sum') return [{t:'next', p:p}];
    var ok = s.n===3 ? guessers(s).map(function(g){ return {t:'ok', p:p, by:g}; }) : [{t:'ok', p:p}];
    return ok.concat([{t:'skip', p:p}, {t:'buzz', p:p, i:s.i}, {t:'time', p:p}]);
  }
  function isLegal(s, m, seat){
    if(!m || s.over || (seat>=0 && m.p!==seat) || !(m.p>=0 && m.p<s.n)) return false;
    if(s.ph==='ready') return m.t==='start' && m.p===s.actor && m.at>0;
    if(s.ph==='sum') return m.t==='next' && m.p===s.actor;
    if(m.t==='time') return true;
    if(m.t==='buzz') return m.i===s.i && (m.p===s.actor || side(s, m.p)!==side(s, s.actor));
    if(m.p!==s.actor) return false;
    return m.t==='skip' || (m.t==='ok' && (s.n!==3 || guessers(s).indexOf(m.by)!==-1));
  }
  function put(s, r){ var c = M[s.deck[s.i]]; s.list.push({en:c.en, el:c.el, r:r}); s.i = (s.i+1)%s.deck.length; }
  function applyMove(s, m){
    var me = side(s, s.actor);
    if(m.t==='start'){ s.at = m.at; s.ph = 'act'; s.list = []; K.ev(s, 'start', {}); return; }
    if(m.t==='next'){
      if(s.turnNo+1>=s.turns) return end(s);
      s.turnNo++; s.actor = actorOf(s, s.turnNo); s.ph = 'ready'; s.list = []; K.ev(s, 'ready', {}); return;
    }
    if(m.t==='time'){ put(s, 'miss'); s.ph = 'sum'; var b = count(s, 'buzz'); K.log(s, K.name(s, s.actor)+': '+count(s, 'ok')+' guessed'+(b ? ', '+b+' buzzed' : '')+'.'); K.ev(s, 'time', {}); return; }
    put(s, m.t);
    if(m.t==='ok'){ s.score[me]++; if(s.n===3) s.score[side(s, m.by)]++; }
    if(m.t==='buzz' || (m.t==='skip' && count(s, 'skip')>FREE)) s.score[me]--;
    K.ev(s, m.t, {});
  }
  function end(s){
    var top = Math.max.apply(null, s.score), w = K.range(s.score.length).filter(function(k){ return s.score[k]===top; });
    var seats = K.range(s.n).filter(function(p){ return w.indexOf(side(s, p))!==-1; });
    if(w.length===s.score.length) return K.finish(s, seats, 'A tie at '+top+' each!');
    if(s.n<4) return K.finishBest(s, s.score);
    K.finish(s, seats, 'Team '+(w[0] ? 'Blue' : 'Red')+' wins '+top+' to '+s.score[1-w[0]]+'.');
  }
  // the movie is for the actor, and for the other team so they can referee (never with 3 seats: there everybody guesses)
  function view(s, seat){
    var v = K.clone(s); delete v.rng; delete v.deck;
    if(s.ph==='act' && seat>=0 && seat<s.n && (seat===s.actor || (s.n!==3 && side(s, seat)!==side(s, s.actor)))) v.card = K.clone(M[s.deck[s.i]]);
    return v;
  }
  var G = {id:'charades', title:'Movie Charades', minPlayers:2, maxPlayers:6, FREE:FREE, side:side, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view};
  if(N) module.exports = G; else root.Charades = G;
})(this);
