/* Supernova — the rules, in the standard game shape (see "The standard game shape" in README.md).
   Pure: no DOM, no Firebase, no clock. Works in the browser (window.Supernova) and in Node.

   The idea: a grid of star cells with a few black holes. On your turn you add one energy orb to an
   empty cell or one you own. A cell holds as many orbs as it has neighbours minus one; one more
   and it goes supernova: its orbs fly into every neighbour, and those cells become yours. That can
   set off the next one, and the next... Wipe every rival's orbs off the board to win.

   State (plain JSON):
     n, W, H, voids[W*H] (1 = black hole), cap[W*H] (orbs that make a cell burst), owner[W*H] (-1 none),
     orbs[W*H], cur, placed[n] (orbs placed by each player), out[n], turns, winner (null | [seats]),
     winText, moveNo, names (set by the page), log[{text,win}], fx (what the last move did)

   Moves:  {t:'place', i}   i = cell index (row*W + col)
*/
(function(root){
  var LOG_MAX = 40, FX_WAVES = 80, MAX_WAVES = 2000, MAX_TURNS = 900;

  function nameOf(s,p){ return (s.names && s.names[p]) || ('Player '+(p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length>LOG_MAX) s.log.splice(0, s.log.length-LOG_MAX); }

  function neighbors(W, H, voids, i){
    var r = (i/W)|0, c = i%W, out = [];
    if(r>0 && !voids[i-W]) out.push(i-W);
    if(c<W-1 && !voids[i+1]) out.push(i+1);
    if(r<H-1 && !voids[i+W]) out.push(i+W);
    if(c>0 && !voids[i-1]) out.push(i-1);
    return out;
  }

  // small seeded random numbers, so a board can be rebuilt from its seed
  function rng(seed){
    var a = (seed>>>0) || 1;
    return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a>>>15, 1 | a); t = t + Math.imul(t ^ t>>>7, 61 | t) ^ t; return ((t ^ t>>>14)>>>0) / 4294967296; };
  }

  // Black holes come in mirror pairs (the board looks the same turned upside down), never cut the
  // board in two, and never leave a cell with fewer than two neighbours.
  function makeVoids(W, H, pairs, rnd){
    var T = W*H;
    for(var attempt=0; attempt<400; attempt++){
      var v = []; for(var i=0;i<T;i++) v.push(0);
      var placed = 0, tries = 0;
      while(placed<pairs && tries<200){
        tries++;
        var r = 1 + Math.floor(rnd()*(H-2)), c = 1 + Math.floor(rnd()*(W-2)), a = r*W+c, b = T-1-a;
        if(a===b || v[a] || v[b]) continue;
        var near = false;
        [a,b].forEach(function(x){ var xr=(x/W)|0, xc=x%W; for(var dr=-1;dr<=1;dr++) for(var dc=-1;dc<=1;dc++){ var yr=xr+dr, yc=xc+dc; if(yr>=0&&yc>=0&&yr<H&&yc<W && v[yr*W+yc]) near = true; } });
        if(near) continue;                        // keep black holes apart
        v[a] = 1; v[b] = 1; placed++;
      }
      if(placed<pairs) continue;
      var ok = true, start = -1;
      for(var j=0;j<T;j++){ if(v[j]) continue; if(start<0) start = j; if(neighbors(W,H,v,j).length<2){ ok = false; break; } }
      if(!ok) continue;
      var seen = {}, stack = [start], cnt = 0; seen[start] = 1;
      while(stack.length){ var x = stack.pop(); cnt++; neighbors(W,H,v,x).forEach(function(y){ if(!seen[y]){ seen[y] = 1; stack.push(y); } }); }
      if(cnt !== T - pairs*2) continue;
      return v;
    }
    var none = []; for(var k=0;k<T;k++) none.push(0); return none;
  }

  function setup(n, opts){
    opts = opts || {};
    var W = n===2 ? 6 : 7, H = n===2 ? 9 : 10, pairs = n===2 ? 2 : 3;
    var seed = opts.seed || Math.floor(Math.random()*2147483646)+1;
    var voids = makeVoids(W, H, pairs, rng(seed));
    var cap = [], owner = [], orbs = [];
    for(var i=0;i<W*H;i++){ cap.push(voids[i] ? 0 : neighbors(W,H,voids,i).length); owner.push(-1); orbs.push(0); }
    var placed = [], out = [];
    for(var p=0;p<n;p++){ placed.push(0); out.push(false); }
    return {n:n, W:W, H:H, seed:seed, voids:voids, cap:cap, owner:owner, orbs:orbs, cur:0, placed:placed, out:out,
            turns:0, winner:null, winText:'', moveNo:0, names:null,
            log:[{text:'The nebula is quiet… for now.', win:false}], fx:null};
  }

  function turn(s){ return s.winner ? -1 : s.cur; }

  function legalMoves(s, seat){
    if(s.winner) return [];
    if(seat!==undefined && seat!==null && seat!==s.cur) return [];
    var out = [];
    for(var i=0;i<s.W*s.H;i++) if(!s.voids[i] && (s.owner[i]===-1 || s.owner[i]===s.cur)) out.push({t:'place', i:i});
    return out;
  }

  function counts(s){
    var c = []; for(var p=0;p<s.n;p++) c.push(0);
    for(var i=0;i<s.W*s.H;i++) if(s.owner[i]>=0) c[s.owner[i]] += s.orbs[i];
    return c;
  }
  // A player is out once they have placed at least once and own nothing.
  function eliminate(s){
    var c = counts(s);
    for(var p=0;p<s.n;p++) if(!s.out[p] && s.placed[p]>0 && c[p]===0){ s.out[p] = true; log(s, nameOf(s,p)+' has been swallowed by the dark.'); }
    var alive = []; for(var q=0;q<s.n;q++) if(!s.out[q]) alive.push(q);
    return alive;
  }
  // everyone else has had a turn and owns nothing: the mover has won, stop the chain
  function wiped(s, p){
    for(var q=0;q<s.n;q++){
      if(q===p || s.out[q]) continue;
      if(s.placed[q]===0) return false;
      for(var i=0;i<s.W*s.H;i++) if(s.owner[i]===q) return false;
    }
    return true;
  }

  // Resolve every burst, wave by wave (all over-full cells go off together). Shared with the computer player.
  function resolve(s, p, record){
    var W = s.W, H = s.H, T = W*H, waves = record ? [] : null, n = 0, biggest = 0, total = 0;
    while(n<MAX_WAVES){
      var crit = [];
      for(var i=0;i<T;i++) if(!s.voids[i] && s.orbs[i]>=s.cap[i] && s.orbs[i]>0) crit.push(i);
      if(!crit.length) break;
      n++; total += crit.length; if(crit.length>biggest) biggest = crit.length;
      crit.forEach(function(i){
        s.orbs[i] -= s.cap[i];
        if(s.orbs[i]===0) s.owner[i] = -1;
        neighbors(W,H,s.voids,i).forEach(function(j){ s.orbs[j]++; s.owner[j] = p; });
      });
      if(waves && waves.length<FX_WAVES) waves.push({c:crit});
      if(wiped(s, p)) break;
    }
    return {waves:waves, n:n, bursts:total, biggest:biggest};
  }

  function applyMove(s, m){
    if(m.t!=='place') return 'Unknown move.';
    var p = s.cur, i = m.i;
    if(s.voids[i] || (s.owner[i]!==-1 && s.owner[i]!==p)) return 'That cell is not yours.';
    s.moveNo = (s.moveNo||0) + 1;
    var before = counts(s);
    s.orbs[i]++; s.owner[i] = p; s.placed[p]++; s.turns++;
    var res = resolve(s, p, true);
    var after = counts(s), stolen = 0;
    for(var q=0;q<s.n;q++) if(q!==p) stolen += Math.max(0, before[q]-after[q]);
    s.fx = {n:s.moveNo, p:p, i:i, waves:res.waves, chain:res.n, bursts:res.bursts, stolen:stolen};
    if(res.n>=6) log(s, 'SUPERNOVA! '+nameOf(s,p)+' set off a '+res.n+'-wave chain'+(stolen ? ' and captured '+stolen+' orbs.' : '.'));
    else if(stolen) log(s, nameOf(s,p)+' captured '+stolen+' orb'+(stolen>1?'s':'')+'.');
    var alive = eliminate(s);
    if(alive.length===1){ s.winner = alive; s.winText = nameOf(s, alive[0])+' wins — the whole sky is theirs.'; log(s, s.winText, true); return; }
    if(s.turns>=MAX_TURNS){                           // safety net for endless random games
      var best = -1, who = []; after.forEach(function(v,q){ if(s.out[q]) return; if(v>best){ best=v; who=[q]; } else if(v===best) who.push(q); });
      s.winner = who; s.winText = who.length===1 ? nameOf(s, who[0])+' wins — most orbs.' : 'Draw.'; log(s, s.winText, true); return;
    }
    var nx = p;
    for(var k=0;k<s.n;k++){ nx = (nx+1) % s.n; if(!s.out[nx]) break; }
    s.cur = nx;
  }

  function winner(s){
    if(!s.winner) return null;
    return {seats:s.winner.slice(), text:s.winText};
  }

  var Supernova = {
    id:'supernova', title:'Supernova', minPlayers:2, maxPlayers:4,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    // extras for the page and the computer player
    neighbors:neighbors, resolve:resolve, counts:counts
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Supernova; else root.Supernova = Supernova;
})(this);
