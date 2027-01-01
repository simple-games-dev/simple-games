/* Cards for Don't Say It: "word: four forbidden words". */
(function(root){
  var t = `Beach: sand, sea, sun, swim
Pizza: cheese, Italian, slice, oven
Doctor: hospital, sick, medicine, nurse
Umbrella: rain, wet, open, hold
Elephant: trunk, big, grey, Africa
Birthday: cake, candles, party, year
Airport: plane, fly, suitcase, travel
Football: ball, goal, team, kick
Guitar: strings, music, play, rock
Coffee: drink, morning, cup, caffeine
Snowman: winter, cold, carrot, build
Library: books, read, quiet, borrow
Moon: night, sky, sun, astronaut
Bicycle: wheels, ride, pedal, helmet
Teacher: school, class, students, learn
Dentist: teeth, mouth, drill, pain
Pirate: ship, treasure, eye, parrot
Chocolate: sweet, brown, cocoa, bar
Camera: photo, picture, take, lens
Wedding: marry, bride, ring, dress
Spider: web, legs, eight, insect
Toothbrush: teeth, clean, paste, mouth
Volcano: lava, erupt, mountain, hot
Ghost: scary, dead, white, haunted
Mirror: look, reflection, glass, face
Honey: bee, sweet, yellow, sticky
Penguin: bird, ice, black, white
Passport: travel, country, border, photo
Lighthouse: sea, ships, light, tower
Vampire: blood, bite, teeth, night
Sandwich: bread, eat, lunch, ham
Rainbow: colours, rain, sun, sky
Chess: king, board, queen, game
Kitchen: cook, room, food, house
Firefighter: hose, burn, truck, hot
Castle: king, old, tower, knight
Shark: teeth, sea, fin, attack
Glasses: eyes, see, wear, lenses
Ice cream: cold, summer, cone, lick
Alarm clock: wake, morning, ring, time
Robot: machine, metal, human, computer
Lion: king, jungle, mane, cat
Taxi: car, driver, pay, yellow
Banana: yellow, fruit, monkey, peel
Hairdresser: cut, scissors, salon, style
Elevator: up, down, floor, building
Tennis: racket, ball, net, play
Kangaroo: Australia, jump, pouch, animal
Zebra: stripes, black, white, horse
Diamond: ring, expensive, stone, shine
Dream: sleep, night, bed, wish
Magician: trick, rabbit, hat, wand
Cinema: film, screen, popcorn, watch
Winter: cold, snow, season, summer
Potato: chips, fries, vegetable, mash
Shower: water, wash, bathroom, soap
Island: water, sea, land, surrounded
Sleep: bed, night, tired, dream
Tattoo: skin, ink, needle, arm
Judge: court, law, guilty, decide
Cactus: desert, plant, green, spikes
Newspaper: read, news, paper, journalist
Fishing: rod, catch, water, boat
Mosquito: bite, blood, itch, insect
Butterfly: wings, caterpillar, insect, colourful
Lemon: yellow, sour, fruit, juice
Submarine: underwater, boat, sea, dive
Bridge: river, cross, over, road
Karaoke: sing, song, microphone, bar
Marathon: run, long, race, kilometres
Dinosaur: extinct, big, old, reptile
Balloon: air, party, pop, float
Surfing: wave, board, sea, stand
Orchestra: music, conductor, violin, play
Picnic: basket, outside, food, blanket
Traffic light: red, green, stop, car
Detective: crime, solve, clue, police
Pyjamas: sleep, wear, bed, night
Swimming pool: water, blue, dive, swim
Unicorn: horn, horse, magic, animal
Backpack: carry, school, bag, shoulders
Cheese: milk, yellow, mouse, holes
Earthquake: shake, ground, disaster, move
Treasure: gold, map, pirate, chest
Baby: young, cry, small, born
Popcorn: cinema, corn, eat, salty
Garden: flowers, plants, grass, house
Wallet: money, pocket, cards, leather
Secret: tell, know, nobody, whisper
Clown: circus, funny, nose, laugh
Skiing: snow, mountain, winter, down
Astronaut: space, rocket, moon, suit
Homework: school, teacher, after, exercises
Tree: leaves, wood, green, forest
Hot dog: sausage, bread, mustard, eat
Hotel: room, stay, holiday, sleep
Soap: wash, hands, clean, bubbles
Olympics: sport, medal, four, countries
Train: rails, station, travel, ticket
Haircut: scissors, short, long, head
Mermaid: fish, tail, sea, woman
Selfie: photo, phone, yourself, picture
Password: secret, computer, login, type
Jigsaw puzzle: pieces, picture, together, fit
Pancake: flat, flour, syrup, pan
Fireworks: sky, bang, New Year, explode
Tourist: visit, camera, country, holiday
Lottery: win, numbers, money, ticket
Parachute: jump, plane, fall, open
Sunglasses: eyes, summer, dark, wear
Octopus: eight, arms, sea, tentacles
Grandmother: old, mother, family, parent
Museum: art, old, paintings, visit
Bakery: bread, buy, cakes, shop
Battery: energy, charge, phone, power
Snail: slow, shell, slime, garden
Wi-Fi: internet, connect, password, wireless
Monday: week, day, Sunday, work
Thief: steal, police, rob, money
Hiccups: drink, scare, noise, breath
Shadow: light, dark, sun, follow
Campfire: wood, tent, warm, marshmallow
Tongue: mouth, taste, lick, speak
Circus: clown, tent, animals, acrobat
Desert: sand, hot, dry, camel`;
  var C = t.split('\n').map(function(l){ var a = l.split(': '); return {w:a[0].trim(), f:a[1].trim()}; });
  if(typeof module!=='undefined' && module.exports) module.exports = C; else root.DontSayCards = C;
})(this);
