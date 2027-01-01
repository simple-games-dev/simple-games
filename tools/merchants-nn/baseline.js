/* The hand-written Gem Merchants computer player (Easy / Normal / Hard), ported line for line from
   botAnalyse / botChoose / botDiscardColour in games/merchants/index.html so it can play headless in Node
   against games/merchants/logic.js. It is the opponent and the yardstick for the learned player.
   If you change the bot in index.html, change it here too. */
const R = require('../../games/merchants/logic.js');
const {GEMS, CARDS, NOBLES, WIN_POINTS, MAX_TOKENS, MAX_RESERVED, bonusesOf, pointsOf, tokTotal, payment} = R;

const BW = {distExp:1.95, pv:5.4, pvEnd:14, base:2.42, early:2.2, use:0.35, nobleW:4.0, buy:30.0, take:6, over:2.0, dbl:1.7, reserve:2.5, gold:3.5, resCard:0.22, resPen:1.5,
            noiseN:1.4, noiseH:0.4, slipN:0.3, slipH:0, focusK:0, denyBuy:3, denyRes:0.4, denyResN:0.2};

function visible(state, h){
  const ids = [];
  ['m1','m2','m3'].forEach(k=> state.market[k].forEach((id,idx)=>{ if(id>=0) ids.push({id, src:{kind:'market', lvl:+k[1], idx}}); }));
  h.res.forEach(id=> ids.push({id, src:{kind:'res', id}, mine:true}));
  return ids;
}
function analyse(state, seat, level, W){
  const h = state.hands[seat], b = bonusesOf(h);
  const opps = state.hands.map((x,i)=>i).filter(i=>i!==seat);
  const topOpp = Math.max(0, ...opps.map(i=>pointsOf(state.hands[i])));
  const endgame = state.finalRound || topOpp>=11 || pointsOf(h)>=11;
  const nobleNeed = {w:0,u:0,g:0,r:0,k:0};
  if(level!=='easy') state.nobles.forEach(n=>{
    const req = NOBLES[n];
    const missing = GEMS.reduce((a,c)=> a+Math.max(0,(req[c]||0)-b[c]), 0);
    if(missing<=6) GEMS.forEach(c=>{ if((req[c]||0)>b[c]) nobleNeed[c] += 1/Math.max(1,missing); });
  });
  const vis = visible(state, h);
  function cardValue(id){
    const c = CARDS[id];
    if(level==='easy') return c.pv*8 + 3;
    let use = 0;
    vis.forEach(o=>{ if(o.id!==id){ const need = Math.max(0, CARDS[o.id].cost[c.bonus]-b[c.bonus]); if(need>0) use += Math.min(need,3)*W.use; } });
    const early = Math.max(0, 1.6 - h.cards.length*0.12);
    return c.pv*(endgame?W.pvEnd:W.pv) + W.base + early*W.early + use + (nobleNeed[c.bonus]||0)*W.nobleW;
  }
  const need = {w:0,u:0,g:0,r:0,k:0};
  const goals = [];
  vis.forEach(o=>{
    const c = CARDS[o.id];
    let dist = 0; const miss = {};
    GEMS.forEach(g=>{ miss[g] = Math.max(0, c.cost[g]-b[g]-h.tok[g]); dist += miss[g]; });
    dist = Math.max(0, dist - h.tok.y);
    if(dist<=0) return;
    goals.push({miss, weight: cardValue(o.id) / Math.pow(dist+1, W.distExp) * (o.mine?1.3:1)});
  });
  if(level==='hard' && W.focusK>0) goals.sort((x,y)=>y.weight-x.weight).length = Math.min(goals.length, W.focusK);
  goals.forEach(gl=> GEMS.forEach(g=>{ need[g] += gl.weight*gl.miss[g]; }));
  return {h, b, opps, topOpp, endgame, need, vis, cardValue};
}
const canAfford = (state, i, id)=> !!payment(state.hands[i], CARDS[id]);
const toMove = src=> src.kind==='res' ? {t:'buy', res:src.id} : {t:'buy', lvl:src.lvl, idx:src.idx};

