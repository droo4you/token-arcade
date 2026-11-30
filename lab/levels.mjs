export const NOTES={
  letters:['Letters','Helped run Vinnie Hager’s Letters Discord as it grew from 80 to 10K+.','COMMUNITY'],
  tickets:['Angeles House','Worked with the Clippers, Dodgers, and Kings to get kids from the shelter to games.','PARTNERSHIPS'],
  burrito:['Burrito DAO','Helped run live events and art showcases at NFT NYC and Art Basel.','EVENT OPERATIONS'],
  coindle:['Coindle → Token Arcade','Built a price-guessing game, then expanded the idea into a browser arcade.','PRODUCT'],
  citi:['Citibank','Moved from teller to personal banker to head concierge, overseeing ATM and vault operations.','BANKING'],
  patio:['Players','Led patio operations on major event days and coordinated setup and hospitality with four music acts.','LIVE OPERATIONS'],
};
const p=(a,b,y=0,kind='plain',note='',extra={})=>({a,b,y,kind,note,...extra});
const make=(name,place,description,skill,palette,platforms,verdict)=>({name,place,description,skill,palette,platforms,verdict});
export const LEVELS=[
make('The Ticket Stub','Angeles House','Jump the ghost job. Turn a ticket stub into a whole stadium moment.','Stomp · tap Action in the air',['#18264c','#44578b','#f9bf68'],[
p(0,11),p(14,22,1,'ghost'),p(15,26,-1,'plain'),p(30,41,1,'ticket','tickets'),p(45,55,2,'plain'),p(60,72,0,'exit')],'Best visual payoff: putting people in seats.'),
make('Server Rush','Letters','Bound between channels. The server lights up as you connect it.','Dash · tap Action',['#25204d','#5b59a1','#a4eaf1'],[
p(0,10),p(15,23,1,'channel','letters'),p(31,38,2,'channel'),p(46,52,2.7,'channel'),p(58,69,0,'exit')],'Best community story: connection, not a big number on a coin.'),
make('Doors at Seven','Burrito DAO','Ride moving load-in cases. Make it onto the art show stage.','Glide · hold jump after a double-jump',['#472646','#835375','#ffcb97'],[
p(0,11),p(15,22,1,'lift','',{amp:2.3,rate:1.9}),p(29,36,1,'lift','',{amp:2,rate:2,phase:1.8}),p(42,54,1,'stage','burrito'),p(61,73,0,'exit')],'Best if the moving cases feel like timing, not waiting.'),
make('Coin Bounce','Token Arcade','A price chart is your launchpad. Ride the spring candles into the arcade.','Bounce · land on a lit spring',['#173b39','#447f68','#f3da6f'],[
p(0,10),p(13,18,0,'spring'),p(24,32,5,'chart'),p(37,44,1,'spring'),p(50,59,5,'chart','coindle'),p(64,76,0,'exit')],'Strongest pure movement hook.'),
make('Vault Shift','Citibank','Wall-kick up the vault shaft and outrun the closing shutters.','Wall kick · press jump against a wall',['#17243c','#4e6a84','#e3bb71'],[
p(0,11),p(14,21,0,'plain'),p(16,17,4,'wall'),p(21,22,6,'wall'),p(25,34,4,'vault','citi'),p(37,43,3,'shutter'),p(48,60,0,'exit')],'The biggest skill jump. Could be a later level.'),
make('Patio Turnover','Players','Ride the setup cart, clear the low awning, and make it to showtime.','Slide · hold Action on the ground',['#402e4e','#9b5780','#ffce8a'],[
p(0,12,0,'plain'),p(15,24,0,'belt'),p(25,38,0,'awning','patio'),p(42,50,1,'belt'),p(55,68,0,'exit')],'Real ops translated into a physical rhythm.'),
make('Warm Intro','Partnerships','Ghost jobs below. Grab an intro line and swing over the pile.','Hook · tap Action near a gold ring, jump to release',['#27335c','#636caa','#ffe086'],[
p(0,12),p(15,21,-1,'ghost'),p(21,29,-2,'plain'),p(34,46,2,'ticket','tickets',{hook:27}),p(50,61,1,'channel','letters'),p(66,77,0,'exit')],'Best metaphor for what you want to do next.'),
make('The Layoff Gap','The Job Board','Don’t camp on a good listing. A 429 sign is the only thing that stays put.','Brake · hold Action to plant your feet',['#3e2947','#76618b','#ff9b95'],[
p(0,10),p(13,21,1,'crumble'),p(25,31,1.5,'crumble'),p(34,46,1,'stage','burrito'),p(51,57,2,'crumble'),p(61,73,0,'exit')],'Closest to Claude’s original satire, with a sharper rhythm.'),
make('Human Speedrun','The Inbox','Chain short jumps while the Easy Apply swarm crowds the ground.','Dash · use Action once per jump; land to refill',['#183945','#548798','#ffeb93'],[
p(0,10),p(14,21,2,'swarm'),p(26,31,3,'swarm'),p(36,41,1,'channel','letters'),p(48,54,3,'swarm'),p(60,71,0,'exit')],'A replayable sprint if touch controls hold up.'),
make('A Real Person','The Memory Card','Two routes to the same inbox: safer ground or a fast arcade line overhead.','Choose your own line · double-jump or stay low',['#252c57','#5760a1','#f6ca7f'],[
p(0,11),p(14,21,0,'ticket','tickets'),p(17,25,3.25,'chart','coindle'),p(26,35,0,'stage','burrito'),p(31,39,3.25,'chart'),p(41,51,1,'channel','letters'),p(56,69,0,'exit')],'Best recruiter-facing demo if the fork reads immediately.')
];
