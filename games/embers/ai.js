/* Embers computer player. Pure (no DOM). EmbersAI.choose(state, level) -> {move, burn} for a whole turn.
   It scores a position by territory (which squares each side reaches first, counting straight-line
   moves) and mobility (how many squares each torch-bearer can slide to), and avoids getting a
   torch-bearer boxed in.
     easy   = picks among decent turns at random
     normal = best turn by the score, now and then the 2nd or 3rd best
     hard   = also checks your best reply to its top few turns */
(function(root){
  var DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var W = {terr:1, mob:0.12, trap:3.5, slipN:0.25, lookK:10};

  function geo(n){
    var lines = [];   // lines[i][d] = squares along direction d from i
    for(var i=0;i<n*n;i++){
      var r=(i/n)|0, c=i%n, L=[];
      for(var d=0; d<8; d++){
        var a=r+DIRS[d][0], b=c+DIRS[d][1], l=[];
        while(a>=0&&b>=0&&a<n&&b<n){ l.push(a*n+b); a+=DIRS[d][0]; b+=DIRS[d][1]; }
        L.push(l);
      }
      lines.push(L);
    }
    return {n:n, lines:lines};
  }
  var cache = {};
  function G(n){ return cache[n] || (cache[n] = geo(n)); }

  // fewest straight-line moves from any of p's pieces to every square
  function dist(g, b, p, out){
    var N = b.length, q = new Int32Array(N), h = 0, t = 0;
    out.fill(99);
    for(var i=0;i<N;i++) if(b[i]===p){ out[i] = 0; q[t++] = i; }
    while(h<t){
      var x = q[h++], L = g.lines[x], dx = out[x]+1;
      for(var d=0; d<8; d++){
        var l = L[d];
        for(var k=0;k<l.length;k++){
          var y = l[k]; if(b[y]!==-1) break;
          if(out[y]>dx){ out[y] = dx; q[t++] = y; }
        }
      }
    }
  }
  function mob(g, b, i){
    var m = 0, L = g.lines[i];
    for(var d=0; d<8; d++){ var l = L[d]; for(var k=0;k<l.length;k++){ if(b[l[k]]!==-1) break; m++; } }
    return m;
  }
  var dA = null, dB = null;
  function evaluate(g, b, me){
    var N = b.length;
    if(!dA || dA.length!==N){ dA = new Int8Array(N); dB = new Int8Array(N); }
    dist(g, b, me, dA); dist(g, b, 1-me, dB);
    var terr = 0, mm = 0, trap = 0;
    for(var i=0;i<N;i++){
      if(b[i]===-1){
        if(dA[i]<dB[i]) terr += 1; else if(dB[i]<dA[i]) terr -= 1;
      } else if(b[i]===me || b[i]===1-me){
        var m = mob(g, b, i), s = b[i]===me ? 1 : -1;
        mm += s*m;
        if(m===0) trap += s*-2; else if(m<=2) trap += s*-1;
      }
    }
    return W.terr*terr + W.mob*mm + W.trap*trap;
  }
  // every whole turn (move + burn) for p
  function turns(g, b, p){
    var out = [], N = b.length;
    for(var i=0;i<N;i++){
      if(b[i]!==p) continue;
      var L = g.lines[i];
      for(var d=0; d<8; d++){
        var l = L[d];
        for(var k=0;k<l.length;k++){
          var to = l[k]; if(b[to]!==-1) break;
          b[i] = -1; b[to] = p;
          var L2 = g.lines[to];
          for(var e=0;e<8;e++){
            var l2 = L2[e];
            for(var j=0;j<l2.length;j++){ var x = l2[j]; if(b[x]!==-1) break; out.push([i,to,x]); }
          }
          b[to] = -1; b[i] = p;
        }
      }
    }
    return out;
  }
  function doTurn(b, p, t){ b[t[0]] = -1; b[t[1]] = p; b[t[2]] = 2; }
  function undo(b, p, t){ b[t[2]] = -1; b[t[1]] = -1; b[t[0]] = p; }
  function stuck(g, b, p){ for(var i=0;i<b.length;i++) if(b[i]===p && mob(g,b,i)>0) return false; return true; }

  function choose(state, level, rnd){
    rnd = rnd || Math.random;
    var n = state.size, g = G(n), me = state.current, b = new Int8Array(state.cells);
    var list = turns(g, b, me);
    if(!list.length) return null;
    list.forEach(function(t){
      doTurn(b, me, t);
      t.sc = stuck(g, b, 1-me) ? 1e6 : evaluate(g, b, me);
      undo(b, me, t);
    });
    list.sort(function(a,c){ return c.sc-a.sc; });
    if(level==='easy'){
      if(list[0].sc>=1e6) return pack(list[0], n);
      var pool = list.slice(0, Math.max(3, Math.ceil(list.length*0.35)));
      return pack(pool[Math.floor(rnd()*pool.length)], n);
    }
    if(level==='hard' && list[0].sc<1e6){
      var top = list.slice(0, W.lookK);
      top.forEach(function(t){
        doTurn(b, me, t);
        var rep = turns(g, b, 1-me), worst = 1e9;
        // the opponent's replies, scored from my side; cheap pre-filter keeps it fast
        for(var k=0;k<rep.length;k++){
          var r = rep[k];
          doTurn(b, 1-me, r);
          var v = stuck(g, b, me) ? -1e6 : evaluate(g, b, me);
          undo(b, 1-me, r);
          if(v<worst) worst = v;
          if(worst<=-1e6) break;
        }
        undo(b, me, t);
        t.sc2 = rep.length ? worst : 1e6;
      });
      top.sort(function(a,c){ return c.sc2-a.sc2; });
      return pack(top[0], n);
    }
    if(level!=='hard' && list.length>1 && list[0].sc<1e6 && rnd()<W.slipN){
      var alt = list.slice(1, 4); return pack(alt[Math.floor(rnd()*alt.length)], n);
    }
    return pack(list[0], n);
  }
  function pack(t, n){
    return {move:{t:'move', fr:(t[0]/n)|0, fc:t[0]%n, r:(t[1]/n)|0, c:t[1]%n}, burn:{t:'burn', r:(t[2]/n)|0, c:t[2]%n}};
  }

  // which side reaches each empty square first: -1 nobody/tie, 0 or 1 (for the "show territory" view)
  function territory(state){
    var g = G(state.size), b = new Int8Array(state.cells), N = b.length;
    var a = new Int8Array(N), c = new Int8Array(N), out = [];
    dist(g, b, 0, a); dist(g, b, 1, c);
    for(var i=0;i<N;i++) out.push(b[i]!==-1 ? -1 : (a[i]<c[i] ? 0 : c[i]<a[i] ? 1 : -1));
    return out;
  }

  var EmbersAI = {choose:choose, territory:territory, W:W};
  if(typeof module!=='undefined' && module.exports) module.exports = EmbersAI; else root.EmbersAI = EmbersAI;
})(this);
