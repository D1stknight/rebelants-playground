// @ts-nocheck
// what each faction launches from the wall. treb = thrown by the trebuchet; the others throw it themselves
export const FACT=['ronin','samurai','kenshi','shogun','ashigaru','sohei','wokou','buke','bushi','warrior','yamabushi'];
export const KITS={
 ronin:{n:'Ronin',c:[4.4,.7,.9],w:'Shadow Step',d:'She lands on the mark herself, cuts down everything around her and is back on the wall before they fall.',r:5.2,rl:1.5,treb:0},
 samurai:{n:'Samurai',c:[4.2,.8,.5],w:'Blade boulder',d:'A boulder that bursts into a ring of blades.',r:4.6,rl:1.5,treb:1},
 kenshi:{n:'Kenshi',c:[1,3.4,1.8],w:'Blade fan',d:'Fast blades that cut straight through the ranks. Hold for more.',r:2.2,rl:.9,treb:0},
 shogun:{n:'Shogun',c:[4,2.4,.7],w:'War standard',d:'Plants a banner. The garrison rains arrows around it.',r:6,rl:2.4,treb:1},
 ashigaru:{n:'Ashigaru',c:[.8,1.7,4.4],w:'Spear volley',d:'Up to seven spears at once.',r:3.4,rl:1,treb:0},
 sohei:{n:'Sohei',c:[3.6,2.6,1],w:'Ward stone',d:'A holy circle that burns the horde and mends the gate.',r:5.5,rl:1.8,treb:0},
 wokou:{n:'Wokou',c:[.8,3,3.2],w:'Grapple hook',d:'Yanks one off its feet and slams it down on the rest.',r:4.2,rl:1.2,treb:0},
 buke:{n:'Buke',c:[1.4,2.2,4],w:'Shield boulder',d:'Hits the horde and mends the gate.',r:4.2,rl:1.5,treb:1},
 bushi:{n:'Bushi',c:[1.4,3.6,1],w:'Trap stakes',d:'Stakes that pin whoever steps on them.',r:3,rl:1.1,treb:0},
 warrior:{n:'Warrior',c:[4.4,1.6,.4],w:'Greatstone',d:'A huge, slow boulder that flattens a wide circle.',r:6.6,rl:2.1,treb:1},
 yamabushi:{n:'Yamabushi',c:[1.2,2,4.6],w:'Storm orb',d:'Lightning that chains through the horde. Hold for a bigger storm.',r:4.4,rl:1.4,treb:0}};
export const CHAMPS={ronin:{t:'101',s:'eclipse_edge'},samurai:{t:'1129',s:'celestial_fang'},kenshi:{t:'262',s:'eclipse_edge'},shogun:{t:'5258',s:'whisper_of_dawn'},ashigaru:{t:'609',s:'whisper_of_dawn'},sohei:{t:'469',s:'celestial_fang'},wokou:{t:'1555',s:'stormbringer_blade'},bushi:{t:'109',s:'whisper_of_dawn'},buke:{t:'108',s:'celestial_fang'},warrior:{t:'110',s:'stormbringer_blade'},yamabushi:{t:'111',s:'stormbringer_blade'}};
// n foes over the wave, how many at once, elites, engines (rams, towers), boss: 1 Warlord, 2 the Colossus, night weather
export const WAVES=[{n:34,cap:26,el:0,name:'The first charge'},{n:50,cap:36,el:2,name:'Ladders'},{n:50,cap:38,el:3,ram:1,name:'The ram'},{n:52,cap:40,el:3,boss:1,name:'The Warlord'},{n:62,cap:44,el:4,storm:1,tower:2,name:'Towers in the storm'},{n:78,cap:52,el:6,ram:1,tower:2,name:'No quarter'},{n:70,cap:50,el:4,storm:1,boss:1,ram:1,name:'The Warlord returns'},{n:70,cap:48,el:4,storm:1,boss:2,tower:1,name:'The Colossus'}];
// after the last wave: harder every time, a boss every third
export const endlessWave=k=>({n:80+k*10,cap:54,el:5+Math.floor(k/2),ram:k%2,tower:1+(k%3),storm:k%2===0,boss:k%3===2?(k%2?1:2):0,name:'Endless '+(k+1),hard:1.1+k*.22});
export const COUNCIL=[
 {k:'archers',n:'More archers',d:'The garrison on the wall shoots almost twice as fast.'},{k:'oil',n:'Boiling oil',d:'The cauldrons heat twice as fast and burn a wider stretch.'},{k:'gate',n:'Iron gate',d:'Repairs the gate fully and makes it a third stronger.'},{k:'blade',n:'Whetstone',d:'Your sword and bow hit half as hard again.'},{k:'siege',n:'Heavier shots',d:'Everything you launch lands a third wider.'},{k:'heart',n:'Rice and rest',d:'Full health, and a third more of it.'},{k:'storm',n:'Storm charm',d:'Your blue bar fills twice as fast.'},{k:'reload',n:'Fresh crew',d:'You reload a third faster on the wall.'},
 {k:'men',n:'Fresh soldiers',d:'More soldiers on the wall, all of them back on their feet.'},{k:'mend',n:'Masons',d:'The gate slowly repairs itself, all battle long.'},{k:'fire',n:'Fire arrows',d:'Your arrows burst where they land.'},{k:'swift',n:'Light boots',d:'You run faster, on the wall and below.'},{k:'thorn',n:'Broken ladders',d:'A ladder you push down stays down twice as long.'},{k:'leech',n:'Battle blood',d:'Every kill on the ground heals you more than twice as much.'},{k:'cheap',n:'Old scrolls',d:'All four powers cost a fifth less.'},{k:'oilman',n:'Oil men',d:'Every cauldron is hot right now, and heats faster from here on.'}];
// power, range, area, speed, out of 10, for the picking screen. Ronin leads
export const STATS={ronin:[10,9,9,8],samurai:[8,7,8,6],kenshi:[6,8,5,10],shogun:[7,7,9,4],ashigaru:[5,8,6,9],sohei:[6,6,8,5],wokou:[7,7,6,8],buke:[7,8,7,6],bushi:[7,6,6,8],warrior:[9,5,10,3],yamabushi:[8,8,7,7]};
