/* Wordsmith — a crossword tile game in the standard game shape. 15×15 board, 100 letters, English words (words.txt, the public-domain ENABLE list).
   State: board (225 chars, '.' empty, lower case = blank tile), racks[{c:'ABC?'}], bag, score[], quiet (turns without points), t, last {cells, words, pts, p}.
   Moves: {t:'place', p:[{i:cell, l:'A', b:0|1}]}  {t:'swap', l:'ABC'}  {t:'pass'}
   The page calls load(text) with the word list before the first move; in Node the file is read right here. */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic;
  var LET = {A:[9,1],B:[2,3],C:[2,3],D:[4,2],E:[12,1],F:[2,4],G:[3,2],H:[2,4],I:[9,1],J:[1,8],K:[1,5],L:[4,1],M:[2,3],N:[6,1],O:[8,1],P:[2,3],Q:[1,10],R:[6,1],S:[4,1],T:[6,1],U:[4,1],V:[2,4],W:[2,4],X:[1,8],Y:[2,4],Z:[1,10],'?':[2,0]};
  // own layout: W triple word, w double word, L triple letter, l double letter (top-left quarter, mirrored)
  var Q = ['l...W..l','.w...L..','..w...l.','...w...l','W...w...','.L...L..','..l...l.','l..l...w'], PREM = '';
  for(var r=0;r<15;r++) for(var c=0;c<15;c++) PREM += Q[r<8?r:14-r][c<8?c:14-c];
  var W = [], has = null;
  function load(text){ W = text.toUpperCase().split(/\s+/).filter(Boolean); has = new Set(W); }
  if(node) load(require('fs').readFileSync(__dirname+'/words.txt', 'utf8'));
  function draw(s, p){ var a = s.bag.split(''), h = s.racks[p].c; while(h.length<7 && a.length) h += a.pop(); s.racks[p].c = h; s.bag = a.join(''); }
  function setup(n, o){
    var s = K.base(n, o), b = []; Object.keys(LET).forEach(function(l){ for(var i=0;i<LET[l][0];i++) b.push(l); }); s.bag = K.shuffle(s, b).join(''); s.board = new Array(226).join('.');
    s.racks = K.range(n).map(function(){ return {c:''}; }); s.score = K.range(n).map(function(){ return 0; }); K.range(n).forEach(function(p){ draw(s, p); }); s.quiet = 0; s.t = 0; s.last = null; K.log(s, K.name(s, 0)+' writes the first word, across the middle.'); return s;
  }
  function pts(ch){ return ch===ch.toLowerCase() ? 0 : LET[ch][1]; }
  // -> {err} or {pts, words, cells}
  function judge(board, pl, rack){
    if(!pl.length) return {err:'Place some letters first.'}; var b = board.split(''), h = rack.split(''), nu = {}, i, k;
    for(k=0;k<pl.length;k++){ var x = pl[k]; if(!(x.i>=0 && x.i<225) || b[x.i]!=='.' || !/^[A-Z]$/.test(x.l)) return {err:'That square is taken.'}; i = h.indexOf(x.b ? '?' : x.l); if(i<0) return {err:'You don\'t have those letters.'}; h.splice(i, 1); b[x.i] = x.b ? x.l.toLowerCase() : x.l; nu[x.i] = 1; }
    var rs = pl.map(function(x){ return Math.floor(x.i/15); }), cs = pl.map(function(x){ return x.i%15; }), row = rs.every(function(r){ return r===rs[0]; }), colm = cs.every(function(c){ return c===cs[0]; }); if(!row && !colm) return {err:'Letters go in one straight line.'};
    var empty = !/[A-Za-z]/.test(board), touch = false;
    if(empty){ if(!nu[112]) return {err:'The first word has to cover the middle star.'}; if(pl.length<2) return {err:'The first word needs two letters or more.'}; }
    function word(i, d){ var ok = function(a, z){ return a>=0 && a<225 && (d===15 || Math.floor(a/15)===Math.floor(z/15)) && b[a]!=='.'; }; while(ok(i-d, i)) i -= d; var w = [i]; while(ok(i+d, i)){ i += d; w.push(i); } return w; }
    var main = word(pl[0].i, row && (pl.length>1 || word(pl[0].i, 1).length>1) ? 1 : 15), d = main.length>1 ? main[1]-main[0] : 1; if(!pl.every(function(x){ return main.indexOf(x.i)!==-1; })) return {err:'No gaps inside a word.'};
    var ws = main.length>1 ? [main] : []; pl.forEach(function(x){ var w = word(x.i, d===1 ? 15 : 1); if(w.length>1) ws.push(w); }); if(!ws.length) return {err:'Words need two letters or more.'};
    ws.forEach(function(w){ if(w.some(function(i){ return !nu[i]; })) touch = true; }); if(!empty && !touch) return {err:'New words have to touch the ones on the board.'};
    var total = 0, names = [], bad = [];
    ws.forEach(function(w){ var t = 0, m = 1, s = ''; w.forEach(function(i){ var v = pts(b[i]), q = nu[i] ? PREM[i] : '.'; if(q==='l') v *= 2; if(q==='L') v *= 3; if(q==='w') m *= 2; if(q==='W') m *= 3; t += v; s += b[i]; }); s = s.toUpperCase(); if(has && !has.has(s)) bad.push(s); names.push(s); total += t*m; });
    if(!has) return {err:'The dictionary is still loading.'}; if(bad.length) return {err:bad.join(', ')+(bad.length>1?' are':' is')+' not in the dictionary.', words:names, pts:total}; return {pts:total+(pl.length===7 ? 50 : 0), words:names, cells:main};
  }
  function isLegal(s, m, seat){
    if(s.over || !m || (seat>=0 && seat!==s.t)) return false; if(m.t==='pass') return true; var h = s.racks[s.t].c;
    if(m.t==='swap'){ if(typeof m.l!=='string' || !m.l || m.l.length>s.bag.length || s.bag.length<7) return false; var a = h.split(''); return m.l.split('').every(function(l){ var i = a.indexOf(l); if(i<0) return false; a.splice(i, 1); return true; }); }
    return m.t==='place' && Array.isArray(m.p) && m.p.length<=7 && !judge(s.board, m.p, h).err;
  }
  function next(s, scored){
    s.quiet = scored ? 0 : s.quiet+1; var p = s.t;
    if(!s.racks[p].c.length || s.quiet>=2*s.n){ var out = s.racks[p].c.length ? -1 : p; s.racks.forEach(function(r, q){ var v = r.c.split('').reduce(function(a, l){ return a+LET[l][1]; }, 0); s.score[q] -= v; if(out>=0) s.score[out] += v; }); K.finishBest(s, s.score); return; } s.t = (p+1)%s.n;
  }
  function applyMove(s, m){
    var p = s.t, r = s.racks[p], who = K.name(s, p);
    if(m.t==='pass'){ K.log(s, who+' passes.'); K.ev(s, 'pass'); next(s); return; }
    if(m.t==='swap'){ var a = r.c.split(''); m.l.split('').forEach(function(l){ a.splice(a.indexOf(l), 1); }); r.c = a.join(''); draw(s, p); s.bag = K.shuffle(s, (s.bag+m.l).split('')).join(''); K.log(s, who+' swaps '+m.l.length+' letters.'); K.ev(s, 'pass'); next(s); return; }
    var j = judge(s.board, m.p, r.c), b = s.board.split(''), h = r.c.split(''); m.p.forEach(function(x){ b[x.i] = x.b ? x.l.toLowerCase() : x.l; h.splice(h.indexOf(x.b ? '?' : x.l), 1); });
    s.board = b.join(''); r.c = h.join(''); s.score[p] += j.pts; s.last = {cells:m.p.map(function(x){ return x.i; }), words:j.words, pts:j.pts, p:p}; K.log(s, who+': '+j.words.join(', ')+' for '+j.pts+(m.p.length===7?' (all seven!)':'')+'.'); K.ev(s, 'word', {p:p, w:j.words[0], pts:j.pts, all:m.p.length===7}); draw(s, p); next(s, true);
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; if(!s.over){ v.bagn = s.bag.length; v.bag = new Array(s.bag.length+1).join('*'); v.racks = s.racks.map(function(r, p){ return p===seat ? {c:r.c} : {n:r.c.length}; }); } return v; }

  // ---------- move finder: walks every line, narrowing a range of the sorted word list letter by letter ----------
  function lower(lo, hi, k, code){ while(lo<hi){ var m = lo+hi>>1, w = W[m]; if((w.length>k ? w.charCodeAt(k) : 0)<code) lo = m+1; else hi = m; } return lo; }
  function find(board, rack, ms){
    var out = [], t0 = Date.now(), b = board.split(''), empty = !/[A-Za-z]/.test(board), cross = {};
    function fits(i, d, l){           // does letter l at i make a word in the other direction?
      var key = i+'|'+d; if(cross[key]===undefined){ var a = '', z = '', x = i; while(x-d>=0 && (d===15 || x%15>0) && b[x-d]!=='.'){ x -= d; a = b[x]+a; } x = i; while(x+d<225 && (d===15 || x%15<14) && b[x+d]!=='.'){ x += d; z += b[x]; } cross[key] = a||z ? [a.toUpperCase(), z.toUpperCase()] : 0; }
      var q = cross[key]; return !q || has.has(q[0]+l+q[1]);
    }
    function anchor(i){ var c = i%15; return empty ? i===112 : (i>14 && b[i-15]!=='.') || (i<210 && b[i+15]!=='.') || (c && b[i-1]!=='.') || (c<14 && b[i+1]!=='.'); }
    var letters = rack.split('').sort();
    for(var dir=0;dir<2;dir++) for(var line=0;line<15;line++){
      if(ms && Date.now()-t0>ms) return out;
      var cell = function(k){ return dir ? k*15+line : line*15+k; }, d = dir ? 1 : 15, anch = []; for(var k=0;k<15;k++) anch.push(b[cell(k)]==='.' ? anchor(cell(k)) : true); if(anch.indexOf(true)<0) continue;
      for(var st=0;st<14;st++){
        if(st && b[cell(st-1)]!=='.') continue; var near = -1; for(k=st;k<Math.min(15, st+letters.length+1);k++) if(anch[k]){ near = k; break; } if(near<0) continue;
        (function rec(k, lo, hi, dep, hand, pl, hit){
          if(pl.length && hit && dep>1 && (k>14 || b[cell(k)]==='.') && W[lo] && W[lo].length===dep) out.push(pl.slice());
          if(k>14 || lo>=hi) return; var i = cell(k), ch = b[i];
          if(ch!=='.'){ var u = ch.toUpperCase().charCodeAt(0), l2 = lower(lo, hi, dep, u); rec(k+1, l2, lower(l2, hi, dep, u+1), dep+1, hand, pl, true); return; }
          for(var h=0;h<hand.length;h++){ if(h && hand[h]===hand[h-1]) continue; var bl = hand[h]==='?', from = bl ? 65 : hand[h].charCodeAt(0), to = bl ? 90 : from, rest = hand.slice(0, h).concat(hand.slice(h+1));
            for(var q=from;q<=to;q++){ var a = lower(lo, hi, dep, q), z = lower(a, hi, dep, q+1); if(a>=z) continue; var L = String.fromCharCode(q); if(!fits(i, d, L)) continue; pl.push({i:i, l:L, b:bl?1:0}); rec(k+1, a, z, dep+1, rest, pl, hit || anch[k]); pl.pop(); } }
        })(st, 0, W.length, 0, letters, [], false);
      }
    }
    return out;
  }
  function options(v, p, ms){ var h = v.racks[p].c; return find(v.board, h, ms).map(function(pl){ var j = judge(v.board, pl, h); return j.err ? null : {m:{t:'place', p:pl}, v:j.pts, n:pl.length, w:j.words}; }).filter(Boolean).sort(function(a,b){ return b.v-a.v; }); }
  function bot(v, p, level){
    if(!has) return null; var o = options(v, p, 1500), h = v.racks[p].c; if(!o.length) return v.bag.length>=7 ? {t:'swap', l:h} : {t:'pass'};
    if(level==='easy'){ var e = o.filter(function(x){ return x.v<=14 && x.w.every(function(w){ return w.length<=5; }); }); return (e.length ? K.pick(e) : o[o.length-1]).m; }
    if(level==='normal'){ var top = o[0].v, n = o.filter(function(x){ return x.v>=top*.5 && x.v<=Math.max(12, top*.8); }); return (n.length ? K.pick(n) : o[0]).m; }
    var best = o.slice(0, 40).map(function(x){ var left = h.split(''); x.m.p.forEach(function(y){ left.splice(left.indexOf(y.b?'?':y.l), 1); }); var vow = left.filter(function(l){ return 'AEIOU'.indexOf(l)>=0; }).length, q = v.bag.length ? left.reduce(function(a, l, i){ return a+(l==='?'?20:l==='S'?6:l==='Q'?-7:l==='V'||l==='W'?-2:0)-(left.indexOf(l)!==i?2:0); }, 0)-Math.abs(vow-(left.length-vow))*1.2 : -left.length; return {m:x.m, v:x.v+q}; }).sort(function(a,b){ return b.v-a.v; }); return best[0].m;
  }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; var o = has ? options(s, s.t).slice(0, 6).map(function(x){ return x.m; }) : []; return o.length ? o : [{t:'pass'}]; }
  var G = {id:'wordsmith', title:'Wordsmith', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, judge:judge, load:load, ready:function(){ return !!has; }, PREM:PREM, LET:LET, options:options, randomGames:4};
  if(node) module.exports = G; else root.Wordsmith = G;
})(this);
