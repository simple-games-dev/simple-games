/* sg-words.js — things to draw, by category (Odd Doodler, Doodle Chain). SGWords.cats = [{n:category, w:[words]}], SGWords.all = every word,
   SGWords.el = {English: Greek} for every word and category. */
(function(root){
  var t = {
    'Animals':'elephant,giraffe,penguin,octopus,snail,kangaroo,crocodile,butterfly,hedgehog,shark,owl,camel,turtle,flamingo,spider,squirrel,whale,rooster,bat,crab',
    'Food':'pizza,ice cream,hamburger,watermelon,sushi,pancakes,carrot,popcorn,birthday cake,banana,spaghetti,croissant,cheese,pineapple,fried egg,taco,lollipop,grapes,doughnut,soup',
    'At home':'lamp,armchair,washing machine,toothbrush,teapot,mirror,stairs,vacuum cleaner,bathtub,alarm clock,bunk bed,fridge,candle,bookshelf,toaster,key,scissors,umbrella,broom,television',
    'Places':'castle,beach,airport,volcano,desert island,farm,hospital,library,swimming pool,lighthouse,circus,supermarket,campsite,museum,cinema,waterfall,playground,church,igloo,windmill',
    'Jobs':'firefighter,dentist,astronaut,chef,pirate,magician,painter,police officer,farmer,hairdresser,photographer,teacher,clown,diver,king,plumber,postman,ballerina,waiter,detective',
    'Transport':'helicopter,submarine,bicycle,hot air balloon,rocket,tractor,sailing boat,skateboard,tram,ambulance,canoe,motorbike,cable car,train,roller skates,taxi,sledge,jet ski,truck,parachute',
    'Sports and hobbies':'football,tennis,fishing,skiing,chess,surfing,bowling,yoga,boxing,archery,gardening,karaoke,golf,climbing,basketball,knitting,juggling,horse riding,table tennis,camping',
    'Nature':'rainbow,cactus,mushroom,thunderstorm,snowflake,palm tree,sunflower,full moon,mountain,campfire,tornado,river,autumn leaf,cloud,shell,iceberg,shooting star,cave,bird nest,wave',
    'Clothes':'sunglasses,scarf,wedding dress,sandals,bow tie,cowboy hat,gloves,pyjamas,high heels,backpack,swimsuit,belt,socks,crown,raincoat,necklace,tie,beanie,boots,wristwatch',
    'Fantasy':'dragon,unicorn,ghost,mermaid,vampire,robot,alien,wizard,zombie,fairy,treasure chest,magic lamp,werewolf,flying carpet,giant,crystal ball,time machine,mummy,superhero,snowman',
    'Music and party':'guitar,piano,drums,balloon,trumpet,microphone,fireworks,violin,disco ball,present,mask,headphones,piñata,saxophone,confetti,harp,dancing,radio,candles,accordion'
  }, c = Object.keys(t).map(function(n){ return {n:n, w:t[n].split(',')}; });
  // the same words in Greek, in the same order (written by hand)
  var g = {
    'Ζώα':'ελέφαντας,καμηλοπάρδαλη,πιγκουίνος,χταπόδι,σαλιγκάρι,καγκουρό,κροκόδειλος,πεταλούδα,σκαντζόχοιρος,καρχαρίας,κουκουβάγια,καμήλα,χελώνα,φλαμίνγκο,αράχνη,σκίουρος,φάλαινα,κόκορας,νυχτερίδα,κάβουρας',
    'Φαγητό':'πίτσα,παγωτό,χάμπουργκερ,καρπούζι,σούσι,τηγανίτες,καρότο,ποπκόρν,τούρτα γενεθλίων,μπανάνα,μακαρόνια,κρουασάν,τυρί,ανανάς,τηγανητό αυγό,τάκο,γλειφιτζούρι,σταφύλια,ντόνατ,σούπα',
    'Στο σπίτι':'λάμπα,πολυθρόνα,πλυντήριο,οδοντόβουρτσα,τσαγιέρα,καθρέφτης,σκάλα,ηλεκτρική σκούπα,μπανιέρα,ξυπνητήρι,κουκέτα,ψυγείο,κερί,βιβλιοθήκη,τοστιέρα,κλειδί,ψαλίδι,ομπρέλα,σκούπα,τηλεόραση',
    'Μέρη':'κάστρο,παραλία,αεροδρόμιο,ηφαίστειο,έρημο νησί,φάρμα,νοσοκομείο,δημόσια βιβλιοθήκη,πισίνα,φάρος,τσίρκο,σούπερ μάρκετ,κατασκήνωση,μουσείο,σινεμά,καταρράκτης,παιδική χαρά,εκκλησία,ιγκλού,ανεμόμυλος',
    'Επαγγέλματα':'πυροσβέστης,οδοντίατρος,αστροναύτης,σεφ,πειρατής,μάγος της σκηνής,ζωγράφος,αστυνομικός,αγρότης,κομμωτής,φωτογράφος,δάσκαλος,κλόουν,δύτης,βασιλιάς,υδραυλικός,ταχυδρόμος,μπαλαρίνα,σερβιτόρος,ντετέκτιβ',
    'Μέσα μεταφοράς':'ελικόπτερο,υποβρύχιο,ποδήλατο,αερόστατο,πύραυλος,τρακτέρ,ιστιοφόρο,σκέιτμπορντ,τραμ,ασθενοφόρο,κανό,μηχανή,τελεφερίκ,τρένο,πατίνια,ταξί,έλκηθρο,τζετ σκι,φορτηγό,αλεξίπτωτο',
    'Αθλήματα και χόμπι':'ποδόσφαιρο,τένις,ψάρεμα,σκι,σκάκι,σέρφινγκ,μπόουλινγκ,γιόγκα,πυγμαχία,τοξοβολία,κηπουρική,καραόκε,γκολφ,αναρρίχηση,μπάσκετ,πλέξιμο,ζογκλερικά,ιππασία,πινγκ πονγκ,κάμπινγκ',
    'Φύση':'ουράνιο τόξο,κάκτος,μανιτάρι,καταιγίδα,νιφάδα χιονιού,φοίνικας,ηλιοτρόπιο,πανσέληνος,βουνό,φωτιά κατασκήνωσης,ανεμοστρόβιλος,ποτάμι,φθινοπωρινό φύλλο,σύννεφο,κοχύλι,παγόβουνο,πεφταστέρι,σπηλιά,φωλιά πουλιού,κύμα',
    'Ρούχα':'γυαλιά ηλίου,κασκόλ,νυφικό,σανδάλια,παπιγιόν,καουμπόικο καπέλο,γάντια,πιτζάμες,ψηλοτάκουνα,σακίδιο,μαγιό,ζώνη,κάλτσες,κορόνα,αδιάβροχο,κολιέ,γραβάτα,σκούφος,μπότες,ρολόι χειρός',
    'Φαντασία':'δράκος,μονόκερος,φάντασμα,γοργόνα,βρικόλακας,ρομπότ,εξωγήινος,μάγος,ζόμπι,νεράιδα,σεντούκι θησαυρού,μαγικό λυχνάρι,λυκάνθρωπος,ιπτάμενο χαλί,γίγαντας,κρυστάλλινη σφαίρα,μηχανή του χρόνου,μούμια,υπερήρωας,χιονάνθρωπος',
    'Μουσική και πάρτι':'κιθάρα,πιάνο,ντραμς,μπαλόνι,τρομπέτα,μικρόφωνο,πυροτεχνήματα,βιολί,ντισκομπάλα,δώρο,μάσκα,ακουστικά,πινιάτα,σαξόφωνο,κομφετί,άρπα,χορός,ραδιόφωνο,κεριά,ακορντεόν'
  };
  var el = {}; Object.keys(g).forEach(function(n, i){ el[c[i].n] = n; g[n].split(',').forEach(function(w, k){ el[c[i].w[k]] = w; }); });
  var W = {cats:c, el:el, all:[].concat.apply([], c.map(function(x){ return x.w; }))};
  if(typeof module!=='undefined' && module.exports) module.exports = W; else { root.SGWords = W; if(root.SGi18n) root.SGi18n.add(el); }
})(this);