function choose(state, seat, level, W){
  W = W || BW;
  const A = analyse(state, seat, level, W), h = A.h, tot = tokTotal(h.tok);
  const noise = level==='easy' ? 8 : level==='hard' ? W.noiseH : W.noiseN;
  const moves = [];
  const hard = level==='hard', easy = level==='easy';
  A.vis.forEach(o=>{
    const card = CARDS[o.id], p = payment(h, card);
    if(!p) return;
    const paid = GEMS.reduce((a,c)=>a+p.pay[c],0);
    let sc = W.buy + A.cardValue(o.id) - 0.35*paid - 1.2*p.gold;
    if(pointsOf(h)+card.pv >= WIN_POINTS) sc += 500;
    if(hard && A.opps.some(i=>canAfford(state,i,o.id)) && !o.mine) sc += W.denyBuy;
    moves.push({sc, m:toMove(o.src)});
  });
  const avail = GEMS.filter(c=>state.bank[c]>0), k = Math.min(3, avail.length);
  const over = n=> Math.max(0, tot+n-MAX_TOKENS);
  if(k>0){
    const combos = [];
    const rec = (start, cur)=>{ if(cur.length===k){ combos.push(cur.slice()); return; } for(let i=start;i<avail.length;i++){ cur.push(avail[i]); rec(i+1, cur); cur.pop(); } };
    rec(0, []);
    combos.forEach(cs=>{ moves.push({sc: W.take + cs.reduce((a,c)=>a+A.need[c],0) - W.over*over(cs.length), m:{t:'take', gems:cs}}); });
    avail.forEach(c=>{
      if(state.bank[c]>=4){
        const want = A.need[c];
        moves.push({sc: W.take + want*W.dbl - W.over*over(2) - (want<1?4:0), m:{t:'take', gems:[c,c]}});
      }
    });
  }
  if(h.res.length<MAX_RESERVED){
    const gold = state.bank.y>0 ? W.gold - (over(1)>0?W.over:0) : 0;
    ['m1','m2','m3'].forEach(key=> state.market[key].forEach((id,idx)=>{
      if(id<0) return;
      const v = A.cardValue(id);
      let sc = W.reserve + gold + v*W.resCard - W.resPen*h.res.length - (easy?4:0);
      if(!easy && A.opps.some(i=>canAfford(state,i,id))) sc += v*(hard?W.denyRes:W.denyResN);
      moves.push({sc, m:{t:'reserve', lvl:+key[1], idx}});
    }));
  }
  if(!moves.length) return {t:'pass'};
  moves.forEach(m=>{ m.sc += Math.random()*noise; });
  if(easy && Math.random()<0.12) return moves[Math.floor(Math.random()*moves.length)].m;
  moves.sort((a,b)=>b.sc-a.sc);
  const slip = hard ? W.slipH : W.slipN;
  if(slip>0 && moves.length>1 && Math.random()<slip) return moves[1 + Math.floor(Math.random()*Math.min(2, moves.length-1))].m;
  return moves[0].m;
}
function discardColour(state, seat, level, W){
  const A = analyse(state, seat, level, W || BW), h = A.h;
  let best = null, bestSc = Infinity;
  GEMS.concat(['y']).forEach(c=>{
    if(h.tok[c]<=0) return;
    const sc = (c==='y' ? 100 : (A.need[c]||0)*5) - h.tok[c]*0.6;
    if(sc<bestSc){ bestSc = sc; best = c; }
  });
  return best;
}
// one decision for whoever must act (main move, a gem to return, or a noble)
function move(state, level, W){
  const seat = state.turnIndex;
  if(state.pending) return state.pending.kind==='discard' ? {t:'discard', c:discardColour(state, seat, level, W)} : {t:'noble', n:state.pending.options[0]};
  return choose(state, seat, level, W);
}
module.exports = {BW, choose, discardColour, move};
