/* Wolf Night — a village, a few wolves and nobody who tells the story. The rules are in shared/sg-night.js; this is who lives here. */
(function(root){
  var N = typeof module!=='undefined' && module.exports, S = N ? require('../../shared/sg-night.js') : root.SGNight;
  var G = S.make({id:'wolves', title:'Wolf Night',
    names:{killer:'Werewolf', seer:'Seer', witch:'Witch', hunter:'Hunter', fool:'Fool', cit:'Villager'},
    town:'The last wolf is gone. The village can sleep again!', evil:'The wolves are as many as the villagers. The village is theirs!',
    roles:function(n, extra){
      var r = n<7 ? ['killer'] : n<11 ? ['killer', 'killer'] : ['killer', 'killer', 'killer']; r.push('seer');
      if(extra){ r.push('witch'); if(n>=6) r.push('hunter'); if(n>=8) r.push('fool'); }
      while(r.length<n) r.push('cit'); return r;
    }});
  if(N) module.exports = G; else root.Wolves = G;
})(this);
