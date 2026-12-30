/* sg-logic.js — small helpers shared by the rules files (games/<name>/logic.js) of the newer games.
   Pure: no DOM, no Firebase, no clock. Browser: window.SGLogic. Node: require('../../shared/sg-logic.js').

   A state made with base() has {n, players, rng, log, evn, ev, over}. Keep arrays out of arrays
   (Firestore refuses them): use lists of objects such as hands:[{c:[1,2]}, {c:[3]}]. */
(function(root){
  var L = {
    rand: function(s){
      var t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int: function(s, n){ return Math.floor(L.rand(s)*n); },
    shuffle: function(s, a){ for(var i=a.length-1;i>0;i--){ var j = L.int(s, i+1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    base: function(n, o){
      o = o || {};
      var s = {n:n, players:[], rng:(o.seed!==undefined ? o.seed : Math.floor(Math.random()*2147483647)) | 0, log:[], evn:0, ev:null, over:null};
      for(var i=0;i<n;i++) s.players.push(o.names && o.names[i] ? {name:String(o.names[i])} : {});
      return s;
    },
    name: function(s, p){ return (s.players && s.players[p] && s.players[p].name) || ('Player '+(p+1)); },
    log: function(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length>40) s.log.shift(); },
    // the latest thing that happened, for the page to animate once (evn counts up)
    ev: function(s, type, data){ s.evn++; s.ev = Object.assign({t:type}, data||{}); },
    finish: function(s, seats, text){ s.over = {seats:seats, text:text}; L.log(s, text, true); },
    // highest score wins; tie = list of tie-break score arrays, tried in order
    best: function(sc, ties){
      var w = sc.map(function(_, i){ return i; });
      [sc].concat(ties||[]).forEach(function(a){ var m = Math.max.apply(null, w.map(function(i){ return a[i]; })); w = w.filter(function(i){ return a[i]===m; }); });
      return w;
    },
    finishBest: function(s, sc, ties, unit){
      var w = L.best(sc, ties), nm = w.map(function(p){ return L.name(s, p); });
      L.finish(s, w, nm.join(' & ') + (w.length>1 ? ' share the win' : ' wins') + ' with ' + sc[w[0]] + (unit || (sc[w[0]]===1 ? ' point' : ' points')) + '.');
    },
    winner: function(s){ return s.over ? {seats:s.over.seats.slice(), text:s.over.text} : null; },
    clone: function(x){ return JSON.parse(JSON.stringify(x)); },
    range: function(n){ var a = []; for(var i=0;i<n;i++) a.push(i); return a; },
    pick: function(a, rnd){ return a[Math.floor((rnd||Math.random)()*a.length)]; }
  };
  if(typeof module!=='undefined' && module.exports) module.exports = L; else root.SGLogic = L;
})(this);
