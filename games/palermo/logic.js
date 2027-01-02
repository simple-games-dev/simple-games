/* Palermo — "night falls in Palermo", without a narrator. The rules are in shared/sg-night.js; this is who is in town. */
(function(root){
  var N = typeof module!=='undefined' && module.exports, S = N ? require('../../shared/sg-night.js') : root.SGNight;
  var G = S.make({id:'palermo', title:'Palermo',
    names:{killer:'Known killer', hidden:'Hidden killer', cop:'Detective', doc:'Doctor', snitch:'Snitch', cit:'Citizen'},
    town:'Every killer is gone. Palermo can sleep again!', evil:'The killers run the town now. Palermo is theirs!',
    roles:function(n, extra){
      var r = n<7 ? ['killer'] : n<11 ? ['killer', 'hidden'] : ['killer', 'killer', 'hidden']; r.push('cop');
      if(extra){ r.push('doc'); if(n>=9) r.push('snitch'); }
      while(r.length<n) r.push('cit'); return r;
    }});
  if(N) module.exports = G; else root.Palermo = G;
})(this);
