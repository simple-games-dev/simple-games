/* sg-night-page.js — the screens of the "night falls" games (Palermo, Wolf Night) on top of sg-kit.js.
   SGNight.page({R, title, tagline, icon, rooms, how, roles:{killer:{i:'🔪', tx:'…'}, …}, team:'killers', extraLabels, st1, st2, colors}) */
(function(){
  var SG = window.SG, K = window.SGLogic, esc = SG.escapeHtml;
  var css = document.createElement('style');
  css.textContent = `
  .nt{position:relative; border-radius:16px; padding:14px 12px; text-align:center; background:linear-gradient(180deg,var(--n1,#131a3c),var(--n2,#0a0d1f)); overflow:hidden; transition:background .8s;}
  .nt.dayl{background:linear-gradient(180deg,#f6b66b,#a4508b 70%,#4a2c6e);} .nt.duskl{background:linear-gradient(180deg,#54306e,#1d1638);}
  .nt .sky{font-size:40px; line-height:1; display:block; margin-bottom:6px;} .nt h3{margin:0; font:700 22px/1.25 'Space Grotesk',sans-serif; color:#fff;} .nt p{margin:6px auto 0; max-width:420px; font-size:14.5px; line-height:1.5; color:#EDEAFB;}
  .nt .dead{display:inline-flex; gap:8px; align-items:center; margin:8px 4px 0; padding:7px 13px; border-radius:99px; background:rgba(0,0,0,.42); font:600 14px 'Space Grotesk',sans-serif; color:#fff; border-left:5px solid var(--c);}
  .rolec{display:flex; gap:14px; align-items:center; text-align:left; margin:12px 0; padding:13px 15px; border-radius:16px; background:linear-gradient(120deg,#22407a,#16264d); border:1px solid rgba(255,255,255,.16); animation:kit-in .4s var(--ease) both;} .rolec.evil{background:linear-gradient(120deg,#8d2230,#3a0f1e);} .rolec.odd{background:linear-gradient(120deg,#7a5a16,#3b2a0c);}
  .rolec i{font-style:normal; font-size:46px; line-height:1; flex:none;} .rolec b{display:block; font:700 20px/1.2 'Space Grotesk',sans-serif;} .rolec small{display:block; margin-top:3px; font-size:13.5px; line-height:1.45; color:#E3E6F5;}
  .pk{display:grid; grid-template-columns:repeat(auto-fit,minmax(132px,1fr)); gap:8px; margin-top:10px;} .kit .pk button{background:var(--c,#3a4266); color:#10131f; font-size:16px; min-height:50px; box-shadow:none; overflow:hidden; text-overflow:ellipsis;} .kit .pk button.no{--c:#C6CBE0;} .kit .pk button.sel{outline:3px solid #fff;}
  .nt-list{display:grid; gap:6px; margin:12px auto 0; max-width:460px;} .nt-list div{display:flex; align-items:center; gap:10px; padding:7px 12px; border-radius:11px; background:rgba(0,0,0,.33); border-left:5px solid var(--c); font:600 14px 'Space Grotesk',sans-serif;} .nt-list span{margin-left:auto; color:#DADFF2; font-weight:500; text-align:right;}
  .nt-ans{margin:12px 0; padding:14px; border-radius:14px; background:rgba(0,0,0,.35); text-align:center; font:600 18px/1.35 'Space Grotesk',sans-serif;} .nt-ans.bad{background:rgba(216,64,47,.35);} .nt-ans.good{background:rgba(37,165,107,.3);}`;
  document.head.appendChild(css);

  SGNight.page = function(o){
    var R = o.R, mv = SG.kit.mv, bottle = '', T;
    if(o.n1) document.documentElement.style.setProperty('--n1', o.n1); if(o.n2) document.documentElement.style.setProperty('--n2', o.n2);
    function nm(c, p){ return esc(c.names[p]); }
    function rcls(r){ return R.EVIL[r] ? 'evil' : r==='fool' ? 'odd' : ''; }
    function card(r){ return '<div class="rolec '+rcls(r)+'"><i>'+o.roles[r].i+'</i><div><b>'+R.NAME[r]+'</b><small>'+o.roles[r].tx+'</small></div></div>'; }
    function grid(c, list, move, none){ return '<div class="pk">'+list.map(function(q){ return '<button style="--c:'+c.colors[q]+'" '+mv(move(q))+'>'+nm(c, q)+'</button>'; }).join('')+(none ? '<button class="no" '+mv(move(-1))+'>'+none+'</button>' : '')+'</div>'; }
    function sky(cls, icon, h, p){ return '<div class="nt '+cls+'"><span class="sky">'+icon+'</span><h3>'+h+'</h3>'+(p||'')+'</div>'; }
    function gone(c, v, list){ return list.map(function(p){ return '<span class="dead" style="--c:'+c.colors[p]+'">'+nm(c, p)+(v.role[p] ? ' <em style="font-style:normal; opacity:.85">'+o.roles[v.role[p]].i+' '+R.NAME[v.role[p]]+'</em>' : '')+'</span>'; }).join(''); }
    function everyone(c, v){ return '<div class="nt-list">'+K.range(c.n).map(function(p){ return '<div style="--c:'+c.colors[p]+'"><b>'+nm(c, p)+'</b><span>'+(v.alive[p] ? '' : '☠️ ')+o.roles[v.role[p]].i+' '+R.NAME[v.role[p]]+'</span></div>'; }).join('')+'</div>'; }
    function notes(c, v){ var l = v.seen.filter(function(x){ return x.p===c.viewer; }); return l.length ? '<div class="nt-list">'+l.map(function(x){ return '<div style="--c:'+c.colors[x.q]+'"><b>'+nm(c, x.q)+'</b><span>'+(x.r==='yes' ? '🔪 killer' : x.r==='no' ? '🕊️ no killer' : o.roles[x.r].i+' '+R.NAME[x.r])+'</span></div>'; }).join('')+'</div>' : ''; }
    // everybody says they are ready; one shared phone needs a single tap
    function ready(c, v, yes, all){
      if(c.over) return ''; var me = c.viewer, a = R.living(v), k = a.filter(function(p){ return v.ready[p]; }).length;
      if(c.table) return '<div class="btns"><button '+mv({t:'ready', p:c.act, all:1})+'>'+all+'</button></div>';
      if(me<0 || !v.alive[me]) return '<div class="kit-msg kit-dim">'+k+' of '+a.length+' ready</div>';
      return '<div class="btns">'+(v.ready[me] ? (c.host && c.mode==='online' ? '<button class="secondary" '+mv({t:'ready', p:me, all:1})+' data-force>'+all+'</button>' : '') : '<button '+mv({t:'ready', p:me})+'>'+yes+'</button>')+'</div><div class="kit-msg kit-dim">'+k+' of '+a.length+' ready</div>';
    }
    function nightDraw(c, v){
      var me = c.viewer, head = sky('', '🌙', 'Night '+v.day, v.quiet ? '<p>The first night is quiet: nobody dies.</p>' : '');
      if(me<0 || !v.alive[me]) return head+(me>=0 ? '<div class="kit-msg">You are out, so you can see every role. Don’t tell!</div>'+everyone(c, v) : '<div class="kit-msg">Everybody is asleep… or not.</div>');
      var r = v.role[me], h = head+card(r), pals = K.range(c.n).filter(function(p){ return p!==me && R.BAD[v.role[p]] && v.alive[p]; });
      if(R.EVIL[r] && pals.length) h += '<div class="kit-msg">'+(r==='snitch' ? o.say.boss : o.say.pals)+' '+pals.map(function(p){ return nm(c, p); }).join(', ')+'</div>';
      var q = v.pick[me], who = q>=0 ? nm(c, q) : '';
      if(v.step[me]===2) return h+notes(c, v)+'<div class="kit-msg kit-dim">You are asleep. '+R.living(v).filter(function(p){ return v.step[p]===2; }).length+' of '+R.living(v).length+' ready</div>';
      if(v.step[me]===1){
        var last = v.seen.filter(function(x){ return x.p===me; }).pop(), a = '', cl = '';
        if(r==='cop'){ a = last.r==='yes' ? '🔪 '+who+' is a killer!' : '🕊️ '+who+' doesn’t look like a killer.'; cl = last.r==='yes' ? 'bad' : 'good'; }
        else if(r==='seer'){ a = o.roles[last.r].i+' '+who+' is: '+R.NAME[last.r]; cl = R.BAD[last.r] ? 'bad' : 'good'; }
        else if(R.BAD[r]) a = '🎯 Tonight’s target: '+who; else if(r==='doc') a = '🩺 You watch over: '+who;
        else if(r==='witch') a = q<0 ? 'You keep your bottles.' : v.act[me]==='save' ? '🧪 The healing potion guards: '+who : '☠️ The poison is for: '+who;
        else a = '🤔 You suspect: '+who;
        return h+'<div class="nt-ans '+cl+'">'+a+'</div><div class="btns"><button '+mv({t:'ok', p:me})+'>Done, back to sleep</button></div>'+notes(c, v);
      }
      if(!v.can) return h+'<div class="btns"><button '+mv({t:'ok', p:me})+'>Got it, back to sleep</button></div>';
      var pick = function(x){ return {t:'pick', p:me, q:x}; };
      if(R.BAD[r]){ pals.forEach(function(p){ if(v.pick[p]>=0) h += '<div class="kit-msg">'+nm(c, p)+' chose: '+nm(c, v.pick[p])+'</div>'; }); return h+'<div class="kit-msg">'+o.say.kill+'</div>'+grid(c, v.to, pick); }
      if(r==='cop') return h+'<div class="kit-msg">Whom do you check tonight?</div>'+grid(c, v.to, pick)+notes(c, v);
      if(r==='seer') return h+'<div class="kit-msg">Whose role do you want to see?</div>'+grid(c, v.to, pick)+notes(c, v);
      if(r==='doc') return h+'<div class="kit-msg">Whom do you save tonight?</div>'+grid(c, v.to, pick)+(v.guard[me]>=0 && v.alive[v.guard[me]] ? '<div class="kit-msg kit-dim">Last night it was: '+nm(c, v.guard[me])+'. Not the same person twice in a row.</div>' : '');
      if(r==='witch'){ var b = v.pot[me]; if(bottle && !b[bottle==='save'?'s':'k']) bottle = '';
        return h+'<div class="kit-msg">Open a bottle tonight?</div><div class="pk">'+(b.s ? '<button class="'+(bottle==='save'?'sel':'')+'" style="--c:#5CE0A0" data-ui="bottle" data-b="save">🧪 Healing potion</button>' : '')+(b.k ? '<button class="'+(bottle==='kill'?'sel':'')+'" style="--c:#C58BFF" data-ui="bottle" data-b="kill">☠️ Poison</button>' : '')+'<button class="no" '+mv({t:'pick', p:me, q:-1, a:''})+'>Not tonight</button></div>'+
          (bottle ? '<div class="kit-msg">'+(bottle==='save' ? 'Whom do you guard?' : 'Who gets the poison?')+'</div>'+grid(c, bottle==='save' ? R.living(v) : v.to, function(x){ return {t:'pick', p:me, q:x, a:bottle}; }) : ''); }
      return h+'<div class="kit-msg">Whom do you suspect?</div>'+grid(c, v.to, pick);
    }
    function draw(c){
      var v = c.view, me = c.viewer, a = R.living(v), mine = me>=0 && !c.over && v.ph!=='night' ? '<details class="kit-dim" style="margin-top:14px"><summary>Your secret role</summary>'+card(v.role[me])+notes(c, v)+'</details>' : '';
      if(c.over) return sky('dayl', o.icon, 'Game over', '<p>'+esc(c.over.text)+'</p>')+everyone(c, v);
      if(v.ph==='night') return nightDraw(c, v);
      if(v.ph==='shot') return sky('duskl', '🏹', nm(c, v.hunt)+' was the hunter', '<p>One last shot before the end. Who goes too?</p>')+(c.act===v.hunt || c.table ? grid(c, a, function(q){ return {t:'shoot', p:v.hunt, q:q}; }) : '<div class="kit-msg kit-dim">Waiting for '+nm(c, v.hunt)+'.</div>');
      if(v.ph==='day'){
        var d = v.last.map(function(x){ return x.p; });
        return sky('dayl', '🌅', 'Morning '+v.day, '<p>'+(d.length ? 'They did not wake up:' : 'Everybody is alive!')+'</p>'+gone(c, v, d)+(v.talk>=0 ? '<p>👂 The whole town is whispering about <b>'+nm(c, v.talk)+'</b>.</p>' : ''))+
          '<div class="kit-msg">Talk it over. Who is lying?</div>'+ready(c, v, 'Ready to vote', 'Start the vote')+mine;
      }
      if(v.ph==='vote'){
        var h = sky('duskl', '⚖️', 'Who has to go?', '<p>The most votes decide. A tie sends nobody away.</p>');
        if(c.table) return h+'<div class="kit-msg">Count to three and point at somebody. Then tap whoever got the most.</div>'+grid(c, a, function(q){ return {t:'hands', p:c.act, q:q}; }, 'Nobody');
        var shown = v.open ? a.filter(function(p){ return v.votes[p]!==-2; }) : [], rows = shown.length ? votes(c, v, shown) : '';
        if(me>=0 && v.alive[me] && v.votes[me]===-2) return h+grid(c, a.filter(function(q){ return q!==me; }), function(q){ return {t:'vote', p:me, q:q}; }, 'Nobody')+rows+mine;
        return h+'<div class="kit-msg kit-dim">'+a.filter(function(p){ return v.votes[p]!==-2; }).length+' of '+a.length+' voted</div>'+rows+mine;
      }
      var out = v.out, vt = K.range(c.n).filter(function(p){ return v.votes[p]!==-2; }), l = v.last.map(function(x){ return x.p; });
      return sky('duskl', out>=0 ? '🚪' : '🤷', out>=0 ? nm(c, out)+' is sent away' : 'Nobody is sent away', gone(c, v, l))+(vt.length ? votes(c, v, vt) : '')+ready(c, v, 'Go to sleep', 'Night falls')+mine;
    }
    function votes(c, v, list){ return '<div class="nt-list">'+list.map(function(p){ var q = v.votes[p]; return '<div style="--c:'+c.colors[p]+'"><b>'+nm(c, p)+'</b><span>👉 '+(q>=0 ? nm(c, q) : 'Nobody')+'</span></div>'; }).join('')+'</div>'; }

    T = SG.kit({
      R:R, title:o.title, tagline:o.tagline, icon:o.icon, rooms:o.rooms, how:o.how, colors:o.colors, defaultCount:7, defaultBot:null, together:'The whole town', botNames:o.botNames,
      options:[{key:'extra', label:'Roles', values:['all', 'few'], labels:o.extraLabels, def:'all'}, {key:'vote', label:'Voting', values:['secret', 'open'], labels:['Secret', 'Show of hands'], def:'secret'}, {key:'first', label:'First night', values:['quiet', 'deadly'], labels:['Nobody dies', 'Deadly'], def:'quiet'}, {key:'show', label:'Roles of the dead', values:['yes', 'no'], labels:['Shown', 'Kept secret'], def:'yes'}],
      shared:function(g){ return g.ph==='day' || g.ph==='dusk' || g.ph==='shot' || (g.ph==='vote' && g.open); },
      draw:draw, isOut:function(c, i){ return !c.g.alive[i]; },
      status:function(c, i){ var v = c.view; if(!v.alive[i]) return '☠️ '+(v.role[i] ? R.NAME[v.role[i]] : 'out'); if(c.over) return R.NAME[v.role[i]]; if(v.ph==='night') return v.step[i]===2 ? '😴' : '…'; if(v.ph==='vote') return v.votes[i]===-2 ? '…' : 'voted'; return v.ready[i] ? 'ready' : 'alive'; },
      instr:function(c){ var v = c.view, me = c.viewer; if(me>=0 && !v.alive[me] && v.ph!=='shot') return 'You are out. Watch, and don’t give anything away.'; return ({night:'Only you can see your role.', day:'Talk, accuse, defend yourself.', vote:'Vote.', dusk:'Look at the votes.', shot:'The hunter aims.'})[v.ph]; },
      result:function(c){ return '<p style="margin:0 0 8px">'+esc(c.over.text)+'</p>'+everyone(c, c.view); },
      botWait:function(c){ var v = c.view; return {key:(c.room.gamesPlayed||0)+v.ph+v.day, ms:v.ph==='day' ? 4000 : v.ph==='dusk' ? 4500 : v.ph==='shot' ? 1500 : 900}; },
      ui:{ bottle:function(el){ bottle = bottle===el.dataset.b ? '' : el.dataset.b; return true; } },
      newGame:function(){ bottle = ''; },
      event:function(ev){ T.sound(ev.t==='night' ? 'drum' : ev.t==='dawn' ? (ev.n ? 'gasp' : 'good') : ev.t==='out' || ev.t==='shoot' ? 'slam' : ev.t==='vote' ? 'reveal' : 'flip'); }
    });
    return T;
  };
})();
