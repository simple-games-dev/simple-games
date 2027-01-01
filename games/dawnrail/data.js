/* Dawnrail — everything you can meet on the line: cards, crew, shades, passengers, stories.
   Plain data, no rules. A card's text is written from its effects (DawnData.text), so it can never disagree with what it does. */
(function(root){
  // ---- crew ----
  var CREW = {
    s:{n:'Bram', job:'Stoker', c:'#FF7A45', tx:'Gets stronger the hotter the boiler runs.', start:['lamp','lamp','lamp','lamp','pull','pull','pull','shovel','vent']},
    i:{n:'Iva', job:'Signaller', c:'#46D2F0', tx:'Reaches shades on any car and marks them for the others.', start:['lamp','lamp','lamp','pull','pull','pull','long','long','mark']},
    o:{n:'Odu', job:'Tinker', c:'#F5C65B', tx:'Bolts lamps and plates onto the train that work every round.', start:['lamp','lamp','lamp','lamp','pull','pull','pull','bolt','plate']},
    m:{n:'Mari', job:'Cook', c:'#8EE07A', tx:'Cools the others down, feeds them cards and swings a mean pan.', start:['lamp','lamp','lamp','lamp','pull','pull','pull','tea','ladle']}
  };
  /* ---- cards ---- id:[name, crew ('x' = anyone), type, rarity 0 start /1/2/3, heat, target, effects, options]
     type: beam, flare, shut, steam (tricks), gear (things on the train), habit (lasts all fight)
     target: '' none, 'near' a shade on your car, 'foe' any shade, 'car' a car, 'mate' any crew member */
  var C = {
    lamp:['Hand Lamp','x','beam',0,2,'near',{light:7}],
    pull:['Pull the Shutter','x','shut',0,1,'',{shut:5}],
    shovel:['Shovel On','s','beam',0,2,'near',{light:4,perheat:1}],
    vent:['Open a Vent','s','steam',0,0,'',{cool:2,shut:3}],
    long:['Long Beam','i','beam',0,2,'foe',{light:6}],
    mark:['Mark It','i','steam',0,0,'foe',{lit:2}],
    bolt:['Bolt-on Lamp','o','gear',0,2,'',{glamp:4}],
    plate:['Patch Plate','o','gear',0,1,'',{gplate:3}],
    tea:['Strong Tea','m','steam',0,1,'mate',{mcool:2,shut:3}],
    ladle:['Ladle','m','beam',0,1,'near',{light:6}],
    soot:['Soot','x','soot',0,1,'',{},{once:1}],
    // anyone
    elbow:['Elbow','x','beam',1,0,'near',{light:3}],
    brace:['Brace!','x','shut',1,2,'',{shut:10}],
    quick:['Quick Feet','x','steam',1,0,'car',{step:1,shut:2}],
    toss:['Lantern Toss','x','beam',1,1,'foe',{light:5}],
    breath:['Steady Breath','x','steam',1,1,'',{draw:2}],
    kick:['Kick Out','x','beam',1,1,'near',{light:3,shove:1}],
    gun:['Flare Gun','x','beam',2,3,'foe',{light:13,lit:1}],
    doors:['Lock the Doors','x','shut',2,2,'',{shutall:5}],
    spare:['Spare Coal','x','steam',2,1,'',{coal:2},{once:1}],
    focus:['Deep Focus','x','steam',2,0,'',{cool:3},{once:1}],
    grit:['Grit','x','habit',2,2,'',{steady:3}],
    blast:['Short Blast','x','steam',3,1,'',{whistle:1},{once:1}],
    // stoker
    furnace:['Furnace Door','s','flare',1,2,'',{flare:7}],
    poker:['Red Poker','s','beam',1,3,'near',{light:14}],
    stamp:['Stamp Out','s','beam',1,1,'near',{light:4,shut:4}],
    clinker:['Clinker','s','beam',1,0,'near',{light:7,sootme:1}],
    bank:['Bank the Fire','s','shut',1,1,'',{shut:4,next:1}],
    hammer:['Pressure Hammer','s','beam',2,1,'near',{light:2,perheat:2}],
    blow:['Blowdown','s','beam',2,0,'near',{ventlight:3},{once:1}],
    hands:['Hot Hands','s','habit',2,2,'',{roll:2}],
    ash:['Ash Eater','s','habit',2,1,'',{ash:3}],
    feed:['Feed the Beast','s','beam',2,1,'foe',{paycoal:1,light:13}],
    boiler:['Bigger Boiler','s','habit',3,2,'',{limit:2}],
    storm:['Firestorm','s','flare',3,4,'',{flareall:12}],
    glow:['Cherry Red','s','habit',3,2,'',{redflare:6}],
    // signaller
    sema:['Semaphore','i','beam',1,1,'foe',{light:3,times:2}],
    green:['Green Flag','i','steam',1,1,'mate',{mdraw:2}],
    roof:['Roof Run','i','steam',1,0,'car',{step:1,draw:1}],
    spot:['Spotlight','i','beam',1,1,'near',{light:3,lit:2}],
    sweep:['Sweeping Beam','i','flare',1,2,'',{flareall:5}],
    relay:['Relay','i','beam',1,1,'foe',{light:4,draw:1}],
    clear:['All Clear','i','shut',1,1,'',{shutall:3}],
    morse:['Morse Code','i','steam',2,1,'',{litall:1,draw:1}],
    red:['Red Flag','i','steam',2,2,'foe',{daze:1},{once:1}],
    cross:['Crossed Beams','i','beam',2,2,'foe',{light:4,times:3}],
    eyes:['Night Eyes','i','habit',2,1,'',{keen:3}],
    house:['Lighthouse','i','beam',3,4,'foe',{light:28},{once:1}],
    duty:['Double Shift','i','habit',3,3,'',{early:1}],
    // tinker
    rivet:['Rivet Gun','o','beam',1,1,'near',{light:4,pergear:2}],
    trap:['Spring Trap','o','beam',1,1,'near',{light:4,shove:1}],
    weld:['Weld Shut','o','shut',1,2,'',{shut:10}],
    crank:['Crank It','o','steam',1,0,'',{draw:2,sootme:1}],
    storms:['Storm Plates','o','gear',1,2,'',{gplate:4}],
    scrap:['Scrap It','o','steam',1,0,'',{scrap:1,draw:2}],
    over:['Overclock','o','gear',2,1,'',{trig:1}],
    flood:['Floodlamp','o','gear',2,3,'',{glamp:6}],
    crane:['Magnet Crane','o','beam',2,2,'foe',{pull:1,light:9}],
    coil:['Arc Coil','o','flare',2,3,'',{flare:5,times:2}],
    belt:['Tool Belt','o','habit',2,1,'',{belt:1}],
    fan:['Roof Fan','o','gear',3,2,'',{gfan:1}],
    hull:['Patch the Hull','o','steam',3,2,'',{mend:6},{once:1}],
    // cook
    soup:['Hot Soup','m','steam',1,1,'mate',{mdraw:1,mcool:1}],
    pan:['Pan Swing','m','beam',1,2,'near',{light:8,shove:1}],
    pepper:['Pepper Cloud','m','flare',1,2,'',{flare:5,lithere:1}],
    ice:['Iced Water','m','steam',1,0,'mate',{mcool:2}],
    salt:['Salt Line','m','shut',1,1,'',{shutall:3}],
    lunch:['Packed Lunch','m','shut',1,1,'',{shut:3,draw:1}],
    boil:['Boil Over','m','flare',2,2,'',{flare:10}],
    cleave:['Cleaver','m','beam',2,3,'near',{light:16}],
    bread:['Bread Basket','m','steam',2,1,'',{alldraw:1}],
    snack:['Midnight Snack','m','steam',2,0,'',{draw:1,mend:2},{once:1}],
    help:['Second Helping','m','steam',3,2,'mate',{echo:1}],
    warm:['Warm Kitchen','m','habit',3,2,'',{kitchen:1}],
    feast:['Feast','m','habit',2,2,'',{steady:4}]
  };
  var KEYS = ['n','r','tp','rar','h','tg','fx','o'], CARDS = {};
  Object.keys(C).forEach(function(id){ var o = {id:id}; C[id].forEach(function(v, i){ o[KEYS[i]] = v; }); o.o = o.o || {}; CARDS[id] = o; });
  // polishing: stronger numbers; a card without numbers runs cooler
  var UP = {light:1.4, shut:1.5, flare:1.4, flareall:1.4, shutall:1.5, glamp:1.5, gplate:1.5, ventlight:1.34, steady:1.5, mend:1.5, roll:1.5, redflare:1.5, lit:1.5, keen:1.5};
  var memo = {};
  function card(id, pol){
    var k = id+(pol?'+':''); if(memo[k]) return memo[k];
    var b = CARDS[id]; if(!pol) return (memo[k] = b);
    var c = Object.assign({}, b, {fx:Object.assign({}, b.fx), pol:true}), hit = false;
    Object.keys(UP).forEach(function(f){ if(c.fx[f] && !hitOnly(c, f)){ c.fx[f] = Math.max(c.fx[f]+1, Math.round(c.fx[f]*UP[f])); hit = true; } });
    if(!hit){ if(c.h>0) c.h--; else c.fx.draw = (c.fx.draw||0)+1; }
    return (memo[k] = c);
  }
  function hitOnly(){ return false; }
  function pl(n, w){ return n+' '+w+(n===1?'':'s'); }
  function text(c){
    var f = c.fx, t = [], o = c.o; if(c.id==='soot') return 'Play it to sweep it away.';
    if(f.paycoal) t.push('Burn '+f.paycoal+' coal.');
    if(f.pull) t.push('Drag a shade to your car.');
    if(f.ventlight) t.push('Drop your heat to 0. '+f.ventlight+' light for each heat lost.');
    if(f.light) t.push(f.light+' light'+(f.times?' ×'+f.times:'')+(f.perheat?', +'+f.perheat+' per heat':'')+(f.pergear?', +'+f.pergear+' per gear here':'')+(c.tg==='foe'?', any car':'')+'.');
    if(f.flare) t.push(f.flare+' light'+(f.times?' ×'+f.times:'')+' to every shade here.');
    if(f.flareall) t.push(f.flareall+' light to every shade.');
    if(f.shove) t.push('Shove it a car back.');
    if(f.lit) t.push('Mark it '+f.lit+'.'); if(f.lithere) t.push('Mark all here '+f.lithere+'.'); if(f.litall) t.push('Mark every shade '+f.litall+'.');
    if(f.daze) t.push('Daze it.');
    if(f.step) t.push('Go to any car.');
    if(f.shut) t.push(f.shut+' shutters here.'); if(f.shutall) t.push(f.shutall+' shutters on every car.');
    if(f.cool) t.push('Cool '+f.cool+'.'); if(f.mcool) t.push('Cool a crew member '+f.mcool+'.');
    if(f.next) t.push('Your next card is '+f.next+' cooler.');
    if(f.scrap) t.push('Take one gear off this car for 1 coal.');
    if(f.draw) t.push('Draw '+f.draw+'.'); if(f.mdraw) t.push('A crew member draws '+f.mdraw+'.'); if(f.alldraw) t.push('Everyone draws '+f.alldraw+'.');
    if(f.sootme) t.push('Gain a Soot.');
    if(f.coal) t.push('Gain '+f.coal+' coal.'); if(f.mend) t.push('Mend '+f.mend+' hull.'); if(f.whistle) t.push('Charge the whistle '+f.whistle+'.');
    if(f.glamp) t.push('Gear: '+f.glamp+' light to a shade here every round.'); if(f.gplate) t.push('Gear: '+f.gplate+' shutters here every round.'); if(f.gfan) t.push('Gear: crew starting here draw '+f.gfan+' more.');
    if(f.trig) t.push('All gear works once, right now.');
    if(f.echo) t.push('A crew member’s next card works twice.');
    if(f.steady) t.push('Each round: '+f.steady+' shutters on your car.'); if(f.roll) t.push('Your beams give +'+f.roll+' light.'); if(f.keen) t.push('Marks give +'+f.keen+' more light.');
    if(f.ash) t.push('When you sweep Soot: draw 1 and '+f.ash+' light to a shade here.'); if(f.limit) t.push('Your red line moves up by '+f.limit+'.'); if(f.redflare) t.push('When you hit the red line: '+f.redflare+' light to every shade.');
    if(f.early) t.push('Draw '+f.early+' more each round.'); if(f.belt) t.push('All gear is '+f.belt+' stronger.'); if(f.kitchen) t.push('Everyone draws '+f.kitchen+' more each round.');
    if(o.once) t.push('Once a fight.');
    return t.join(' ');
  }
  /* ---- shades ---- hp is for the first land it lives in. acts are done in order, over and over:
     hit n: its car; all n: every car; grow n: hits harder; mist n: soaks light; soot n: dirties the crew here;
     creep: goes to the next car and hits n; call k: brings a shade; snuff n: breaks a gear here and hits; cold n: crew here start n hotter */
  var F = {
    reed:{n:'Reedling', land:0, hp:21, cost:2, acts:['hit 6','hit 6','grow 2']},
    silt:{n:'Siltback', land:0, hp:31, cost:3, acts:['mist 6','hit 9']},
    moth:{n:'Fogmoth', land:0, hp:16, cost:2, acts:['creep 5','creep 5','soot 1']},
    wick:{n:'Wick Thief', land:0, hp:24, cost:3, acts:['snuff 4','hit 7']},
    bell:{n:'The Drowned Bell', land:0, hp:84, cost:0, nest:1, acts:['all 4','grow 2','hit 12']},
    heron:{n:'Old Heron', land:0, hp:185, cost:0, big:1, acts:['hit 13','all 6','call reed','creep 11','grow 2']},
    hare:{n:'Shard Hare', land:1, hp:25, cost:2, acts:['creep 7','hit 8']},
    rime:{n:'Rimewright', land:1, hp:42, cost:3, acts:['cold 2','hit 12','mist 8']},
    hush:{n:'Hushling', land:1, hp:31, cost:3, acts:['grow 3','hit 7','soot 1']},
    chime:{n:'Splinter Chime', land:1, hp:36, cost:3, acts:['all 4','all 4','grow 1']},
    widow:{n:'The Icicle Widow', land:1, hp:96, cost:0, nest:1, acts:['hit 15','cold 2','all 7','mist 10']},
    stag:{n:'The Antlered Pane', land:1, hp:205, cost:0, big:1, acts:['creep 13','all 8','mist 14','call hare','hit 19','grow 3']},
    grub:{n:'Tunnel Grub', land:2, hp:33, cost:2, acts:['hit 11','grow 3']},
    dead:{n:'Dead Lamp', land:2, hp:42, cost:3, acts:['snuff 8','all 6','mist 8']},
    rope:{n:'Rope Walker', land:2, hp:31, cost:2, acts:['creep 9','creep 9','soot 2']},
    cart:{n:'Runaway Cart', land:2, hp:58, cost:4, acts:['mist 10','grow 4','hit 17']},
    points:{n:'The Pointsman', land:2, hp:150, cost:0, nest:1, acts:['call rope','hit 19','all 9','grow 3']},
    night:{n:'The Long Night', land:2, hp:300, cost:0, big:1, acts:['all 9','hit 21','call grub','snuff 15','cold 2','grow 4','creep 19']}
  };
  // ---- passengers: each rides for a number of stops, helps while aboard, and pays coal on getting off ----
  var P = {
    widow:['Lamplighter','Beams give +1 light.',4,4], guard:['Retired Guard','Every car starts a fight with 5 shutters.',4,4], drum:['Drumming Twins','The whistle needs one charge less.',4,3],
    bee:['Beekeeper','At the start of a fight, 4 light to every shade.',4,4], nurse:['Night Nurse','Mend 2 hull after every fight.',5,2], baron:['Coal Baron','+2 coal after every fight.',4,1],
    chess:['Chess Player','Everyone draws 2 more in the first round.',4,4], glass:['Glassblower','The first overheat of each fight does no harm.',4,4], fiddle:['Fiddler','Hitting the red line also gives 4 shutters.',4,4],
    map:['Map Seller','Every track costs 1 coal less.',5,2], clock:['Clockmaker','Shades do 3 less in the first round.',4,4], smug:['Smuggler','Everything in shops costs 1 less.',5,3],
    gard:['Gardener','Gear is 1 stronger.',4,4], box:['Prizefighter','Shoving a shade also gives 5 light.',4,4], star:['Stargazer','Choose from 4 cards after a fight.',4,4],
    sweep:['Chimney Sweep','Soot has no heat and draws a card.',4,4], ghost:['Quiet Passenger','If the hull breaks, holds it together at 12. Then leaves.',6,2], tail:['Seamstress','Halts also mend 5 hull.',5,3],
    kid:['Runaway Kid','Your first step each round has no heat.',4,3], heir:['Lost Heir','Does nothing. Pays very well.',5,12]
  }, PASS = {};
  Object.keys(P).forEach(function(k){ var a = P[k]; PASS[k] = {n:a[0], tx:a[1], stops:a[2], tip:a[3]}; });
  // packs of cards and passengers that open up as you play (the first runs use the simpler ones)
  var LOCK = [
    {c:['boiler','duty','fan','help'], p:['ghost'], n:'Deep pockets'},
    {c:['glow','house','hull','warm'], p:['heir','fiddle'], n:'Night shift'},
    {c:['storm','blast','ash','belt'], p:['box','sweep'], n:'Old friends'}
  ];
  var LANDS = [
    {n:'The Drowned Fields', tx:'The farms went under the night the sun failed. The rails are still dry, mostly.', nest:['bell'], boss:'heron'},
    {n:'The Glass Wood', tx:'Every tree froze in one breath. They ring when the train goes by.', nest:['widow'], boss:'stag'},
    {n:'The Hollow Mountain', tx:'One tunnel, no lamps, and something in it that has been waiting for us.', nest:['points'], boss:'night'}
  ];
  /* ---- stories ---- each choice: [text, outcome text, effects]. effects: coal, hull, soot, polish (random card), card (a good card), pass (a passenger), burn (drops a weak card), fight */
  var S = [
    {t:'A light in the signal box', x:'A lamp is burning in a signal box that closed years ago. The kettle inside is still warm.', o:[['Take the lamp oil','It burns clean. Somebody kept it for a night like this.',{polish:1}],['Leave a tin of coal and a note','Two stops later, a stranger waves at us from the dark.',{coal:-2,pass:1}],['Do not stop','The lamp goes out behind us.',{}]]},
    {t:'The sleeping bridge', x:'The bridge groans under its own weight. We could cross slowly, or fast.', o:[['Slowly, with sandbags','It costs us coal, but the bridge holds.',{coal:-2}],['Full speed','We jump the last gap. Some of the train does too.',{hull:-6,coal:3}]]},
    {t:'A wagon on the siding', x:'An abandoned wagon, still sealed. Something inside is knocking, politely.', o:[['Open it','Crates of good tools, and a great cloud of soot.',{card:1,soot:1}],['Knock back','It knocks twice. We leave quickly and feel better for it.',{hull:3}]]},
    {t:'The choir on the platform', x:'Nine people are singing on an empty platform. None of them casts a shadow.', o:[['Sing along','For a while nobody is afraid. We drop what we no longer need.',{burn:1}],['Ask for the way','They all point in different directions. One of them gets on.',{pass:1,hull:-3}]]},
    {t:'Black snow', x:'Ash falls so thick that the headlamp only lights a wall of it.', o:[['Shovel the roof clear','Hard work. The hull is saved and we are filthy.',{soot:1,hull:4}],['Burn extra coal and push through','We come out the other side blinking.',{coal:-2}],['Wait for it to stop','It does, but something found us first.',{fight:1}]]},
    {t:'The ticket inspector', x:'An inspector comes through the door between two cars. We have not had an inspector since the sun went out.', o:[['Show the tickets','“All in order,” and a small brown envelope.',{coal:4}],['Ask where the tickets go','He writes something on the back of ours. It is good advice.',{polish:1,hull:-2}]]},
    {t:'A garden in a greenhouse', x:'Green leaves against the glass, in a world that has not seen green for a year.', o:[['Rest here an hour','We eat a tomato each and say nothing at all.',{hull:8}],['Trade for the heat lamps','Every one of those lamps will be a beam tonight.',{card:1,coal:-2}]]},
    {t:'Two lines, one train', x:'Another train runs beside us in the dark, same colour, same number. A hand in the window holds up a card.', o:[['Hold up one of ours','When we look down, the card in our hand is a better one.',{polish:1}],['Pull the curtains','The sound fades. So does our last good idea.',{}],['Race it','We win by a length. The boiler will not forgive us.',{coal:5,soot:1}]]},
    {t:'The well', x:'A stone well between the tracks. Warm air rises from it, and a faint orange light.', o:[['Lower a bucket','Coal, still glowing.',{coal:4,hull:-3}],['Drop in something heavy','It never lands. We feel lighter.',{burn:1}]]},
    {t:'The child with the map', x:'A child has drawn the whole line in chalk on the station floor, including the stops we have not reached.', o:[['Study the map','The next part of the night seems less strange.',{polish:1}],['Offer a seat','“Are you going all the way?” Nobody has asked us that before.',{pass:1}]]}
  ];
  var STORY = S.map(function(s, i){ return {id:i, t:s.t, x:s.x, o:s.o.map(function(o){ return {t:o[0], r:o[1], e:o[2]}; })}; });
  var NIGHTS = ['A dark night. The way the line was meant to be run.','Shades have 10% more gloom.','Everyone starts with a Soot.','Shades hit 1 harder.','Less coal after fights.','The hull starts 10 lower.','Nests and guardians have 20% more gloom.','Shades hit 1 harder again, and every halt mends less.'];
  var D = {CREW:CREW, CARDS:CARDS, FOES:F, PASS:PASS, LANDS:LANDS, STORY:STORY, NIGHTS:NIGHTS, LOCK:LOCK, card:card, text:text};
  if(typeof module!=='undefined' && module.exports) module.exports = D; else root.DawnData = D;
})(this);
