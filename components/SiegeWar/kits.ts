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
// s = the weapon in his picture (arms.ts)
export const CHAMPS={ronin:{t:'101',s:'night_blade'},samurai:{t:'102',s:'red_katana'},kenshi:{t:'103',s:'long_blade'},shogun:{t:'104',s:'crown_tachi'},ashigaru:{t:'105',s:'field_spear'},sohei:{t:'106',s:'naginata'},wokou:{t:'107',s:'sea_cutlass'},bushi:{t:'109',s:'iron_club'},buke:{t:'108',s:'field_cleaver'},warrior:{t:'110',s:'great_cleaver'},yamabushi:{t:'111',s:'soul_staff'}};
// n foes over the wave, how many at once, elites, engines (rams, towers), boss: 1 Warlord, 2 the Colossus, night weather
// twelve rounds, lined up with the Siege badges of the Rebel Economy: rams at 5, twin towers at 8, the great push at 11, the last boss at 12.
// n husks, cap on the field at once, el captains, boss: who comes, one after the other (1 the Warlord, 2 the Colossus), hard: their health and blows
export const WAVES=[{n:34,cap:26,el:0,name:'The first charge'},{n:50,cap:36,el:2,name:'Ladders'},{n:52,cap:38,el:3,ram:1,name:'The ram'},{n:58,cap:42,el:6,name:'The captains'},
 {n:64,cap:44,el:3,storm:1,ram:2,name:'Rams in the storm'},{n:60,cap:44,el:3,boss:[1],name:'The Warlord'},{n:74,cap:48,el:5,tower:1,ram:1,hard:1.1,name:'No quarter'},{n:78,cap:50,el:5,storm:1,tower:2,hard:1.15,name:'The twin towers'},
 {n:72,cap:50,el:4,ram:1,boss:[1],hard:1.2,name:'The Warlord returns'},{n:90,cap:54,el:8,tower:1,ram:1,hard:1.25,name:'Night of the captains'},{n:112,cap:60,el:7,storm:1,tower:2,ram:2,hard:1.3,name:'The great push'},{n:84,cap:52,el:4,storm:1,boss:[1,2],hard:1.2,name:'The last stand'}];
// after the last wave: harder every time, a boss every third
export const endlessWave=k=>({n:90+k*10,cap:56,el:6+Math.floor(k/2),ram:k%2,tower:1+(k%3),storm:k%2===0,boss:k%3===2?[k%2?1:2]:0,name:'Endless '+(k+1),hard:1.45+k*.22});
// g: what it helps. The numbers each one changes are in war.ts (GAIN)
export const COUNCIL=[
 {k:'archers',g:'Wall',n:'More archers',d:'Your soldiers on the wall shoot faster, all by themselves.'},
 {k:'oil',g:'Wall',n:'Boiling oil',d:'The cauldrons are ready again sooner, and the oil burns a wider stretch.'},
 {k:'gate',g:'Gate',n:'Iron gate',d:'Repairs the gate fully and makes it a third stronger. If the gate falls, you lose.'},
 {k:'blade',g:'You',n:'Whetstone',d:'Your sword and bow hurt captains, bosses, rams and towers more.'},
 {k:'siege',g:'Wall',n:'Heavier shots',d:'Everything you launch from the wall lands on a bigger area.'},
 {k:'heart',g:'You',n:'Rice and rest',d:'Heals you fully and gives you a third more health.'},
 {k:'storm',g:'Powers',n:'Storm charm',d:'Your blue bar fills twice as fast, so you can use your powers more often.'},
 {k:'reload',g:'Wall',n:'Fresh crew',d:'Less waiting between your shots from the wall, trebuchets too.'},
 {k:'men',g:'Wall',n:'Fresh soldiers',d:'More soldiers on the wall to shoot and to hold it.'},
 {k:'mend',g:'Gate',n:'Masons',d:'The gate slowly repairs itself, all battle long.'},
 {k:'fire',g:'You',n:'Fire arrows',d:'Your arrows explode where they land and hit everyone around.'},
 {k:'swift',g:'You',n:'Light boots',d:'You run faster, on the wall and below.'},
 {k:'thorn',g:'Wall',n:'Broken ladders',d:'A ladder you push down stays down twice as long.'},
 {k:'leech',g:'You',n:'Battle blood',d:'Every kill on the ground gives you more health back.'},
 {k:'cheap',g:'Powers',n:'Old scrolls',d:'All four powers cost less of your blue bar.'},
 {k:'healer',g:'Helpers',n:'Field healer',d:'Heals all your helpers, and one who fell comes back to fight.'},{k:'oilman',g:'Wall',n:'Oil men',d:'Every cauldron is hot right now, and heats faster from here on.'}];
// power, range, area, speed, out of 10, for the picking screen. Ronin leads
export const STATS={ronin:[10,9,9,8],samurai:[8,7,8,6],kenshi:[6,8,5,10],shogun:[7,7,9,4],ashigaru:[5,8,6,9],sohei:[6,6,8,5],wokou:[7,7,6,8],buke:[7,8,7,6],bushi:[7,6,6,8],warrior:[9,5,10,3],yamabushi:[8,8,7,7]};

// the helpers: up to five of the other champions fight at your side until they fall. hp, dmg against captains and bosses, sp = how fast they swing
export const HELP={ronin:{hp:105,dmg:3,sp:1.2,d:'The strongest blade of all. Cannot be healed'},samurai:{hp:135,dmg:2.2,sp:1,d:'Tough, stands his ground'},kenshi:{hp:80,dmg:2.2,sp:1.5,d:'Very fast, easy to hurt'},shogun:{hp:105,dmg:2,sp:1,d:'Brings 4 more soldiers'},ashigaru:{hp:85,dmg:2,sp:1.35,d:'Quick on his feet'},sohei:{hp:95,dmg:1.7,sp:1,d:'Heals you when you are near'},wokou:{hp:100,dmg:2.4,sp:1.15,d:'Hits hard and often'},buke:{hp:145,dmg:1.8,sp:.95,d:'Very hard to bring down'},bushi:{hp:100,dmg:2.3,sp:1.15,d:'Good at everything'},warrior:{hp:165,dmg:2.8,sp:.8,d:'Slow, huge health and blows'},yamabushi:{hp:105,dmg:2.2,sp:1,d:'Calm and steady'}};
