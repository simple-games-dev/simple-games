/* Honor Among Thieves — the rules, in the standard game shape (see "The standard game shape" in README.md).
   An original split-the-loot negotiation game. Pure: no DOM, no Firebase, no clock, no names of its own.
   Works in the browser (window.Heist) and in Node (require('./logic.js')).

   Each job the Boss proposes how to split the loot. Everyone votes in secret at the same time:
   Deal, No deal, or (once per game) Double-cross, which counts as Deal but steals 3 from the Boss's cut.
   At least half the crew must say Deal. A rejected plan costs 2 loot and the next thief becomes Boss.
   Two or more double-crosses on one deal and the cops show up: nobody gets paid.
   Everyone also holds a secret Grudge: finish with more gold than that rival for a bonus.
   Most gold (plus grudge bonus) after the last job wins.

   State (plain JSON, no arrays inside arrays, safe for Firestore):
     n, jobs:[{name, icon, value}], job, loot, boss, phase 'propose'|'vote'|'over',
     split:[..]|null (the plan on the table), votes:[null|'yes'|'no'|'cross'], crossUsed:[bool], gold:[..],
     grudge:[seat], tries, last:{job, split, votes, boss, passed, bust, crosser, stolen, loot, text}|null,
     players:[{name?}], rng, log[{text, win}]
   Moves:  {t:'propose', split:[a,b,c..]} (sums to the loot)   {t:'vote', p, v:'yes'|'no'|'cross'}
   The vote phase is simultaneous: turn() is -1 and each move names its voter (p). */
