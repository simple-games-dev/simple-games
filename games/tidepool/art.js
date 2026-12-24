/* Tidepool — drawings of the six creatures. window.TideArt[kind] is SVG markup in a 100×100 box. */
(function(root){
  var P = function(d, a){ return '<path d="'+d+'" '+(a||'')+'/>'; };
  var line = function(c, w){ return 'fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'; };
  var eye = function(x, y, r){ return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#fff"/><circle cx="'+x+'" cy="'+y+'" r="'+(r*.52)+'" fill="#10182E"/>'; };

  // an open shell with the pearl in it
  var fan = function(up){ var s = ''; [-32,-17,0,17,32].forEach(function(x){ s += P('M50 '+(up?50:58)+' L'+(50+x)+' '+(up ? 16+Math.abs(x)*.42 : 86-Math.abs(x)*.28), line(up?'#C98BC4':'#B06AAE', 2.6)); }); return s; };
  var pearl =
    P('M12 46 C10 20 34 9 50 9 C66 9 90 20 88 46 C76 54 24 54 12 46Z', 'fill="#F0BFE4"') + fan(true) +
    P('M10 58 C22 50 78 50 90 58 C88 80 68 91 50 91 C32 91 12 80 10 58Z', 'fill="#D993CF"') + fan(false) +
    P('M12 53 C26 44 74 44 88 53 C74 64 26 64 12 53Z', 'fill="#5B2A62"') +
    '<circle cx="50" cy="48" r="15" fill="#FFF6E9"/><circle cx="54" cy="52" r="11" fill="#F3DDE6" opacity=".75"/><circle cx="45" cy="42" r="4.6" fill="#fff"/>';

  var claw = function(flip){ return '<g'+(flip?' transform="translate(100 0) scale(-1 1)"':'')+'>' +
    P('M28 50 C18 46 15 38 18 32', line('#E8503A', 7)) + P('M18 36 C5 32 3 16 14 9 C14 17 17 20 20 22 C22 17 26 14 31 14 C34 26 29 36 18 36Z', 'fill="#FF7A5C"') +
    P('M27 62 L11 60 L6 68 M29 69 L14 71 L10 80 M34 75 L22 82 L20 90', line('#E8503A', 5)) + '</g>'; };
  var crab = claw(false) + claw(true) +
    P('M40 44 L38 32 M60 44 L62 32', line('#E8503A', 4)) + eye(38, 29, 6) + eye(62, 29, 6) +
    P('M20 60 C20 44 36 40 50 40 C64 40 80 44 80 60 C80 76 64 83 50 83 C36 83 20 76 20 60Z', 'fill="#FF7A5C"') +
    P('M29 54 C35 47 44 46 50 46', line('#FFC0AC', 4)) + P('M41 68 C46 73 54 73 59 68', line('#9C2B1C', 3.6));

  var shrimp =
    P('M70 26 C88 12 94 22 95 34 M68 24 C78 5 90 5 97 12', line('#FFC9A0', 2.8)) +
    P('M40 66 L33 78 M50 70 L47 83 M60 68 L62 80 M68 60 L75 70', line('#FFB27A', 4)) +
    P('M76 30 C66 14 36 14 24 32 C12 50 20 74 40 80 C32 66 36 54 46 50 C58 56 78 52 82 40 C83 36 80 32 76 30Z', 'fill="#FFA05A"') +
    P('M58 19 C54 30 54 40 58 53 M43 20 C42 32 43 42 48 50 M28 28 C32 38 37 46 44 51 M20 43 C27 48 33 54 38 58 M21 60 C27 61 32 62 36 64', line('#E0702E', 3)) +
    P('M38 76 C30 78 24 88 28 94 C35 92 38 90 41 86 C46 92 54 91 58 88 C54 80 46 76 38 76Z', 'fill="#FFC48E"') + eye(71, 33, 5.4);

  var eel =
    P('M85 24 C62 6 40 20 52 40 C64 60 38 66 24 54 C6 40 6 76 28 84 C48 92 66 88 88 80', line('#2FB98A', 19)) +
    P('M85 24 C62 6 40 20 52 40 C64 60 38 66 24 54 C6 40 6 76 28 84 C48 92 66 88 88 80', line('#7FF0C4', 5.5)+' stroke-dasharray="1 12"') +
    P('M88 80 L97 71 L95 88Z', 'fill="#2FB98A"') + '<ellipse cx="81" cy="25" rx="14.5" ry="12" fill="#3FD9A0"/>' + eye(82, 21, 5) + P('M83 32 C88 33 92 31 94 28', line('#0E5B43', 3));

  var seahorse =
    P('M36 40 C24 40 20 52 27 62 L38 58Z', 'fill="#FFE08A"') + P('M27 47 L38 49 M25 55 L37 55', line('#D79A1E', 2.4)) +
    P('M54 34 C40 42 42 56 50 64 C58 74 52 88 42 86 C33 84 36 73 43 76', line('#F5B342', 13)) +
    P('M54 33 C40 42 42 56 50 64', line('#FFD678', 19)) + P('M43 47 L58 44 M43 55 L60 54 M47 63 L62 62', line('#D79A1E', 2.8)) +
    P('M46 14 L52 5 L56 12 L63 5 L65 16 Z', 'fill="#F5B342"') +
    '<circle cx="56" cy="24" r="14" fill="#FFD678"/>' + P('M66 26 L84 32', line('#FFD678', 9)) + P('M82 27 L82 37', line('#F5B342', 5)) + eye(59, 21, 5.2);

  var spikes = ''; for(var i=0;i<18;i++){ var a = i*Math.PI/9, l = i%2 ? 37 : 45; spikes += 'M50 50 L'+(50+Math.cos(a)*l).toFixed(1)+' '+(50+Math.sin(a)*l).toFixed(1)+' '; }
  var urchin = P(spikes, line('#A58BFF', 5)) + P(spikes, line('#E0D6FF', 1.6)) +
    '<circle cx="50" cy="50" r="24" fill="#6D55D8"/><circle cx="43" cy="41" r="7" fill="#9C88F2"/>' + eye(43, 51, 5) + eye(58, 51, 5) + P('M46 61 C49 64 53 64 56 61', line('#2B1D6B', 3));

  root.TideArt = {pearl:pearl, crab:crab, shrimp:shrimp, eel:eel, seahorse:seahorse, urchin:urchin};
})(this);
