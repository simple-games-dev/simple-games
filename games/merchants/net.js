/* Gem Merchants — the learned computer player ("Expert").
   A small neural network (policy + value, two hidden layers) trained by self-play reinforcement learning
   (tools/merchants-nn/). It reads the whole current position from the point of view of the player to move,
   scores every one of the 72 possible actions, and plays the best legal one. No server, no libraries:
   the weights are a static file (net-weights.js, int8) and one move costs about a quarter of a million
   multiply-adds. In two-player games it also looks one move ahead (about 25 network runs, a few milliseconds).

   Works in the browser (window.MerchantsNet, after logic.js) and in Node (require).
     MerchantsNet.load(weights)            weights = window.MerchantsNetWeights (or the float32 training format)
     MerchantsNet.play(state, seat)        -> the move to play (logic.js format), or null when no weights are loaded
     MerchantsNet.choose(state, seat, o)   -> the network's own pick, no look-ahead
     MerchantsNet.search(state, seat, o)   -> the pick after a short look-ahead (two players), o = {k, samples}
     MerchantsNet.encode(state, seat)      -> Float32Array of NIN features (used by training)
     MerchantsNet.mask(state, seat)        -> {mask: Uint8Array(NA), moves: [move per action or null]}
   The state is the page's state object as is (logic.js keeps the same layout). Opponents' reserved cards
   are not read, so it only sees what a person in its seat could know about them (how many they hold).
*/
(function(root){
  var R = (typeof module!=='undefined' && module.exports) ? require('./logic.js') : root.MerchantsRules;
  var GEMS = R.GEMS, CARDS = R.CARDS, NOBLES = R.NOBLES, ALL = GEMS.concat(['y']);

  // ---------------------------------------------------------------- the action space (72 actions)
  function combos(k){ var out = [], rec = function(s, cur){ if(cur.length===k){ out.push(cur.slice()); return; } for(var i=s;i<5;i++){ cur.push(GEMS[i]); rec(i+1, cur); cur.pop(); } }; rec(0, []); return out; }
  var TAKE = combos(3).concat(combos(2), combos(1));          // 0..24: 3 different, 2 different, 1 (when the bank is short)
  var A_DBL = 25, A_BUY = 30, A_BUYRES = 42, A_RES = 45, A_RESDECK = 57, A_PASS = 60, A_DISC = 61, A_NOBLE = 67, NA = 72;
  var takeKey = {}; TAKE.forEach(function(g, i){ takeKey[g.join('')] = i; });

  function actionOf(s, h, m){
    if(m.t==='take') return m.gems.length===2 && m.gems[0]===m.gems[1] ? A_DBL + GEMS.indexOf(m.gems[0]) : takeKey[m.gems.join('')];
    if(m.t==='buy') return m.res!==undefined ? A_BUYRES + h.res.indexOf(m.res) : A_BUY + (m.lvl-1)*4 + m.idx;
    if(m.t==='reserve') return m.idx<0 ? A_RESDECK + m.lvl-1 : A_RES + (m.lvl-1)*4 + m.idx;
    if(m.t==='pass') return A_PASS;
    if(m.t==='discard') return A_DISC + ALL.indexOf(m.c);
    if(m.t==='noble') return A_NOBLE + s.nobles.indexOf(m.n);
    return -1;
  }
  // legal actions; passing is only offered when nothing else is possible (a pass is never a good move otherwise)
  function mask(s, seat){
    var moves = R.legalMoves(s, seat), h = s.hands[seat], mk = new Uint8Array(NA), mv = new Array(NA), others = 0;
    for(var i=0;i<moves.length;i++){
      var a = actionOf(s, h, moves[i]);
      if(a<0 || mk[a]) continue;
      mk[a] = 1; mv[a] = moves[i]; if(a!==A_PASS) others++;
    }
    if(others && mk[A_PASS]){ mk[A_PASS] = 0; mv[A_PASS] = undefined; }
    return {mask:mk, moves:mv};
  }

  // ---------------------------------------------------------------- the features (from the mover's seat)
  var NG = 22, NP = 18, NC = 34, NN = 13, NIN = NG + 4*NP + 15*NC + 5*NN;    // 669
  function encode(s, seat){
    var x = new Float32Array(NIN), o = 0, n = s.numPlayers, i, j, c;
    var order = []; for(i=0;i<n;i++) order.push((seat+i)%n);
    var hs = order.map(function(p){ return s.hands[p]; });
    var bs = hs.map(R.bonusesOf), pts = hs.map(R.pointsOf), tot = hs.map(function(h){ return R.tokTotal(h.tok); });
    var me = hs[0], mb = bs[0];
    // global
    for(i=0;i<6;i++) x[o++] = s.bank[ALL[i]]/7;
    x[o++] = s.decks.d1.length/40; x[o++] = s.decks.d2.length/30; x[o++] = s.decks.d3.length/20;
    x[o++] = s.finalRound ? 1 : 0;
    x[o + n-2] = 1; o += 3;
    x[o + seat] = 1; o += 4;
    x[o++] = (n-1-seat)/3;                                         // players still to move this round after me
    x[o++] = s.pending && s.pending.kind==='discard' ? 1 : 0;
    x[o++] = s.pending && s.pending.kind==='noble' ? 1 : 0;
    x[o++] = Math.max(0, tot[0]-10)/3;
    var oppBest = 0; for(i=1;i<n;i++) oppBest = Math.max(oppBest, pts[i]);
    x[o++] = (oppBest - pts[0])/15;
    // players: me, then the others in turn order
    for(i=0;i<4;i++){
      if(i<n){
        var h = hs[i];
        x[o] = 1;
        for(j=0;j<6;j++) x[o+1+j] = h.tok[ALL[j]]/4;
        for(j=0;j<5;j++) x[o+7+j] = bs[i][GEMS[j]]/5;
        x[o+12] = pts[i]/15; x[o+13] = pts[i]>=15 ? 1 : 0; x[o+14] = h.cards.length/20;
        x[o+15] = h.res.length/3; x[o+16] = h.nobles.length/3; x[o+17] = tot[i]/10;
      }
      o += NP;
    }
    // nobles still wanted, per colour I lack (for card relevance)
    var nobleWant = {w:0,u:0,g:0,r:0,k:0};
    s.nobles.forEach(function(nb){ GEMS.forEach(function(c){ if((NOBLES[nb][c]||0) > mb[c]) nobleWant[c]++; }); });
    // card slots: 12 market, then my 3 reserved
    var slots = [];
    for(var l=1;l<=3;l++) for(i=0;i<4;i++) slots.push(s.market['m'+l][i]);
    for(i=0;i<3;i++) slots.push(i<me.res.length ? me.res[i] : -1);
    for(var k=0;k<15;k++){
      var id = slots[k];
      if(id>=0 && id!==undefined){
        var cd = CARDS[id];
        x[o] = 1; x[o+cd.lvl] = 1; x[o+4+GEMS.indexOf(cd.bonus)] = 1; x[o+9] = cd.pv/5;
        var miss = 0;
        for(j=0;j<5;j++){
          c = GEMS[j];
          var eff = Math.max(0, cd.cost[c]-mb[c]), mi = Math.max(0, eff-me.tok[c]);
          x[o+10+j] = cd.cost[c]/7; x[o+15+j] = eff/7; x[o+20+j] = mi/7; miss += mi;
        }
        var short = Math.max(0, miss-me.tok.y);
        x[o+25] = short/10; x[o+26] = short===0 ? 1 : 0;
        for(i=1;i<4;i++){
          if(i<n){
            var oh = hs[i], ob = bs[i], om = 0;
            for(j=0;j<5;j++){ c = GEMS[j]; om += Math.max(0, cd.cost[c]-ob[c]-oh.tok[c]); }
            om = Math.max(0, om-oh.tok.y);
            x[o+25+2*i] = om/10; x[o+26+2*i] = om===0 ? 1 : 0;
          }
        }
        x[o+33] = nobleWant[cd.bonus]/3;
      }
      o += NC;
    }
    // noble slots
    for(k=0;k<5;k++){
      if(k<s.nobles.length){
        var req = NOBLES[s.nobles[k]], rem = 0;
        x[o] = 1;
        for(j=0;j<5;j++){ c = GEMS[j]; var r = Math.max(0, (req[c]||0)-mb[c]); x[o+1+j] = (req[c]||0)/4; x[o+6+j] = r/4; rem += r; }
        x[o+11] = rem/8;
        var best = 99;
        for(i=1;i<n;i++){ var rr = 0; for(j=0;j<5;j++){ c = GEMS[j]; rr += Math.max(0, (req[c]||0)-bs[i][c]); } best = Math.min(best, rr); }
        x[o+12] = (best===99 ? 8 : best)/8;
      }
      o += NN;
    }
    return x;
  }

  // ---------------------------------------------------------------- the network
  var net = null;
  function b64bytes(str){
    if(typeof atob==='function'){ var bin = atob(str), u = new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i); return u; }
    return new Uint8Array(Buffer.from(str, 'base64'));
  }
  // weights: {layers:[{in, out, q:'base64 int8 (out x in)', scale:[per output row], b:[out]}]}  (the shipped, int8 format)
  //      or  {layers:[{in, out, W:Float32Array (out x in), b:Float32Array}]}                     (training, float32)
  function load(w){
    if(!w || !w.layers) return false;
    net = {layers: w.layers.map(function(L){
      var W = L.W;
      if(!W){
        var q = new Int8Array(b64bytes(L.q).buffer); W = new Float32Array(L.in*L.out);
        for(var r=0;r<L.out;r++){ var sc = L.scale[r]; for(var c=0;c<L.in;c++) W[r*L.in+c] = q[r*L.in+c]*sc; }
      }
      return {n:L.in, m:L.out, W:W, b:Float32Array.from(L.b)};
    }), meta: w.meta || {}};
    return true;
  }
  // returns {logits: Float32Array(NA), value} ; the last layer has NA policy outputs + 1 value output
  function forward(x, N){
    N = N || net;
    var h = x;
    for(var li=0; li<N.layers.length; li++){
      var L = N.layers[li], y = new Float32Array(L.m), last = li===N.layers.length-1;
      for(var r=0;r<L.m;r++){
        var acc = L.b[r], row = r*L.n;
        for(var c=0;c<L.n;c++) acc += L.W[row+c]*h[c];
        y[r] = (!last && acc<0) ? 0 : acc;
      }
      h = y;
    }
    return {logits:h.subarray(0, NA), value:Math.tanh(h[NA])};
  }
  // o.temp: 0 (default) = always the best move; >0 = sample with that softmax temperature
  function choose(s, seat, o){
    if(!net) return null;
    o = o || {};
    var mk = mask(s, seat), out = forward(encode(s, seat), o.net), best = -1, bv = -Infinity, i;
    if(o.temp>0){
      var p = new Float64Array(NA), sum = 0;
      for(i=0;i<NA;i++) if(mk.mask[i] && out.logits[i]>bv) bv = out.logits[i];
      for(i=0;i<NA;i++) if(mk.mask[i]){ p[i] = Math.exp((out.logits[i]-bv)/o.temp); sum += p[i]; }
      var u = Math.random()*sum;
      for(i=0;i<NA;i++) if(mk.mask[i]){ best = i; u -= p[i]; if(u<=0) break; }
    } else {
      for(i=0;i<NA;i++) if(mk.mask[i] && out.logits[i]>bv){ bv = out.logits[i]; best = i; }
    }
    return best<0 ? null : mk.moves[best];
  }

  // A short look-ahead (two players only): try the policy's top k moves, finish the turn (gems to return, a noble),
  // and score the position the opponent then faces with the value head. Cards that come off a deck are unknown,
  // so each try reshuffles the hidden decks and the score is averaged over a few such guesses.
  function shuffled(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j = Math.floor(Math.random()*(i+1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function search(s, seat, o){
    var N = o.net || net, k = o.k || 4, samples = o.samples || 4;
    var mk = mask(s, seat), out = forward(encode(s, seat), N), cand = [], i;
    for(i=0;i<NA;i++) if(mk.mask[i]) cand.push(i);
    if(cand.length===1 || s.numPlayers!==2 || s.pending) return mk.moves[argmaxOf(out.logits, mk.mask)];
    cand.sort(function(a, b){ return out.logits[b]-out.logits[a]; });
    cand = cand.slice(0, k);
    var best = cand[0], bestSc = -Infinity;
    for(var ci=0; ci<cand.length; ci++){
      var tot = 0;
      for(var sm=0; sm<samples; sm++){
        var t = cloneRules(s);
        t.decks = {d1:shuffled(t.decks.d1), d2:shuffled(t.decks.d2), d3:shuffled(t.decks.d3)};
        R.applyMove(t, mk.moves[cand[ci]], seat);
        var guard = 12;
        while(guard-- > 0 && t.phase==='playing' && t.pending && t.turnIndex===seat){
          var m2 = mask(t, seat), o2 = forward(encode(t, seat), N);
          R.applyMove(t, m2.moves[argmaxOf(o2.logits, m2.mask)], seat);
        }
        if(t.phase!=='playing') tot += t.winners.indexOf(seat)<0 ? -1 : t.winners.length>1 ? 0 : 1;
        else tot += t.turnIndex===seat ? forward(encode(t, seat), N).value : -forward(encode(t, t.turnIndex), N).value;
      }
      var sc = tot/samples + (o.prior||0)*(out.logits[cand[ci]]-out.logits[cand[0]]);
      if(sc>bestSc){ bestSc = sc; best = cand[ci]; }
    }
    return mk.moves[best];
  }
  // only the fields the rules use (the page's state also carries the log, chat, names...)
  function cloneRules(s){
    return JSON.parse(JSON.stringify({numPlayers:s.numPlayers, phase:s.phase, bank:s.bank, decks:s.decks, market:s.market, nobles:s.nobles,
      hands:s.hands, turnIndex:s.turnIndex, finalRound:s.finalRound, pending:s.pending, winners:s.winners}));
  }
  // what the page calls: the look-ahead in two-player games, the network alone otherwise
  function play(s, seat){
    if(!net) return null;
    return s.numPlayers===2 && !s.pending ? search(s, seat, {k:4, samples:6}) : choose(s, seat);
  }
  function argmaxOf(l, m){ var b = -1, bv = -Infinity; for(var i=0;i<NA;i++) if(m[i] && l[i]>bv){ bv = l[i]; b = i; } return b; }

  var MerchantsNet = {play:play, search:search,NIN:NIN, NA:NA, load:load, ready:function(){ return !!net; }, encode:encode, mask:mask,
    forward:forward, choose:choose, actionOf:actionOf, A_PASS:A_PASS};
  if(typeof module!=='undefined' && module.exports) module.exports = MerchantsNet;
  else { root.MerchantsNet = MerchantsNet; if(root.MerchantsNetWeights) load(root.MerchantsNetWeights); }
})(typeof window!=='undefined' ? window : this);
