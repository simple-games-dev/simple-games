/* sg-words.js — things to draw, by category (Odd Doodler, Doodle Chain). SGWords.cats = [{n:category, w:[words]}], SGWords.all = every word. */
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
  var W = {cats:c, all:[].concat.apply([], c.map(function(x){ return x.w; }))};
  if(typeof module!=='undefined' && module.exports) module.exports = W; else root.SGWords = W;
})(this);