(function(root){
  var GRUDGE_BONUS = 4, HEAT = 2, STEAL = 3;
  var JOBS = [
    {name:'Corner Bakery', icon:'🥐', value:6}, {name:'Pawn Shop', icon:'🎸', value:7}, {name:'Jewelry Store', icon:'💍', value:9},
    {name:'Armored Truck', icon:'🚚', value:10}, {name:'Hilltop Mansion', icon:'🏰', value:11}, {name:'Art Museum', icon:'🖼️', value:12},
    {name:'Night Train', icon:'🚂', value:13}, {name:'Casino Vault', icon:'🎰', value:14}, {name:'Diamond Expo', icon:'💎', value:12},
    {name:'Racetrack Safe', icon:'🏇', value:10}, {name:'Yacht Party', icon:'🛥️', value:11}, {name:'Federal Reserve', icon:'🏦', value:16}
  ];

  function rand(s){
    var t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function nameOf(s, p){ return (s.players && s.players[p] && s.players[p].name) || ('Player ' + (p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length > 40) s.log.splice(0, s.log.length - 40); }
  function need(n){ return Math.ceil(n/2); }
  function jobCount(n){ return n<=4 ? 2*n : n+2; }

  function setup(n, opts){
    opts = opts || {};
    var s = {n:n, jobs:[], job:0, loot:0, boss:0, phase:'propose', split:null, votes:[], crossUsed:[], gold:[], grudge:[],
             tries:0, last:null, players:[], rng:(opts.seed!==undefined ? opts.seed : Math.floor(Math.random()*2147483647)) | 0, log:[]};
    var deck = JOBS.slice();
    for(var i=deck.length-1;i>0;i--){ var j = Math.floor(rand(s)*(i+1)); var t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    var k = jobCount(n);
    s.jobs = deck.slice(0, k - 1).sort(function(a,b){ return a.value - b.value; });
    s.jobs.push({name:'The Big One', icon:'💰', value:18});            // the finale is always the richest
    for(var p=0;p<n;p++){ s.votes.push(null); s.crossUsed.push(false); s.gold.push(0); s.players.push(opts.names && opts.names[p] ? {name:String(opts.names[p])} : {}); }   // names are display-only
    // secret grudges: everyone gets a rival who isn't themselves
    var perm;
    do {
      perm = []; for(var a=0;a<n;a++) perm.push(a);
      for(var b=n-1;b>0;b--){ var c = Math.floor(rand(s)*(b+1)); var x = perm[b]; perm[b] = perm[c]; perm[c] = x; }
    } while(perm.some(function(v, i){ return v===i; }));
    s.grudge = perm;
    s.boss = 0;   // seat 0 is the first Boss: the table seats a random player there for the first game, then the next player each game
    s.loot = s.jobs[0].value;
    log(s, 'Job 1: the ' + s.jobs[0].name + ' (' + s.loot + ' gold). ' + nameOf(s, s.boss) + ' is the Boss.');
    return s;
  }

  function turn(s){ return s.phase==='propose' ? s.boss : -1; }

  function voteOptions(s, p){
    if(s.phase!=='vote' || s.votes[p]!==null) return [];
    var o = ['yes','no'];
    if(!s.crossUsed[p] && p!==s.boss) o.push('cross');
    return o;
  }

  function legalMoves(s, seat){
    var out = [];
    if(s.phase==='propose'){
      if(seat!==undefined && seat!==-1 && seat!==s.boss) return [];
      var n = s.n, L = s.loot, b = s.boss;
      var eq = []; for(var i=0;i<n;i++) eq.push(Math.floor(L/n));
      eq[b] += L - Math.floor(L/n)*n;
      out.push({t:'propose', split:eq});
      var all = []; for(i=0;i<n;i++) all.push(i===b ? L : 0);
      out.push({t:'propose', split:all});
      for(var q=0;q<n;q++){
        if(q===b) continue;
        var two = []; for(i=0;i<n;i++) two.push(0);
        two[q] = Math.floor(L/2); two[b] = L - two[q];
        out.push({t:'propose', split:two});
      }
      return out;
    }
    if(s.phase==='vote'){
      for(var p=0;p<s.n;p++){
        if(seat!==undefined && seat>=0 && seat!==p) continue;
        voteOptions(s, p).forEach(function(v){ out.push({t:'vote', p:p, v:v}); });
      }
    }
    return out;
  }

  function isLegal(s, m, seat){
    if(!m) return false;
    if(m.t==='propose'){
      if(s.phase!=='propose' || (seat!==undefined && seat>=0 && seat!==s.boss)) return false;
      if(!Array.isArray(m.split) || m.split.length!==s.n || Object.keys(m).length!==2) return false;
      var sum = 0;
      for(var i=0;i<m.split.length;i++){ var v = m.split[i]; if(v!==(v|0) || v<0) return false; sum += v; }
      return sum===s.loot;
    }
    if(m.t==='vote'){
      if(s.phase!=='vote' || Object.keys(m).length!==3) return false;
      if(m.p!==(m.p|0) || m.p<0 || m.p>=s.n) return false;
      if(seat!==undefined && seat>=0 && seat!==m.p) return false;
      return voteOptions(s, m.p).indexOf(m.v)!==-1;
    }
    return false;
  }

  function nextJob(s){
    s.job++; s.tries = 0;
    s.boss = (s.boss + 1) % s.n;
    if(s.job >= s.jobs.length){ finish(s); return; }
    s.loot = s.jobs[s.job].value;
    log(s, 'Job ' + (s.job+1) + ': the ' + s.jobs[s.job].name + ' (' + s.loot + ' gold). ' + nameOf(s, s.boss) + ' is the Boss.');
  }
  function scores(s){
    return s.gold.map(function(g, p){ return g + (g > s.gold[s.grudge[p]] ? GRUDGE_BONUS : 0); });
  }
  function finish(s){
    s.phase = 'over'; s.split = null;
    var sc = scores(s), best = Math.max.apply(null, sc);
    var w = []; sc.forEach(function(v, p){ if(v===best) w.push(p); });
    s.winners = w;
    log(s, w.map(function(p){ return nameOf(s,p); }).join(' & ') + (w.length>1 ? ' split the crown' : ' wins the city') + ' with ' + best + '.', true);
  }

  function applyMove(s, m){
    if(m.t==='propose'){
      s.split = m.split.slice();
      s.phase = 'vote';
      for(var i=0;i<s.n;i++) s.votes[i] = null;
      log(s, nameOf(s, s.boss) + ' proposes: ' + s.split.map(function(v, p){ return nameOf(s,p) + ' ' + v; }).join(', ') + '.');
      return;
    }
    if(m.t!=='vote') return 'Unknown move.';
    s.votes[m.p] = m.v;
    if(s.votes.some(function(v){ return v===null; })) return;
    // everyone has voted: reveal and resolve
    var yes = 0, crossers = [];
    s.votes.forEach(function(v, p){ if(v==='yes' || v==='cross') yes++; if(v==='cross'){ crossers.push(p); s.crossUsed[p] = true; } });
    var passed = yes >= need(s.n), bust = passed && crossers.length >= 2, stolen = 0, text;
    var last = {job:s.job, split:s.split.slice(), votes:s.votes.slice(), boss:s.boss, passed:passed, bust:bust,
                crosser:-1, stolen:0, loot:s.loot, text:''};
    if(passed && !bust){
      var pay = s.split.slice();
      if(crossers.length===1){
        var c = crossers[0];
        stolen = Math.min(STEAL, pay[s.boss]);
        pay[s.boss] -= stolen; pay[c] += stolen;
        last.crosser = c; last.stolen = stolen;
      }
      pay.forEach(function(v, p){ s.gold[p] += v; });
      last.paid = pay;
      text = 'Deal! (' + yes + ' of ' + s.n + ')' + (stolen ? ' But ' + nameOf(s, last.crosser) + ' double-crossed the Boss and pocketed ' + stolen + '.' : '');
      last.text = text; log(s, text);
      s.last = last; s.split = null; s.phase = 'propose';
      nextJob(s);
      return;
    }
    if(bust){
      text = crossers.length + ' double-crosses! The cops raid the hideout and nobody gets paid for the ' + s.jobs[s.job].name + '.';
      last.text = text; log(s, text);
      s.last = last; s.split = null; s.phase = 'propose';
      nextJob(s);
      return;
    }
    // rejected: the heat rises and the next thief takes charge
    s.loot = Math.max(0, s.loot - HEAT);
    s.tries++;
    text = 'No deal (' + yes + ' of ' + s.n + '). ';
    s.split = null; s.phase = 'propose';
    if(s.loot<=0){
      text += 'The heat is too much: the ' + s.jobs[s.job].name + ' is abandoned.';
      last.text = text; log(s, text); s.last = last;
      nextJob(s);
      return;
    }
    s.boss = (s.boss + 1) % s.n;
    text += 'The loot shrinks to ' + s.loot + ' and ' + nameOf(s, s.boss) + ' takes over.';
    last.text = text; log(s, text); s.last = last;
  }

  function winner(s){
    if(s.phase!=='over') return null;
    var w = s.winners || [];
    return {seats:w.slice(), text: w.map(function(p){ return nameOf(s,p); }).join(' & ') + (w.length>1 ? ' tie for the crown.' : ' wins the city.')};
  }

  // what one seat may see: its own grudge and vote; others' votes only show that they voted
  function view(s, seat){
    var v = JSON.parse(JSON.stringify(s));
    delete v.rng;
    if(s.phase==='over') return v;
    v.grudge = s.grudge.map(function(g, p){ return p===seat ? g : -1; });
    v.votes = s.votes.map(function(x, p){ return p===seat ? x : (x===null ? null : 'in'); });
    return v;
  }

  // ---------------- computer player ----------------
  // Proposals buy the cheapest majority; votes compare the offer with what waiting would likely bring.
  function bot(v, seat, level, rnd){
    rnd = rnd || Math.random;
    var n = v.n, L = v.loot, my = v.grudge[seat];
    var jobsLeft = v.jobs.length - v.job;
    if(v.phase==='propose'){
      var allies = [], others = [];
      for(var p=0;p<n;p++) if(p!==seat) others.push(p);
      // cheapest voters first: poorer players are happier with less, my grudge target last, the leader last
      var lead = Math.max.apply(null, v.gold);
      others.sort(function(a, b){
        var sa = v.gold[a] + (a===my ? 6 : 0) + (v.gold[a]===lead ? 2 : 0) + (level==='easy' ? rnd()*8 : rnd()*1.5);
        var sb = v.gold[b] + (b===my ? 6 : 0) + (v.gold[b]===lead ? 2 : 0) + (level==='easy' ? rnd()*8 : rnd()*1.5);
        return sa - sb;
      });
      var k = need(n) - 1 + (level==='hard' ? 0 : (rnd()<0.35 ? 1 : 0));   // sometimes buy one extra vote for safety
      allies = others.slice(0, Math.min(others.length, k));
      var split = []; for(p=0;p<n;p++) split.push(0);
      var fair = L / n;
      var offer = Math.max(1, Math.round(fair * (level==='hard' ? 0.9 : 1.05) + (level==='easy' ? (rnd()-0.5)*3 : 0)));
      var left = L;
      allies.forEach(function(a){ var o = Math.min(left, offer); split[a] = o; left -= o; });
      split[seat] += left;
      return {t:'propose', split:split};
    }
    if(v.phase==='vote'){
      var share = v.split[seat];
      if(seat===v.boss) return {t:'vote', p:seat, v:'yes'};
      // what is a "fair enough" share? waiting shrinks the pot and hands the chair to someone else
      var after = Math.max(0, L - 2);
      var reserve = after / n * (level==='hard' ? 0.95 : 0.8);
      if(after<=0) reserve = 0.5;
      var ok = share >= reserve;
      // grudge: don't hand my rival a fat payday when I get crumbs
      if(my>=0 && v.split[my] > share + 3 && v.gold[my] + v.split[my] > v.gold[seat] + share) ok = level==='easy' ? ok : false;
      if(level==='easy' && rnd()<0.15) ok = !ok;
      // Double-cross: tempting when the Boss keeps a fat cut. Risky if someone else does it too.
      var bossCut = v.split[v.boss];
      if(ok && !v.crossUsed[seat] && bossCut >= STEAL + 1){
        var chance = (level==='easy' ? 0.12 : 0.18) + (jobsLeft<=2 ? 0.25 : 0) + (bossCut >= L*0.6 ? 0.2 : 0) - (n>=5 ? 0.05 : 0);
        if(rnd() < chance) return {t:'vote', p:seat, v:'cross'};
      }
      return {t:'vote', p:seat, v: ok ? 'yes' : 'no'};
    }
    return null;
  }

  var Heist = {
    id:'heist', title:'Honor Among Thieves', minPlayers:3, maxPlayers:6,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner, view:view, isLegal:isLegal,
    // extras for the page and the computer player
    bot:bot, scores:scores, need:need, voteOptions:voteOptions, GRUDGE_BONUS:GRUDGE_BONUS, HEAT:HEAT, STEAL:STEAL
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Heist; else root.Heist = Heist;
})(this);
