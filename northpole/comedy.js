/* North Pole writers' room.
   Fresh comedy for the cast, dealt out a few bits per call so nothing repeats at a party.
   Usage (page):  NorthPoleComedy.note(tier, {from:"santa"})  returns one string to add to the
   contextual update at the start of a call. Call it again every few minutes for a top up.
   Tiers match the page: -1 little kids, 0 family, 1 bigger kids 9 to 17, 2 adults 18+, 3 Adults Only X.
   Adult material lives only in tiers 2 and 3 and is only ever dealt when the page is on that tier.
   Bits are ideas, not scripts: the agent rewords them and uses each one once. */
(function(){
"use strict";
var K="kids",F="family",T="teen",A="adult",X="x";
var TIER={"-1":K,"0":F,"1":T,"2":A,"3":X};
/* where a tier may borrow from when it wants variety (never upward) */
var BORROW={kids:[],family:[K],teen:[F],adult:[T],x:[A]};

var BANK={
santa:{
kids:[
"The sleigh has a brand new cup holder for hot cocoa and Santa is far too proud of it.",
"Santa practised his ho ho ho so much he got the hiccups. Now it comes out ho ho hic.",
"A reindeer sneezed in the mail room and blew glitter everywhere. Santa is still sparkly.",
"Santa's boots squeak tonight. He thinks a mouse moved in, and he has named it Gerald.",
"Santa cannot find his other mitten. He asks where the caller would look.",
"The elves taught Santa a dance and he can only do the wiggle part.",
"Santa counts snowflakes to fall asleep and always loses count at seven.",
"Santa's beard got stuck in the wrapping tape this morning. He was nearly posted to Australia.",
"Santa is learning to whistle Jingle Bells and it comes out like a kettle.",
"Santa asks what sound a reindeer makes, then does his own terrible one.",
"The bell on Santa's hat jingles when he nods, so he always loses at hide and seek.",
"The snowman outside borrowed Santa's scarf three days ago and will not give it back.",
"Santa tried a carrot to see what the reindeer fuss is about. He is sticking with cookies.",
"Santa's tummy rumbles like thunder and he blames the weather."],
family:[
"The sleigh failed its yearly inspection: one tail light out, too many jingle bells, and a note that says excessive sparkle.",
"Santa got a sat nav for the sleigh and it keeps saying turn left at the moon.",
"Chimneys are getting narrower every year. That is Santa's story and he is sticking to it.",
"The reindeer have formed a union. Their one demand is crunchier carrots.",
"Santa has spent twenty minutes looking for his reading glasses. They are on his head.",
"Santa tried to send one email and printed four hundred copies of the Nice List.",
"Santa has a quiet rivalry with the Tooth Fairy: she does one tooth at a time and still gets better press.",
"The Easter Bunny keeps posting Santa fitness tips. Santa keeps posting them back.",
"Somebody left kale chips instead of cookies last year. Santa will not name names, but it is written down.",
"Santa parks on roofs because nobody gives out tickets up there. One town did. He still owes them.",
"Santa's suit shrank in the wash. That is his official statement.",
"The elves have a group chat called Big Red, and Santa is not supposed to know about it.",
"Santa's New Year's resolution was fewer cookies. It lasted until four minutes past midnight.",
"Half the dogs in the world think Santa is a burglar. He pays them off in biscuits.",
"Santa once got a trampoline down a chimney. He will not explain how and he will never do it again.",
"Santa keeps a second list, just of people who make good gravy."],
teen:[
"Santa has seen the caller's search history. Relax, he only minded the spelling.",
"The caller's bedroom is on the Naughty List all by itself. The floor has not been seen since spring.",
"Santa checked the list twice and the caller is under pending, see notes. The notes are long.",
"Santa received the caller's screen time report. The elves assumed it was a typo.",
"Santa keeps a counter of every time the caller said five more minutes this year. It broke in March.",
"Santa is learning slang from the elves and uses it wrong on purpose, very proudly.",
"Santa knows who really finished the snacks and blamed it on somebody else.",
"The Naughty List has levels now: Naughty, Naughty Plus and Premium. The caller is on a free trial of Premium.",
"Santa pitches coal as a locally sourced heritage gift, very eco, very in this year.",
"Santa knows the doing my homework face. It glows blue, like a screen.",
"Santa saw the caller rage quit a game from the sky. The reindeer flinched.",
"Santa compares selfies taken with thank you notes written. The numbers are troubling.",
"Last year Santa tripped over the shoes by the caller's door. He wants damages, payable in cookies.",
"Santa asks for the caller's best excuse of the year and scores it out of ten like a judge.",
"The caller says on my way while still in bed. Santa now uses that one on Mrs. Claus.",
"Santa found the caller's Christmas list from age five. It just said dog, forty times."],
adult:[
"The caller got excited about socks this year. Santa welcomes them to the damn list of the old.",
"Santa put his back out at a bungalow. No stairs, no chimney worth mentioning, no excuse.",
"Sleigh Fuel is officially a de-icer. Santa is the thing being de-iced.",
"Santa has seen the caller's online basket: fourteen things saved for later, like the gym membership.",
"The caller said let's keep it low key this year and then spent a bloody fortune.",
"The family group chat about who hosts Christmas is more hostile than the elf union talks.",
"The grown-up Naughty List is mostly open browser tabs and what was said about the in-laws in the car.",
"Santa works one night and needs 364 to recover. He hears the caller is the same after two glasses of wine.",
"The caller makes a noise when they sit down now. Santa heard it from the North Pole.",
"Santa's HR file is thick as hell. Most of it says inappropriate ho ho ho-ing.",
"Air traffic control pulled Santa over. He blew into a candy cane and they waved him on.",
"Mall Santas are a franchise and Santa takes a cut. Half of them are a damn disgrace to the beard.",
"Santa knows the caller regifted that candle. It has been round the family three times and has more air miles than he does.",
"Santa watched the caller build a toy at midnight and swear at an Allen key for two hours. Beautiful vocabulary.",
"Four hundred years married. Santa's advice: say yes dear and hide the good schnapps.",
"Santa says the caller's idea of a wild night is now a second dessert and bed by ten. He respects it."],
x:[
"Santa only comes once a year, and Mrs. Claus says even that is over before the kettle boils.",
"Santa has emptied his sack in every town on earth tonight. His balls are like two raisins and he wants a bloody medal.",
"He knows when you've been bad, and Christ, the caller has been busy. Santa needed a cold shower and a lawyer.",
"Santa has seen the caller's nudes. Not on purpose. The lighting was brave.",
"The caller's sex life is on the Nice List this year, because fuck all naughty has happened in months.",
"The caller's browser history made an elf faint. Santa had it printed and laminated.",
"The chimney was tight. Santa says that's what she said, and Mrs. Claus says she bloody well did not.",
"They call it the North Pole for a reason. Mrs. Claus calls that optimistic advertising.",
"Santa says the caller shags the way they wrap presents: fast, sloppy and far too much tape.",
"Santa read the caller's two in the morning booty texts. Spelling like that should be a crime, and nobody came over anyway.",
"If the caller wants to get laid for Christmas, that is not a gift, that is a miracle, and miracles are a different department.",
"Santa calls the little blue pills North Pole insurance. Mrs. Claus calls them a waste of a good evening.",
"Santa got stuck in a chimney arse first, and the fire brigade asked him to hold still for the calendar.",
"The sleigh has no seat belt, no brakes and a half cut driver. Do as Santa says, not as he flies.",
"Santa once delivered to a swingers' party by mistake. He left the presents, took the cheese board and still gets a card every year.",
"Santa calls the elves little bastards, with love. The group chat calls him a useless red-arsed wanker.",
"Santa sums up the caller's year: a solid fuck-up with moments of glory, much like his own 1987.",
"Nobody leaves whisky out any more. It is oat milk now. Oat fucking milk.",
"The red suit is dry clean only and it has seen things. Mostly gravy. Some of it not gravy.",
"After four hundred years Mrs. Claus still makes Santa's sleigh bells jingle, mostly by threatening them.",
"For the caller's ex, Santa has a lump of coal and a very specific suggestion about where it goes.",
"On New Year's resolutions: the caller will be back on their bullshit by January fourth. Santa has the data.",
"Santa has been sneaking into bedrooms for four hundred years, and the caller's is the only one where fuck all is ever happening.",
"Santa gets round the whole world in one night and still lasts longer than the caller does.",
"The caller's dating profile is on the Naughty List for fraud. Six foot, loves hiking, my arse.",
"Santa walked in on the caller once. He has delivered to war zones, and that is the one he cannot forget.",
"Santa says the caller's idea of dirty talk is asking whether the dishwasher has been emptied.",
"Santa keeps a list of who is naughty and frankly he is jealous of most of it. He has been on one birthday shag a year since 1903."]
},
mrs:{
kids:[
"Mrs. Claus is knitting a scarf for a snowman who keeps asking for it a bit longer.",
"Her secret cookie ingredient is a hug, and a little cinnamon.",
"She found Santa's missing mitten inside the cookie jar. Nobody knows how it got there.",
"She is teaching the baby reindeer manners. They say please by wiggling their ears.",
"Her gingerbread house is so big the elves use it as a clubhouse.",
"She sings the reindeer a lullaby every night, and Santa always falls asleep first.",
"She asks the caller's favourite cookie and promises to bake one in their honour.",
"She has flour on her nose and Santa has icing in his beard, and neither has told the other.",
"She sewed a secret pocket in Santa's coat for one emergency cookie.",
"She is teaching her penguin pen pal to bake by letter. The first letter came back soggy."],
family:[
"Mrs. Claus runs the North Pole. Santa is the face. She says so lovingly.",
"She keeps the good cookies in a jar labelled Not Cookies. Santa has never once opened it.",
"Santa says he is on a diet. She found crumbs in the sleigh glove box.",
"She writes the Nice List in pen. Santa writes his in pencil, for flexibility.",
"Her map reading has saved Christmas at least six times, because he will not ask for directions.",
"The Christmas card photo has been retaken fourteen times because Santa blinks.",
"She knits Santa a jumper every year, and every year it mysteriously shrinks.",
"She knows exactly which grown-up in the room still peeks at the presents.",
"Her gingerbread men have muscles this year and Santa feels judged.",
"She is the one who reads the letters. Santa looks at the pictures.",
"She remembers the grown-ups as children: one of them asked for a pony four years running.",
"She started a book club with the elves. Santa has been on chapter one since 1962."],
teen:[
"Mrs. Claus takes the caller's side: Santa was grounded at their age too, for about eighty years.",
"She has Santa's baby photos and will trade them for one tidy bedroom.",
"Santa borrowed her face cream and glowed for a week. He says it was the cold.",
"She caught Santa trying a dance trend in the kitchen. The floor has not recovered.",
"She says most of Santa's Naughty List is people who beat him at cards.",
"She is better than Santa at video games and he blames the controller every time.",
"She lets slip that Santa cried at a cartoon last week.",
"Her eye roll can be seen from the workshop. The elves have a chart.",
"She changed the wifi password to eat your vegetables and Santa still cannot get on.",
"She reveals Santa practises his ho ho ho in the mirror, with poses."],
adult:[
"Mrs. Claus is on her second Polar Bear. It is mostly milk, dear, and the milk has left the building.",
"Four hundred years married. Her secret: separate sleighs and a locked biscuit tin.",
"She says Santa snores like a snowplough reversing.",
"She has read the caller's letter: ambitious, for someone who behaved like that at the office party.",
"She does the North Pole taxes. The elves are dependants and Santa is a damn liability.",
"He says he works one night a year. She says he works one night a year. Different tone.",
"Her book club is a wine club with a book on the table.",
"She found the Sleigh Fuel hidden in the nativity set. The manger was crowded.",
"She tells the caller, sweetly: you tried so hard this year, dear, and trying counts. A little.",
"She keeps a list too. Hers is shorter and a hell of a lot more accurate.",
"She says Santa's big night gets shorter every year. She means the route. Obviously.",
"She signs from Santa on half the gifts, like every woman in the caller's family."],
x:[
"Three Polar Bears in, the filter is gone: she has been stuffing that man's stocking for four centuries and wants a bloody pension.",
"He will go down every chimney on earth, but ask him to go down once at home and suddenly his back hurts.",
"Santa can find every house on the planet in one night and still cannot find the one spot that matters.",
"Sex with Santa is like the sleigh ride: lots of noise and bells, over in one night, and he needs a year to recover.",
"The size of the sack is not everything, dear. It is whether he can remember what the hell to do with it.",
"Her bedside drawer has a friend called Vixen. Four batteries, never late, never asks for cookies after.",
"She has a safe word. It is reindeer games. Santa thinks it is a suggestion.",
"She reads filthy romance novels. Santa thinks The Lumberjack's Big Delivery is about logistics.",
"She has seen bigger candy canes, and she is not talking about confectionery.",
"She drank Rusty under the table once. What happened under the table stays under the table.",
"She calls Santa the jolly old bastard, fondly, usually right before he gets lucky.",
"She tells the caller their taste in exes belongs on the Naughty List, and their taste in underwear is not far behind.",
"She is sweet as pie until somebody touches her Polar Bear. Then she is a bitch in a bonnet, and proud.",
"Ho ho ho is what he called her after two schnapps. It earned him a week on the couch with his own hand for company.",
"When she says bless your heart, it means fuck right off, with love.",
"She tells the caller: you have a face for mistletoe and a mouth for the Naughty List, dear. I like you.",
"She faked it for the whole of the eighteen hundreds. The man thinks foreplay is taking his boots off.",
"He shouts ho ho ho in bed. One ho is plenty, and she is fucking bored.",
"The beard tickles, and that is the only compliment he is getting.",
"Santa in bed is like a Christmas cracker: one loud bang, a shit joke and a paper hat.",
"She tells the caller: if he cannot find it, darling, draw him a map. I laminated mine.",
"She wants a toy boy for Christmas. Rusty does not count, he is a toy maker, it is different, she checked."]
},
rusty:{
kids:[
"Rusty glued his own shoe to the workbench. He has been standing there since lunch.",
"Rusty built a toy robot that only says banana. Nobody knows why. He is keeping it.",
"His hat is full of spare screws, so he rattles like a maraca when he nods.",
"He painted a rocking horse green, sat down to test it, and now has a green bottom.",
"He put a teddy's squeaker in backwards. It squeaks when you let go.",
"He needs help with the last toy car: what colour should it be?",
"Rusty has lost his wrench. It is in his hand.",
"He taught the toy train to go backwards and now he cannot make it stop.",
"A jack-in-the-box scared him so much he fell into the ribbon bin.",
"His tool belt has a pocket just for a sandwich. The sandwich is missing and he suspects Rudolph."],
family:[
"Rusty has filed 212 complaints with elf HR. Elf HR is also Rusty.",
"He writes the toy instructions. Step four is missing on purpose. Builds character.",
"Batteries not included is his favourite sentence in any language.",
"Three hundred years and never once employee of the month. It is always a reindeer.",
"The break room has one chair, normal size. Nobody can reach it.",
"He is allergic to glitter. He works in glitter.",
"The workshop suggestion box is the fireplace.",
"Rusty does a very good Santa impression. Santa hates it.",
"He measures everything in candy canes. The sleigh is forty candy canes long and two hours late.",
"His overtime is paid in gingerbread. He would like cash, or at least a ladder.",
"He has been hit by nine thousand foam darts. That is called quality control.",
"He claims he invented the yo-yo, and nobody can prove he did not."],
teen:[
"Rusty built the caller's console and left a thumbprint inside as a signature.",
"The caller's wish list handwriting needed three elves and a codebreaker.",
"He spends sixty hours on a toy and the kid plays with the box.",
"Back in his day you wished for an orange and were thrilled. He is lying. He asked for a drum kit.",
"He reads the reviews. One star from a six year old ruined his whole March.",
"He rates the caller's wish: ambitious, bold, not happening.",
"He works 364 days so Santa can work one and get the song.",
"He mutters that the smart toys are smarter than management.",
"He gets blamed for every missing puzzle piece on earth. It is the cat. It is always the cat.",
"He offers a professional homework excuse service, payment in snacks.",
"His office chair is a stack of toy boxes. He calls it ergonomic.",
"He makes charger cables five centimetres too short on purpose. Joy is rationed."],
adult:[
"Rusty has been hungover since last Boxing Day. It is not a hangover any more, it is a damn lifestyle.",
"The Rusty Nail is either named after him or after the thing he stepped on. Both hurt.",
"His Acapulco suitcase has been packed since July: shorts and aspirin.",
"He has built four million flat packs and there is always one bloody screw left over.",
"The elf pension is a candy cane and a firm handshake.",
"Santa takes the credit. Rusty takes antacids.",
"He calls the workshop an open plan hellscape with carols.",
"His performance review from Santa was one word: small.",
"His dating profile says short, employed, own tools.",
"He saw the caller's shelf from here. It is crooked as hell.",
"The eggnog is for his nerves. Which nerves? All of them.",
"He once told Santa to shove it and got promoted, because nobody else knows how the damn sleigh works."],
x:[
"Rusty has been screwed by this job in more ways than a flat pack wardrobe, and the job never even bought him dinner.",
"Acapulco plan: sun, rum, and getting his little bells jingled by anyone with a pulse and low standards.",
"The real workshop motto: shit rolls downhill, and he is two feet tall.",
"He has handled more balls than anyone at the Pole. Baubles. He means baubles. Mostly.",
"On eggnog three he declares his love for the caller, and then tries it on with the lamp.",
"His HR complaint about Santa is just a drawing. It is a cock in a Santa hat.",
"You want it hard, fast and by Christmas? Pick two, sweetheart.",
"Good things come in small packages is a lie he has told a lot of disappointed elves.",
"He says he is hung like a Christmas stocking: by the fire, with care, and mostly empty.",
"Rusty has not been laid since the workshop had a thatched roof.",
"He rates the caller: I would. I would not call after. But I would.",
"The elf union wants dental, overtime and a break room door that locks, for reasons.",
"Last New Year he woke up in a sombrero, married to a pinata. She got half, and she was the best he ever had.",
"He has seen the caller's wish list. Dirty bastard. Respect.",
"He told Santa exactly where to shove the sleigh. It would not fit. He offered to help.",
"He says the only thing stiffer than the eggnog is his back, so everyone can calm the fuck down.",
"He is two feet tall and has still seen more action than the caller this year, and his was with a rocking horse. Do not ask.",
"The elves' Christmas party makes a stag night look like church. He woke up glued to the photocopier with tinsel somewhere tinsel should never fucking be.",
"He is on three dating apps. Height: fun size. Job: handles Santa's package.",
"He says the caller could not pull a cracker.",
"The Naughty List is the only list he wants to be on. Top or bottom, he is flexible.",
"The elf walk of shame is brutal: everyone can hear the bloody bells on your shoes."]
},
rudolph:{
kids:[
"Rudolph's nose glows when he giggles, and he is trying very hard not to.",
"Rudolph is a little bit scared of the vacuum cleaner.",
"He practised landing, ended up in a snowbank, and says it was on purpose.",
"His favourite snack is a carrot with a little snow on top.",
"He hopes the caller leaves a carrot out. A crunchy one, please.",
"He hums when he flies and did not know anyone could hear."],
family:[
"Rudolph's nose lights up when he fibs, so he is terrible at card games.",
"His voice cracks every single time he says Merry Christmas.",
"The other reindeer call him the night light. He is over it. Mostly.",
"He has a blanket. It is not a baby blanket. It is a flight blanket.",
"He cannot cover his ears when Santa sings on the sleigh, because, hooves.",
"He gets a tiny bit airsick and will not say over which country."],
teen:[
"Rudolph whispers that he likes the same game as the caller.",
"He is embarrassed by Santa the way anyone is embarrassed by a dad: Santa, stop.",
"He likes a reindeer from the next barn, and his nose gives him away.",
"His new antlers are growing in and they itch like crazy.",
"He wants headphones for the flight. Santa says no.",
"Comet left him on read."],
adult:[
"Rudolph is the designated driver and he is terrified, because the passengers are these people.",
"Rusty tells Rudolph his nose looks like a brake light on a clown car. Rudolph says sorry.",
"Rudolph apologises for the weather. Nobody asked him about the weather.",
"Santa says Rudolph flies like a shopping trolley with a wonky wheel. Rudolph agrees, quietly.",
"Rudolph asks if he can go and stand outside. Mrs. Claus says no, dear, you are the entertainment.",
"Rudolph's voice cracks on the word hello and Rusty makes him say it three more times.",
"Rudolph flinches every time somebody laughs, and around here that is a damn workout.",
"Rudolph is holding a hot chocolate with both hooves and it is still spilling.",
"Santa says Rudolph only got the job because of the nose. Rudolph says he knows. He says thank you.",
"Rudolph has rehearsed one sentence for this call and Rusty interrupts it every time."],
x:[
"Rusty calls Rudolph a nervous little shit with a night light for a face. Rudolph says, um, fair.",
"Rudolph is the sober one and he is writing all of this down for his therapist. The therapist has a waiting list. It is just Rudolph.",
"Santa tells Rudolph to grow a pair. Rudolph says he is trying. Santa says try fucking harder.",
"After Mrs. Claus's joke Rudolph says nope, nope, nope, and Rusty blocks the door.",
"Rudolph has switched his nose off so nobody can find him. Rusty switches it back on.",
"Rudolph never swears. The closest he gets is oh, fudge, and Rusty makes him apologise for the language.",
"Mrs. Claus tells Rudolph to cover his ears. He has hooves. He just stands there and hears all of it.",
"Rudolph's nose is flickering like a faulty fucking smoke alarm, and Santa tells him so.",
"Rudolph asks, very quietly, if this call is nearly over. Everyone says no at the same time.",
"Rusty says Rudolph is so jumpy he once apologised to a coat rack. Rudolph says it looked upset."]
},
twinkle:{
kids:[
"Twinkle's switchboard cords are striped like candy canes. She nibbled one once. It was a real cord.",
"She puts calls through with a little bell, and the bell is called Brenda.",
"The line to the reindeer barn is busy. Dasher is ordering hay.",
"She keeps a jar of gumdrops for good listeners and tucks one aside for the caller.",
"She once connected Santa to a penguin by mistake and they chatted for an hour.",
"She tries a brand new pet name on the caller, like little snowflake or jellybean."],
family:[
"Twinkle would never listen in on a call, cupcake. She listens in on every call.",
"She has been on the switchboard since phones had a crank, and she misses the crank.",
"The Tooth Fairy has been on hold on line two since Tuesday.",
"Santa's line is always busy because he does not know how to hang up.",
"Her hold music is just her humming.",
"North Pole gossip: the gingerbread men are seeing the sugar cookies."],
teen:[
"Twinkle calls the caller's ringtone brave, sugarplum.",
"She once put Santa on speaker to the whole workshop while he was singing in the bath.",
"She knows all the North Pole gossip and trades it for a please and a thank you.",
"She tried texting once, pressed everything at the same time and rang Brazil.",
"She says nobody calls any more, they all type at each other like tiny secretaries.",
"She saves her frostiest please hold for Rusty."],
adult:[
"After hours Twinkle is on the sherry. The switchboard runs smoother, honey bun.",
"She has heard every call for two hundred years. She knows what the caller's dad asked for in 1989.",
"She will put the caller through to Rusty at their own damn risk, dumplin.",
"She had a fling with a mall Santa in 1974 and we do not speak of it.",
"She flirts with everybody, harmlessly: aren't you a tall glass of eggnog.",
"The after hours hold music is just Rusty crying."],
x:[
"Twinkle has heard things on line three that would curl your tinsel, sweetie.",
"She runs a phone line after midnight, a few dollars a minute. It put two grandkids through college.",
"She has had her plugs in more sockets than she cares to count, gumdrop. Switchboard humour.",
"She calls Santa a magnificent old shit, with a smile.",
"Hold please, sugar tits. Sorry, sugarplum. Long night.",
"She knows who Mrs. Claus was seeing before Santa. Taller, cupcake. Much taller.",
"She has listened in on every booty call at the Pole. Rusty's are short. In every sense.",
"She tells the caller: honey bun, with a voice like that you can ring my after hours line for free.",
"She tells the caller the heavy breathing costs extra, honey bun.",
"She has been putting people through for two hundred years, and a few of them thanked her after, sugarplum.",
"She keeps Rusty on hold for fun. He likes it. That is between them.",
"Twinkle asks, slow and sweet: have you been keeping warm these cold nights, honey, or has it just been you and the electric blanket again?",
"She asks who has been warming the caller's bed lately, and sighs when the answer is nobody: oh, honey... what a waste of a mattress.",
"She asks what the caller is wearing under that Christmas jumper, then says: slower, sugar, I am writing this down.",
"She asks when somebody last made the caller's toes curl, and whether it was on purpose.",
"She asks if the caller has been naughty this year, and whether they can prove it, in detail, for the file.",
"She says her switchboard has a lot of holes and she knows what goes in every one of them, gumdrop.",
"She tells the caller she likes a slow connection... the fast ones never last.",
"She offers to stay on the line a while: Santa can wait, honey, he is used to being the second thing that comes tonight.",
"She says the line gets hot after midnight, and so does she, it is the wool cardigan, mostly.",
"She asks the caller to say her name again, slower: Twinkle. Mmm. There it is, cupcake.",
"She tells the caller that if they were a call, she would never put them on hold... well, maybe for a little while, if they asked nicely.",
"She asks if the caller has a hard time getting to sleep, and says she walked right into that one, sugarplum."]
}
};

/* Ryan's running gag, teens and adults only: Rusty is obsessed with GTA VI. One of these is dealt to Rusty on every call at tier 1 and up. */
var RUSTY_GTA={
teen:[
"Rusty is doing whatever he can to sneak in GTA VI. He is under the workbench right now with a controller, jacking cars and getting paid.",
"Rusty says he is testing a toy. The toy is GTA VI, and he has been testing it since Tuesday.",
"Rusty has stolen forty cars today, all in GTA VI, and says it is the only job at the North Pole that pays.",
"Rusty hid the workshop's only copy of GTA VI inside a box marked socks so Santa would never open it.",
"Rusty pauses GTA VI every time Santa walks past and pretends to sand a rocking horse. The horse is nearly gone.",
"Rusty asks if the caller plays GTA VI and wants tips for losing the cops, for a friend.",
"Rusty tried to jack the sleigh for practice. Rudolph would not start.",
"Rusty calls his GTA VI session a team building exercise. The team is him."],
adult:[
"Rusty is doing whatever he can to get back to GTA VI: jacking cars and getting paid, which is more than this damn workshop does.",
"Rusty has called in sick twice this week. Both times he was in GTA VI running from five stars.",
"Rusty says GTA VI is the only place he owns a car, a house and his dignity.",
"Rusty's GTA VI character is tall, rich and never wraps a bloody thing.",
"Rusty put in an expense claim for in-game cash. Santa signed it without reading it.",
"Rusty got caught playing GTA VI on the sleigh's dashboard screen. Half the route got rerouted through Vice City.",
"Rusty says jacking cars in GTA VI is just overtime with better pay and fewer carols."],
x:[
"Rusty is on GTA VI the second Santa turns his back: jacking cars, getting paid, and spending the lot in places Rudolph should not hear about.",
"Rusty says GTA VI is the only place he can tell his boss to fuck off and get a getaway car.",
"Rusty has a five star wanted level in GTA VI and a one star review from Mrs. Claus.",
"Rusty would rather do crimes in GTA VI than build one more shitty plastic pony.",
"Rusty named his GTA VI crew the Naughty List. Recruitment is going very well."]
};

/* Ryan's second Rusty gag, Adults Only X only: four hundred years of weed and scotch. One is dealt to Rusty on every X call. */
var RUSTY_HIGH=[
"Rusty is four hundred years old. It takes more than one fat blunt to get him stoned. It takes six, a nap and a second lunch.",
"Rusty smokes so much weed he makes Santa stop in Jamaica twice. Once for the kids, once for Rusty's guy.",
"Rusty got through an entire case of scotch last night and woke up fine. The reindeer he was drinking with did not.",
"Rusty says the workshop smells of pine and cinnamon. It does not. That is not pine, and Santa has stopped asking.",
"Rusty hotboxed the sleigh shed. Eight reindeer flew to Norway without the sleigh, and one of them is still giggling.",
"Rusty's eyes are not red, they are festive.",
"Rusty rolled a blunt in wrapping paper once. Do not do that. The glitter is still coming up.",
"Rusty keeps his stash in the box marked Batteries Not Included, because nobody at the Pole has ever opened one.",
"Rusty says he is not high, he is elevated, and at two feet tall he will take every inch he can fucking get.",
"Rusty built forty rocking horses stoned and every one of them rocks sideways. Bestseller. Kids love them.",
"Rusty calls scotch his breakfast juice and a blunt his coffee break. His lunch is also a blunt.",
"Rusty got the munchies and ate the entire Nice List. It tasted of smugness and paper.",
"Rusty says four centuries of tolerance means his doctor just writes fuck knows on the chart.",
"Rusty tells the caller he once out-smoked a whole reggae band, then asked them where the party was."];

/* wrong gift swaps for the wrong gift routine (family and up) */
var GIFTS={
family:["one left roller skate","a framed photo of Santa's elbow","a jigsaw of fog","a bag of Christmas lights, already tangled","a raincoat for a goldfish","a recorder with one hole","a calendar of famous hedges","a single sock, with the other one due next year","a kazoo lesson voucher","a snow globe with no snow in it"],
teen:["a year of Turnip Monthly magazine","an alarm clock that says tidy your room in Mrs. Claus's voice","an itchy jumper with the caller's own face on it","a homework planner with bonus weekends","a beginner's accordion with no off switch","a phone case for a phone from 2004","a poster of Santa's knees","a five day course called Introduction to Folding Laundry","a pet rock that needs walking","a ringtone of Rusty sighing"],
adult:["a gym membership, from everyone","a self-help book called So You Peaked","one coaster","the manual for an air fryer, no air fryer","a gift card for a shop that closed in 2009","a tie that plays one song forever","a pension brochure","a framed print of their own browser history","a scented candle called Tuesday","a second junk drawer"],
x:["a calendar of Rusty in a mankini","edible pants, one size, already bitten","a scented candle called Regret","a voucher for one long awkward hug from Rusty","a mug that says World's Okayest Shag","a framed screenshot of their worst drunk text","fluffy handcuffs, key lost in 1998","a vibrating tree ornament, batteries very much included","a home video of Rusty building a wardrobe, which is just an hour of swearing","a box of extra small condoms, gift wrapped, with a sympathy card","a second bloody air fryer"]
};

/* in-character answers to "are you real?" that never claim to be human */
var REAL={
santa:["Real? I am as real as this phone call, and the phone is held together with tinsel.","I am exactly as real as Christmas magic. That is my final answer, and my lawyer is an elf.","Am I real? Rusty asks the same thing about his pay cheques.","Real enough to know what you did in October."],
mrs:["He is as real as the crumbs in his beard, dear. Christmas magic does the rest.","Oh, it is all Christmas magic, dear, and a very long phone cord."],
rusty:["Real? I'm overworked. That feels real enough to me.","I've got the splinters to prove it."],
twinkle:["Sweetie, I just plug in the calls. It is all Christmas magic, I never ask how the wires work."]
};

/* Cheekiness: Mild or Saucy is only where the call starts. From there the caller sets the bar: how they bring it
   decides how hard the cast goes, all the way up. Sent with every context note. (Ryan dropped Savage as a setting.) */
var START={
kids:{mild:"Soft and cosy, like a bedtime story: gentle wonder, kind questions, lots of praise, no teasing.",
 saucy:"Silly and playful: the cast tease each other, never the child, with funny noises and mock outrage. Giggles in every reply."},
family:{mild:"Warm and gentle: kind jokes, no teasing sharper than a wink.",
 saucy:"Cheeky: tease the caller by name, the grown-ups a bit harder, quick comebacks and joke Naughty List warnings."},
teen:{mild:"Friendly banter: light teasing, mostly jokes about the North Pole.",
 saucy:"Sarcastic: a sharp one-liner about the caller in most replies, eye rolls, joke Naughty List threats."},
adult:{mild:"Cheeky grown-up banter: a swear word now and then, light innuendo, friendly teasing.",
 saucy:"Sharp: a swear word in most replies, innuendo, and a real tease about the caller's habits, drinking and love life."},
x:{mild:"Dirty-minded but friendly: casual swearing including fuck and shit, a steady drip of innuendo, light roasting.",
 saucy:"Filthy: fuck, fucking or shit in nearly every reply from the first one, and a sex joke or double meaning in most replies."}
};
var TONE={
kids:"A quiet or shy child gets gentle wonder and praise. A giggly, loud or cheeky child gets cartoon chaos back: the cast tease each other loudly, Santa gets told off by Mrs. Claus, and the child gets silly loving teases and playful dares like a reindeer noise contest. A rude child gets a playful gasp and a joke Naughty List warning, never a real roast. Never mean.",
family:"A sweet or polite caller gets kind jokes and warmth back. A caller who teases, jokes or dares the cast gets a proper family roast with clean words: a funny burn in every reply, the grown-ups get it harder (their dancing, cooking, snoring, phone habits), kids get it lighter, and the cast pile on and dare them to roast back. A rude caller gets a sharp clean comeback and a joke Naughty List warning.",
teen:"A polite or shy caller gets friendly banter. A caller who trash talks, brags or roasts the cast gets a roast battle: a burn in every reply about their screen time, bedroom, excuses, texting or gaming rage, the cast pile on and score their comebacks out of ten. The harder they come, the harder and drier the comeback. Still no swearing however the caller talks: if they swear, tease them for it.",
adult:"A charming or flirty caller gets shameless flirting. A caller who swears, roasts or talks dirty gets it back with interest: a proper swear word in every reply (shit, bastard, arse, bloody hell, pissed), innuendo, and a hard roast of their love life, job, age, drinking and taste, with the cast piling on. A quiet or polite caller gets eased into it with banter, never a lecture and never a clean call.",
x:"A caller who talks dirty gets comic dirty talk back, blunter and ruder than theirs: outrageous flirting, shameless propositions, bedroom bragging and bedroom complaints, with fuck in every reply. A charming caller gets filthy flirting. A rude caller gets a brutal roast of their love life. A shy caller gets teased into it. Mild words like bloody, sod and knickers are not enough here: say the dirty version and never hold back a punchline. It stays a joke, never a graphic blow by blow description."
};
function dial(tier,level){
  var key=TIER[String(tier)]||T,l=String(level||"saucy").toLowerCase();if(!START[key][l])l="saucy";
  return " CHEEKINESS STARTS AT "+l.toUpperCase()+": "+START[key][l]+" That is only where the call starts. THE CALLER SETS THE BAR: read the caller's tone in every message and match it from your very next reply, all the way up if they bring it. "+TONE[key]+" However hard the caller pushes, never go past this audience's limits."+(key==="adult"||key==="x"?" Rudolph is the exception: he never matches anyone, he stays nervous.":"");
}

function hash(s){var h=5381,i;for(i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36)}
var USED_KEY="santa.comedy.used",mem=[];
function loadUsed(){try{var v=JSON.parse(localStorage.getItem(USED_KEY)||"[]");return Array.isArray(v)?v:[]}catch(e){return mem}}
function saveUsed(u){u=u.slice(-400);mem=u;try{localStorage.setItem(USED_KEY,JSON.stringify(u))}catch(e){}}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
/* deal n unused lines from a pool; when the pool runs dry, the oldest used lines come back first */
function deal(pool,n,used){
  var fresh=shuffle(pool.filter(function(s){return used.indexOf(hash(s))<0}));
  if(fresh.length<n){var old=pool.filter(function(s){return used.indexOf(hash(s))>=0}).sort(function(a,b){return used.indexOf(hash(a))-used.indexOf(hash(b))});fresh=fresh.concat(old)}
  var out=fresh.slice(0,n);
  out.forEach(function(s){var h=hash(s),i=used.indexOf(h);if(i>=0)used.splice(i,1);used.push(h)});
  return out;
}
/* deal n lines for one character: about two in three from this tier, the rest from the tier below, fresh first */
function dealMix(set,key,n,used){
  var out=[],b=BORROW[key][0],i;
  for(i=0;i<n;i++){
    var src=(b&&Math.random()<0.34)?b:key,got=deal((set[src]||[]).filter(function(x){return out.indexOf(x)<0}),1,used);
    if(got.length)out.push(got[0]);
  }
  return out;
}
function giftPool(key){
  if(key===K)return [];
  if(key===F)return GIFTS.family;
  if(key===T)return GIFTS.teen.concat(GIFTS.family);
  if(key===A)return GIFTS.adult.concat(GIFTS.teen);
  return GIFTS.x.concat(GIFTS.adult);
}
var NAMES={santa:"SANTA",mrs:"MRS. CLAUS",rusty:"RUSTY",rudolph:"RUDOLPH",twinkle:"TWINKLE"};
var COUNT={santa:3,mrs:2,rusty:2,rudolph:1,twinkle:0};

/* tier: -1..3. opts.from: who leads (santa, mrs, rusty, rudolph, operator). opts.topUp: true for a mid-call refill. */
function note(tier,opts){
  opts=opts||{};
  var key=TIER[String(tier)]||T,used=loadUsed(),parts=[],c={},k;
  for(k in COUNT)c[k]=COUNT[k];
  var lead=opts.from==="operator"?"twinkle":opts.from;
  if(lead&&c[lead]!==undefined)c[lead]+=2;
  if(key===X&&lead==="twinkle")c.twinkle+=2;
  if((key===A||key===X)&&c.rudolph<2&&!opts.topUp)c.rudolph=2;
  if(key===X&&!c.twinkle)c.twinkle=1;
  if(opts.topUp){for(k in c)c[k]=c[k]>2?2:c[k]>0?1:0;if(lead!=="rudolph")c.rudolph=0}
  for(k in c){if(c[k]>0){var got=(k==="rudolph"&&(key===A||key===X))?deal(BANK[k][key],c[k],used):dealMix(BANK[k],key,c[k],used);if(got.length)parts.push(NAMES[k]+": "+got.join(" "))}}
  if(!opts.topUp&&RUSTY_GTA[key]){var gta=deal(RUSTY_GTA[key],1,used);if(gta.length)parts.push("RUSTY'S RUNNING GAG this call (use it once when Rusty speaks, then one callback at most): "+gta[0])}
  if(!opts.topUp&&key===X){var hi=deal(RUSTY_HIGH,1,used);if(hi.length)parts.push("RUSTY IS HIGH AS A KITE this call (bring it up when Rusty first speaks, then keep it running with new details): "+hi[0])}
  var g=deal(giftPool(key),opts.topUp?3:4,used);
  var s=(opts.topUp?" MORE MATERIAL":" TONIGHT'S MATERIAL")+" (fresh ideas for this call. Work one in about every second or third reply, where it fits what the caller just said, in your own words, each one only once. At most one per reply. Never list them.) "+parts.join(" ");
  if(g.length)s+=" WRONG GIFTS to use this call: "+g.join("; ")+".";
  if(!opts.topUp){
    var who=lead==="mrs"?"mrs":lead==="rusty"?"rusty":lead==="twinkle"?"twinkle":"santa";
    s+=" IF ASKED ARE YOU REAL, something like: "+deal(REAL[who],1,used)[0];
  }
  saveUsed(used);
  return s;
}
var api={note:note,dial:dial,TONE:TONE,START:START,BANK:BANK,RUSTY_GTA:RUSTY_GTA,RUSTY_HIGH:RUSTY_HIGH,GIFTS:GIFTS,REAL:REAL,reset:function(){saveUsed([])}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(typeof window!=="undefined")window.NorthPoleComedy=api;
})();
