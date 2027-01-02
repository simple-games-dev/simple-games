/* Loads the settings file, the Firebase SDK and the sign-in gate (and Three.js for 3D games), then sg.js.
   Usage in a game page:  <script src="../../shared/boot.js" data-libs="firebase,three"></script>
   The admin page sets window.SG_PAGE = 'admin' first: only the owner gets past the sign-in gate there.
   The home page uses data-libs="firebase,nogame": the sign-in gate only, without the game helpers.
   Scripts are written synchronously so they run in order before the game's own code. */
(function(){
  var me = document.currentScript;
  var base = me.src.replace(/boot\.js(\?.*)?$/, '');
  var libs = (me.getAttribute('data-libs') || 'firebase').split(',').map(function(s){ return s.trim(); });
  function w(url){ document.write('<script src="' + url + '"><\/script>'); }
  w(base + 'sg-i18n.js');    // English / Greek switch; the Greek tables are only loaded for visitors who picked Greek
  var greek = false; try{ greek = localStorage.getItem('sg_lang')==='el'; }catch(e){}
  if(greek){
    w(base + 'el/common.js');
    var id = (/\/games\/([\w-]+)\//.exec(location.pathname) || [])[1];
    w(base + 'el/' + (window.SG_PAGE || id || 'home') + '.js');
  }
  w(base + 'firebase-config.js');
  if(libs.indexOf('firebase') !== -1){
    w('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
    w('https://www.gstatic.com/firebasejs/10.13.2/firebase-auth-compat.js');
    w('https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore-compat.js');
    w('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-check-compat.js');
    w(base + 'sg-auth.js');   // login + owner approval gate: hides the page until the visitor is approved
  }
  if(libs.indexOf('three') !== -1){
    w('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js');
    w('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js');
  }
  w(base + 'sg-fx.js');      // shared visual effects (background, sparks, turn banners, win card)
  if(libs.indexOf('nogame') !== -1) return;
  w(base + 'sg-cards.js');   // cards and tokens that fly, flip and slam (needs sg-fx.js)
  w(base + 'sg.js');
  w(base + 'sg-room.js');    // room QR code, automatic seating, same-device games that survive a reload
  w(base + 'sg-live.js');
  w(base + 'sg-setup.js');   // the one "New game" screen + who-goes-first rule
})();
