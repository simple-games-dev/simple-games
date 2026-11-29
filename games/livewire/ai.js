/* Live Wire computer player. Monte-Carlo tree search with RAVE: it plays thousands of quick
   random games from the current position and learns which hexes keep winning.
   Pure (no DOM). LiveWireAI.choose(state, level) -> a move in the standard shape.
     easy   = few playouts, so it misses things
     normal = a solid player (its random games mend broken bridges, which makes them far more realistic)
     hard   = about four times the playouts, plus it answers attacks on its bridges at once */
(function(root){
  var DIRS = [[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0]];
  // the six "bridge" shapes: two hexes that share two common neighbours
  var BR = [[-1,-1, -1,0, 0,-1],[-2,1, -1,0, -1,1],[-1,2, -1,1, 0,1],[1,1, 0,1, 1,0],[2,-1, 1,-1, 1,0],[1,-2, 0,-1, 1,-1]];
  var ITER = {easy:600, normal:8000, hard:30000};
  var MAXMS = {easy:200, normal:900, hard:1800};   // slow phones stop thinking early

  function make(n){
    var nb = [], br = [];
    for(var r=0;r<n;r++) for(var c=0;c<n;c++){
      var l = [], b = [];
      DIRS.forEach(function(d){ var a=r+d[0], e=c+d[1]; if(a>=0&&e>=0&&a<n&&e<n) l.push(a*n+e); });
      BR.forEach(function(d){
        var a=r+d[0], e=c+d[1], x1=r+d[2], y1=c+d[3], x2=r+d[4], y2=c+d[5];
        if(a>=0&&e>=0&&a<n&&e<n) b.push([a*n+e, x1*n+y1, x2*n+y2]);
      });
      nb.push(l); br.push(b);
    }
    return {n:n, nb:nb, br:br};
  }
  var geoCache = {};
  function geo(n){ return geoCache[n] || (geoCache[n] = make(n)); }

  // does seat 0 (top-bottom) connect on a full board?
  function topWins(G, b, stack, seen){
    var n = G.n, sp = 0;
    seen.fill(0);
    for(var c=0;c<n;c++) if(b[c]===0){ stack[sp++] = c; seen[c] = 1; }
    while(sp){
      var i = stack[--sp];
      if(i >= n*(n-1)) return true;
      var l = G.nb[i];
      for(var k=0;k<l.length;k++){ var j = l[k]; if(!seen[j] && b[j]===0){ seen[j] = 1; stack[sp++] = j; } }
    }
    return false;
  }

  function choose(state, level, rnd){
    rnd = rnd || Math.random;
    level = ITER[level] ? level : 'normal';
    var n = state.size, G = geo(n), me = state.current;
    var b = new Int8Array(state.cells);
    var empties = []; for(var i=0;i<b.length;i++) if(b[i]<0) empties.push(i);

    // the swap decision and the opening are rules of thumb
    if(state.moveCount===1 && !state.swapped){
      var at = state.cells.indexOf(0), r0 = (at/n)|0, c0 = at%n, mid = (n-1)/2;
      var central = Math.abs(r0-mid) + Math.abs(c0-mid) <= n/2.4 && r0>0 && r0<n-1;
      if(central && (level!=='easy' || rnd()<0.5)) return {t:'swap'};
    }
    if(state.moveCount===0){
      // an opening that is decent but not so strong it begs to be swapped
      var opts = [];
      for(var r=0;r<n;r++) for(var c=0;c<n;c++){
        var d = Math.abs(r-(n-1)/2)+Math.abs(c-(n-1)/2);
        if((level==='easy') || (d>=n/3 && d<=n/2+1 && r>0 && r<n-1)) opts.push({t:'place', r:r, c:c});
      }
      return opts[Math.floor(rnd()*opts.length)];
    }
    // an immediate win, or a block of an immediate loss, never needs a search
    var must = urgent(G, b, me, empties);
    if(must>=0) return {t:'place', r:(must/n)|0, c:must%n};
    if(level==='hard' && state.last){
      var save = saveBridge(G, b, me, state.last.r*n + state.last.c);
      if(save>=0) return {t:'place', r:(save/n)|0, c:save%n};
    }

    var iters = ITER[level] * (81/(n*n));        // keep the thinking time about the same on every board size
    var best = mcts(G, b, me, empties, Math.max(150, iters|0), rnd, level!=='easy', Date.now()+MAXMS[level]);
    return {t:'place', r:(best/n)|0, c:best%n};
  }

  function connects(G, b, p){
    var n = G.n, seen = new Uint8Array(n*n), st = [];
    for(var k=0;k<n;k++){ var i = p===0 ? k : k*n; if(b[i]===p){ st.push(i); seen[i]=1; } }
    while(st.length){
      var x = st.pop(), r = (x/n)|0, c = x%n;
      if(p===0 ? r===n-1 : c===n-1) return true;
      var l = G.nb[x]; for(var j=0;j<l.length;j++){ var y = l[j]; if(!seen[y] && b[y]===p){ seen[y]=1; st.push(y); } }
    }
    return false;
  }
  function urgent(G, b, me, empties){
    for(var k=0;k<empties.length;k++){ var i = empties[k]; b[i] = me; var w = connects(G, b, me); b[i] = -1; if(w) return i; }
    var block = -1, count = 0;
    for(k=0;k<empties.length;k++){ i = empties[k]; b[i] = 1-me; w = connects(G, b, 1-me); b[i] = -1; if(w){ block = i; count++; } }
    return count ? block : -1;
  }
  // the opponent just stepped into one of the two gaps of my bridge: take the other gap
  function saveBridge(G, b, me, last){
    var cands = [];
    for(var i=0;i<b.length;i++){
      if(b[i]!==me) continue;
      var l = G.br[i];
      for(var k=0;k<l.length;k++){
        var t = l[k];
        if(b[t[0]]!==me) continue;
        if(t[1]===last && b[t[2]]<0) cands.push(t[2]);
        if(t[2]===last && b[t[1]]<0) cands.push(t[1]);
      }
    }
    return cands.length ? cands[0] : -1;
  }

  function mcts(G, board, me, empties, iters, rnd, smart, until){
    var N = board.length, n = G.n;
    function Node(move, player){ this.move = move; this.player = player; this.N = 0; this.W = 0; this.kids = null; this.amafN = null; this.amafW = null; }
    var rootNode = new Node(-1, 1-me);
    var b = new Int8Array(N), stack = new Int32Array(N), seen = new Uint8Array(N), free = new Int32Array(N);
    var path = [];
    var K = 600;   // RAVE equivalence
    function expand(node, toMove){
      node.kids = [];
      for(var i=0;i<N;i++) if(b[i]<0) node.kids.push(new Node(i, toMove));
      node.amafN = new Float64Array(N); node.amafW = new Float64Array(N);
    }
    for(var it=0; it<iters; it++){
      if((it&255)===255 && Date.now()>until) break;
      b.set(board);
      var node = rootNode, toMove = me;
      path.length = 0; path.push(node);
      // select / expand
      while(true){
        if(!node.kids){ if(node.N>0 || node===rootNode) expand(node, toMove); break; }
        if(!node.kids.length) break;
        var bestV = -1e9, pick = null, lnN = Math.log(node.N+1);
        for(var k=0;k<node.kids.length;k++){
          var ch = node.kids[k], an = node.amafN[ch.move], q, v;
          var beta = an/(an + ch.N + an*ch.N/K + 1e-9);
          var qa = an ? node.amafW[ch.move]/an : 0.5;
          q = ch.N ? ch.W/ch.N : 0.5;
          v = (1-beta)*q + beta*qa + 0.25*Math.sqrt(lnN/(ch.N+1));
          if(v>bestV){ bestV = v; pick = ch; }
        }
        node = pick; b[node.move] = toMove; toMove = 1-toMove; path.push(node);
        if(node.N===0) break;
      }
      // random fill (with "save my bridge" replies in smart mode)
      var fc = 0; for(var i=0;i<N;i++) if(b[i]<0) free[fc++] = i;
      for(var x=fc-1; x>0; x--){ var y = (rnd()*(x+1))|0, t = free[x]; free[x] = free[y]; free[y] = t; }
      if(smart){
        var p = toMove, f = 0, lastPlaced = -1;
        while(f<fc){
          var mv = -1;
          if(lastPlaced>=0){
            mv = intrude(G, b, p, lastPlaced);   // did the last stone cut into one of p's bridges? then mend it
          }
          if(mv<0){ while(f<fc && b[free[f]]>=0) f++; if(f>=fc) break; mv = free[f++]; }
          b[mv] = p; lastPlaced = mv; p = 1-p;
        }
      } else {
        var pp = toMove;
        for(f=0; f<fc; f++){ b[free[f]] = pp; pp = 1-pp; }
      }
      var topWon = topWins(G, b, stack, seen);
      var winP = topWon ? 0 : 1;
      // backpropagate, with all-moves-as-first statistics
      for(var d=path.length-1; d>=0; d--){
        var nd = path[d];
        nd.N++; if(nd.player===winP) nd.W++;
        if(nd.kids){
          var mover = d===path.length-1 ? toMove : path[d+1].player;
          var won = mover===winP ? 1 : 0;
          for(var c=0;c<N;c++){ if(b[c]===mover && board[c]<0){ nd.amafN[c]++; nd.amafW[c] += won; } }
        }
      }
    }
    var best = -1, bn = -1;
    rootNode.kids.forEach(function(ch){ if(ch.N>bn){ bn = ch.N; best = ch.move; } });
    return best;
  }
  // opponent's stone `at` sits in a gap of a bridge of p and the other gap is free -> that gap
  function intrude(G, b, p, at){
    var l = G.nb[at];
    for(var k=0;k<l.length;k++){
      var a = l[k]; if(b[a]!==p) continue;
      var br = G.br[a];
      for(var j=0;j<br.length;j++){
        var t = br[j];
        if(b[t[0]]!==p) continue;
        if(t[1]===at && b[t[2]]<0) return t[2];
        if(t[2]===at && b[t[1]]<0) return t[1];
      }
    }
    return -1;
  }

  var LiveWireAI = {choose:choose, ITER:ITER};
  if(typeof module!=='undefined' && module.exports) module.exports = LiveWireAI; else root.LiveWireAI = LiveWireAI;
})(this);
