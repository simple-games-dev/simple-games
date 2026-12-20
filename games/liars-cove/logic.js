/* Liar's Cove — the rules, in the standard game shape (see "The standard game shape" in README.md).
   Based on the traditional tavern dice game. Pure: no DOM, no Firebase, no clock, no names of its own.
   Works in the browser (window.LiarsCove) and in Node (require('./logic.js')).

   Everyone rolls dice under a cup. Bid on how many dice of one face are on the WHOLE table
   (stars ★ = the 1s are wild and count as every face). Raise the bid, or call the last bidder a Liar,
   or call Spot on. Whoever is wrong loses a die. Last pirate with dice wins.

   State (plain JSON, no arrays inside arrays, safe for Firestore):
     n, startDice, players[{dice:[1..6], count, alive, name?}], cur, bid:{q,f,p}|null, history:[{p,q,f}],
     round, phase 'bid'|'over', winnerSeat, reveal:{round, call, caller, bid, count, loser, gainer, dice:[{p, d:[..]}], text}|null,
     rng (seed), log[{text, win}]
   Moves:  {t:'bid', q, f}  (f = 2..6)   {t:'liar'}   {t:'spot'}
*/
(function(root){
  var FACES = [2,3,4,5,6];

  // small seeded random generator, kept in the state so the rules stay deterministic
  function rand(s){
    var t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function nameOf(s, p){ return (s.players[p] && s.players[p].name) || ('Player ' + (p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length > 40) s.log.splice(0, s.log.length - 40); }
  function totalDice(s){ var t = 0; s.players.forEach(function(p){ if(p.alive) t += p.count; }); return t; }
  function nextAlive(s, p){
    for(var i=1;i<=s.n;i++){ var q = (p+i) % s.n; if(s.players[q].alive) return q; }
    return p;
  }
  function roll(s){
    s.players.forEach(function(p){
      p.dice = [];
      for(var i=0;i<p.count;i++) p.dice.push(1 + Math.floor(rand(s)*6));
      p.dice.sort(function(a,b){ return a-b; });
    });
  }
  function higher(q, f, b){ return !b || q > b.q || (q===b.q && f > b.f); }
  function countFace(s, f){
    var c = 0;
    s.players.forEach(function(p){ if(p.alive) p.dice.forEach(function(d){ if(d===f || d===1) c++; }); });
    return c;
  }

  // ---- the standard shape ----
  function setup(n, opts){
    opts = opts || {};
    var dice = Math.max(1, Math.min(6, opts.dice || (n<=3 ? 5 : n===4 ? 4 : 3)));   // default: shorter games at bigger tables
    var s = {n:n, startDice:dice, players:[], cur:0, bid:null, history:[], round:1, phase:'bid', winnerSeat:null,
             reveal:null, rng:(opts.seed!==undefined ? opts.seed : Math.floor(Math.random()*2147483647)) | 0, log:[]};
    for(var i=0;i<n;i++) s.players.push({dice:[], count:dice, alive:true});
    s.cur = 0;   // seat 0 opens: the table puts a random player there for the first game, then the next player each game
    roll(s);
    log(s, 'The cups are shaken. Round 1 begins.');
    return s;
  }

  function turn(s){ return s.phase==='bid' ? s.cur : -1; }

  function legalMoves(s, seat){
    if(s.phase!=='bid') return [];
    if(seat!==undefined && seat!==-1 && seat!==s.cur) return [];
    var out = [], tot = totalDice(s), b = s.bid;
    for(var q=1;q<=tot;q++) FACES.forEach(function(f){ if(higher(q, f, b)) out.push({t:'bid', q:q, f:f}); });
    if(b){ out.push({t:'liar'}); out.push({t:'spot'}); }
    return out;
  }

  function isLegal(s, m, seat){
    if(s.phase!=='bid' || !m) return false;
    if(seat!==undefined && seat>=0 && seat!==s.cur) return false;
    if(m.t==='bid'){
      return Object.keys(m).length===3 && m.q===(m.q|0) && m.q>=1 && m.q<=totalDice(s) && FACES.indexOf(m.f)!==-1 && higher(m.q, m.f, s.bid);
    }
    if(m.t==='liar' || m.t==='spot') return Object.keys(m).length===1 && !!s.bid;
    return false;
  }

  function faceName(f, q){ var w = ['','star','two','three','four','five','six'][f]; return q===1 ? w : (f===6 ? 'sixes' : w+'s'); }
  function bidText(b){ return b.q + ' ' + faceName(b.f, b.q); }

  function applyMove(s, m){
    var p = s.cur;
    if(m.t==='bid'){
      s.bid = {q:m.q, f:m.f, p:p};
      s.history.push({p:p, q:m.q, f:m.f});
      log(s, nameOf(s,p) + ' bids ' + bidText(s.bid) + '.');
      s.cur = nextAlive(s, p);
      return;
    }
    if(m.t!=='liar' && m.t!=='spot') return 'Unknown move.';
    var b = s.bid, count = countFace(s, b.f), loser = -1, gainer = -1, text;
    if(m.t==='liar'){
      if(count >= b.q){ loser = p; text = 'There were ' + count + '. The bid stood, so ' + nameOf(s,p) + ' loses a die.'; }
      else { loser = b.p; text = 'Only ' + count + '! ' + nameOf(s,b.p) + ' was bluffing and loses a die.'; }
      log(s, nameOf(s,p) + ' calls ' + nameOf(s,b.p) + ' a liar on ' + bidText(b) + '. ' + text);
    } else {
      if(count === b.q){
        if(s.players[p].count < s.startDice){ gainer = p; text = 'Exactly ' + count + '! ' + nameOf(s,p) + ' wins a die back.'; }
        else { text = 'Exactly ' + count + '! ' + nameOf(s,p) + ' already has a full cup, so everyone else sweats.'; }
      } else { loser = p; text = 'There were ' + count + ', not ' + b.q + '. ' + nameOf(s,p) + ' loses a die.'; }
      log(s, nameOf(s,p) + ' calls Spot on for ' + bidText(b) + '. ' + text);
    }
    s.reveal = {round:s.round, call:m.t, caller:p, bid:{q:b.q, f:b.f, p:b.p}, count:count, loser:loser, gainer:gainer, text:text,
                dice:s.players.map(function(pl, i){ return {p:i, d:pl.alive ? pl.dice.slice() : []}; })};
    if(gainer>=0) s.players[gainer].count++;
    var starter = p;
    if(loser>=0){
      var L = s.players[loser];
      L.count--;
      starter = loser;
      if(L.count<=0){ L.alive = false; L.dice = []; log(s, nameOf(s,loser) + ' is out of dice and leaves the table.'); starter = nextAlive(s, loser); }
    }
    var alive = [];
    s.players.forEach(function(pl, i){ if(pl.alive) alive.push(i); });
    if(alive.length===1){
      s.phase = 'over'; s.winnerSeat = alive[0]; s.bid = null;
      log(s, nameOf(s, alive[0]) + ' is the last pirate with dice and wins the cove!', true);
      return;
    }
    s.round++; s.bid = null; s.history = []; s.cur = starter;
    roll(s);
    log(s, 'Round ' + s.round + ': ' + nameOf(s, starter) + ' opens.');
  }

  function winner(s){
    if(s.phase!=='over') return null;
    return {seats:[s.winnerSeat], text: nameOf(s, s.winnerSeat) + ' wins — last pirate with dice.'};
  }

  // what one seat may see: its own dice; everybody else's cup stays closed until the game is over
  function view(s, seat){
    var v = JSON.parse(JSON.stringify(s));
    if(s.phase==='over') return v;
    v.players.forEach(function(pl, i){ if(i!==seat) pl.dice = pl.dice.map(function(){ return 0; }); });
    delete v.rng;
    return v;
  }

  // ---------------- computer player ----------------
  // Sees only view(state, seat). Probability of a bid being true = P(Binomial(unknown dice, p) >= need),
  // where p is 1/3 (the face or a star). Normal and Hard also read other players' bids as a hint.
  var CH = []; // binomial coefficients cache
  function choose(n, k){
    if(k<0 || k>n) return 0;
    var key = n*64+k; if(CH[key]!==undefined) return CH[key];
    var r = 1; for(var i=1;i<=k;i++) r = r*(n-k+i)/i;
    return (CH[key] = r);
  }
  function pAtLeast(n, k, p){
    if(k<=0) return 1; if(k>n) return 0;
    var t = 0; for(var i=k;i<=n;i++) t += choose(n,i)*Math.pow(p,i)*Math.pow(1-p,n-i);
    return t;
  }
  function pExact(n, k, p){ if(k<0 || k>n) return 0; return choose(n,k)*Math.pow(p,k)*Math.pow(1-p,n-k); }

  var W = {hard:{spot:0.8, margin:0.75}};
  function bot(v, seat, level, rnd){
    rnd = rnd || Math.random;
    var me = v.players[seat], tot = 0;
    v.players.forEach(function(pl){ if(pl.alive) tot += pl.count; });
    var unknown = tot - me.count;
    // hints: faces the others have been bidding this round
    var hint = {2:0,3:0,4:0,5:0,6:0};
    if(level!=='easy') (v.history||[]).forEach(function(h){ if(h.p!==seat) hint[h.f] += 1; });
    function mine(f){ return me.dice.filter(function(d){ return d===f || d===1; }).length; }
    function pFace(f){ return Math.min(0.5, 1/3 + (level==='hard' ? 0.03 : 0.02) * Math.min(3, hint[f])); }
    function truth(q, f){ return pAtLeast(unknown, q - mine(f), pFace(f)); }
    var b = v.bid;
    var noise = level==='easy' ? 0.28 : level==='hard' ? 0.04 : 0.12;
    var cands = [];
    var maxQ = Math.min(tot, (b ? b.q : 0) + 2);
    for(var q=Math.max(1, b ? b.q : 1); q<=maxQ; q++) FACES.forEach(function(f){
      if(!higher(q, f, b)) return;
      var pt = truth(q, f);
      // opening low is safe but cheap; like a person, prefer bids near what the table can bear
      var sc = pt - (b ? 0 : Math.abs(q - (mine(f) + unknown/3)) * 0.04) + (rnd()-0.5)*noise;
      // a little bluffing: sometimes push a face you don't hold
      if(level!=='easy' && mine(f)===0 && rnd()<0.12) sc += 0.15;
      cands.push({m:{t:'bid', q:q, f:f}, pt:pt, sc:sc});
    });
    cands.sort(function(a,c){ return c.sc - a.sc; });
    if(!b) return cands.length ? cands[0].m : {t:'bid', q:1, f:6};
    var pBid = truth(b.q, b.f);
    var pSpot = pExact(unknown, b.q - mine(b.f), pFace(b.f));
    var best = cands[0];
    if(!best) return pSpot > 0.3 ? {t:'spot'} : {t:'liar'};
    if(level==='hard'){
      // weigh the three options by the chance each one comes out right
      var w = W.hard;
      if(pSpot > w.spot && pSpot > 1-pBid) return {t:'spot'};
      if(pBid < (1-best.pt)*w.margin) return {t:'liar'};
      return best.m;
    }
    var liarBar = level==='easy' ? 0.3 + rnd()*0.25 : 0.44;
    if(pSpot > 0.42 && pSpot > (1-pBid) && (level!=='easy' || rnd()<0.5)) return {t:'spot'};
    if((pBid < liarBar && best.pt < 0.5) || (best.pt < 0.3 && pBid < 0.6)) return {t:'liar'};
    return best.m;
  }

  var LiarsCove = {
    id:'liars-cove', title:"Liar's Cove", minPlayers:2, maxPlayers:6,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner, view:view, isLegal:isLegal,
    // extras for the page and the computer player
    bot:bot, W:W, bidText:bidText, faceName:faceName, totalDice:totalDice, higher:higher, pAtLeast:pAtLeast
  };
  if(typeof module!=='undefined' && module.exports) module.exports = LiarsCove; else root.LiarsCove = LiarsCove;
})(this);
