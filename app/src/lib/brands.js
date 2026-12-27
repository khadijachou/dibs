// Brand layer over the catalogue: the server lists one item per card value,
// the app shows one tile per brand and lets the user pick the value on the Plan screen.
// Brand is derived from the Bitrefill slug in shopUrl, so the server needs no change.
import { catalogFromServer, getCatalog } from './catalog.js'
import { notSold } from './availability.js'
import { getPref } from './prefs.js'
import { getCurrency, regionForCurrency } from './currency.js'

// popular: the "Popular" badge, a static flag (there is no pick count to rank by). Set on the first three of the
// curated order below.
// Order = order on the "All" view. The first eight sit above the fold.
// slugs marked "confirm" come from the shop site and must be checked on the server (`npm run catalog -- add <slug>`).
// Logos: lib/brandIcons.js (simple-icons, by key) first; else logo, a file in app/public/logos (Amazon, Nintendo eShop,
// Xbox, Flightgift, Best Buy, Disney, Bolt: brands simple-icons does not carry; Steam, Apple, Uber, Fortnite: their
// official logo files since v1.1.7; the shop's catalogue data has no product image); else tile: a letter tile in the
// brand's colour with a white letter. tile and color still tint the cards.
// logoPlate (logo files only): absent = white plate, logo contained at 84 % (Amazon); '#rrggbb' = that plate colour
// (a light logo on a transparent background, or a wide logo with its own solid background: plate and picture blend);
// 'fill' = the picture fills the tile, no plate, no padding (a square picture with its own background).
// logoFit (logo files only): 'wide' draws the picture at the full plate width (96 %, height auto, centred) instead of the
// 84 % contain box, so a wide wordmark (MediaMarkt, FNAC, Electro Dépôt, Samsung) reads as large as Amazon's. The files
// are trimmed to the mark first, so 96 % is the mark itself, not its margins.
// nudge ({ x, y } in % of the glyph, either optional): a small optical shift of the logo inside its plate, applied the
// same way for a glyph or a picture (components/ui.jsx BrandLogo), so one value fixes every screen at once. Only for a
// mark that measures centred but does not read centred: Valorant's simple-icons V is top-heavy (nudge down), and the
// xbox.png has a wider right margin than left (nudge right). Not a substitute for a well-trimmed asset; keep it tiny.
// store (delivers: 'instore' only): the shop name in "In store only: {store} stores" and "Show the code at a {store} store".
export const BRANDS = [
  { key: 'steam',       name: 'Steam',             color: ['#2a475e', '#121a24'], chip: 'games',     logo: '/logos/steam.png',       slugs: ['steam-usa', 'steam-eur-international'], popular: true, delivers: 'code', region: ['USA', 'Europe'], about: 'brand_about_steam' },
  { key: 'amazon',      name: 'Amazon',            color: ['#37475a', '#161c24'], chip: 'shopping',  logo: '/logos/amazon.png',      slugs: ['amazon_com-usa', 'amazon-uk'], popular: true, delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_amazon' },
  { key: 'apple',       name: 'Apple',             color: ['#3a3a3c', '#0b0b0c'], chip: 'shopping',  logo: '/logos/apple.png',       slugs: ['apple-usa', 'apple-united-kingdom'], popular: true, delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_apple' },
  { key: 'netflix',     name: 'Netflix',           color: ['#c40812', '#3b0306'], chip: 'streaming', logo: null,                     slugs: ['netflix-usa', 'netflix-eu', 'netflix-united-kingdom'], delivers: 'code', region: ['USA', 'Europe', 'UK'], about: 'brand_about_netflix' },
  { key: 'airbnb',      name: 'Airbnb',            color: ['#ff5a5f', '#7a1b2c'], chip: 'travel',    logo: null,                     slugs: ['airbnb-usa', 'airbnb-united-kingdom'], delivers: 'link', region: ['USA', 'UK'], about: 'brand_about_airbnb' },
  { key: 'googleplay',  name: 'Google Play',       color: ['#0a8f66', '#0b2e24'], chip: 'games',     logo: null,                     slugs: ['google-play-usa', 'google-play-united-kingdom'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_googleplay' },
  { key: 'playstation', name: 'PlayStation Store', color: ['#0070d1', '#001a4d'], chip: 'games',     logo: null,                     slugs: ['sony-playstation-usa', 'playstation-united-kingdom'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_playstation' },
  { key: 'ubereats',    name: 'Uber Eats',         color: ['#06a85a', '#05331f'], chip: 'food',      logo: null,                     slugs: ['uber-eats-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_ubereats' },
  // below the fold
  { key: 'nintendo',    name: 'Nintendo eShop',    color: ['#e60012', '#5c0008'], chip: 'games',     logo: '/logos/nintendo-eshop.png', tile: { bg: '#E60012', fg: '#fff', letter: 'N' }, slugs: ['nintendo-eshop-usa', 'nintendo-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_nintendo' },            // confirm
  { key: 'roblox',      name: 'Roblox',            color: ['#4a4c51', '#131315'], chip: 'games',     logo: null, tile: { bg: '#1b1b1f', fg: '#fff', letter: 'R' }, slugs: ['roblox-usa', 'roblox-european-union', 'roblox-united-kingdom'], delivers: 'code', region: ['USA', 'Europe', 'UK'], about: 'brand_about_roblox' },              // confirm
  { key: 'fortnite',    name: 'Fortnite',          color: ['#1d3a6b', '#0a1530'], chip: 'games',     logo: '/logos/fortnite.png', tile: { bg: '#1d3a6b', fg: '#fff', letter: 'F' }, slugs: ['fortnite-uk-united-kingdom'], delivers: 'code', region: ['UK'], about: 'brand_about_fortnite' },            // confirm
  { key: 'valorant',    name: 'Valorant',          color: ['#ff4655', '#5c0f18'], chip: 'games',     logo: null, tile: { bg: '#ff4655', fg: '#fff', letter: 'V' }, nudge: { y: 3 }, slugs: ['valorant-usa', 'valorant-eu'], delivers: 'code', region: ['USA', 'Europe'], about: 'brand_about_valorant' },            // confirm
  { key: 'riot',        name: 'Riot Access',       color: ['#d13639', '#4a1012'], chip: 'games',     logo: null, tile: { bg: '#d13639', fg: '#fff', letter: 'R' }, slugs: ['riot-access-usa', 'riot-access-eu', 'valorant-uk-united-kingdom'], delivers: 'code', region: ['USA', 'Europe', 'UK'], about: 'brand_about_riot' },         // confirm
  { key: 'xbox',        name: 'Xbox',              color: ['#14931a', '#062e08'], chip: 'games',     logo: '/logos/xbox.png', nudge: { x: 2 }, tile: { bg: '#107C10', fg: '#fff', letter: 'X' }, slugs: ['xbox-usa', 'xbox-currency-united-kingdom'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_xbox' },                // confirm, out of stock on 5 Nov
  { key: 'discord',     name: 'Discord Nitro',     color: ['#5865f2', '#232782'], chip: 'games',     logo: null, tile: { bg: '#5865f2', fg: '#fff', letter: 'D' }, slugs: ['discord-nitro-usa'], delivers: 'link', region: ['USA'], about: 'brand_about_discord' },       // confirm, maybe refused by the tool
  { key: 'hotels',      name: 'Hotels.com',        color: ['#d32f2f', '#4f0f0f'], chip: 'travel',    logo: null, tile: { bg: '#d32f2f', fg: '#fff', letter: 'H' }, slugs: ['hotels_com-usa', 'hotels_com-uk'], delivers: 'pin', region: ['USA', 'UK'], about: 'brand_about_hotels' },          // confirm
  { key: 'flightgift',  name: 'Flightgift',        color: ['#1f6feb', '#0a2558'], chip: 'travel',    logo: '/logos/flightgift.jpg', logoPlate: 'fill', tile: { bg: '#1F6FEB', fg: '#fff', letter: 'F' }, slugs: ['flightgift-usa', 'flightgift-eu', 'flightgift-gb'], delivers: 'link', region: ['USA', 'Europe', 'UK'], about: 'brand_about_flightgift' },          // confirm
  { key: 'uber',        name: 'Uber',              color: ['#3a3a3e', '#050506'], chip: 'travel',    logo: '/logos/uber.png', tile: { bg: '#0b0b0d', fg: '#fff', letter: 'U' }, slugs: ['uber-usa', 'uber-and-uber-eats-eu', 'uber-rides-uk'], delivers: 'code', region: ['USA', 'Europe', 'UK'], about: 'brand_about_uber' },                // confirm
  // v1.1.0. Bolt: ride and food credit added with a code in the app (Promotions), no USA version: it opens on UK.
  { key: 'bolt',        name: 'Bolt',              color: ['#11894c', '#06301b'], chip: 'travel',    logo: '/logos/bolt.png', tile: { bg: '#11894C', fg: '#fff', letter: 'B' }, slugs: ['bolt-uk', 'bolt-nigeria'], delivers: 'code', region: ['UK', 'Nigeria'], about: 'brand_about_bolt' },
  { key: 'bestbuy',     name: 'Best Buy',          color: ['#0046be', '#001a4a'], chip: 'electronics', logo: '/logos/Best-Buy.png', tile: { bg: '#0046BE', fg: '#fff', letter: 'B' }, slugs: ['best-buy-usa'], delivers: 'pin', region: ['USA'], about: 'brand_about_bestbuy' },         // confirm
  // v1.6.0 Electronics: the six brands went live in v1.6.0. One version each: Germany and France are
  // single-country EUR cards. delivers from the shop's instructions (Currys: "gift card number and pin"); SLOT and
  // Samsung (MGS stores) are used in store only.
  { key: 'currys',       name: 'Currys',            color: ['#4c12a1', '#1e0740'], chip: 'electronics', logo: '/logos/currys.png',      tile: { bg: '#4C12A1', fg: '#fff', letter: 'C' }, slugs: ['currys-pc-world-uk'], delivers: 'pin', region: ['UK'], about: 'brand_about_currys' },
  { key: 'mediamarkt',   name: 'MediaMarkt',        color: ['#e71d2a', '#5c0c11'], chip: 'electronics', logo: '/logos/mediamarkt.png', logoFit: 'wide', tile: { bg: '#E71D2A', fg: '#fff', letter: 'M' }, slugs: ['media-markt-germany'], delivers: 'pin', region: ['Germany'], about: 'brand_about_mediamarkt' },
  { key: 'fnacdarty',    name: 'FNAC Darty',        color: ['#23212b', '#000000'], chip: 'electronics', logo: '/logos/fnac-darty.png', logoFit: 'wide', logoPlate: '#23212b', tile: { bg: '#23212B', fg: '#fff', letter: 'F' }, slugs: ['fnac-darty-france'], delivers: 'pin', region: ['France'], about: 'brand_about_fnacdarty' },
  { key: 'electrodepot', name: 'Electro Dépôt',     color: ['#fab31e', '#64480c'], chip: 'electronics', logo: '/logos/electro-depot.png', logoFit: 'wide', tile: { bg: '#FAB31E', fg: '#23212B', letter: 'E' }, slugs: ['electro-depot-france'], delivers: 'code', region: ['France'], about: 'brand_about_electrodepot' },
  { key: 'slot',         name: 'SLOT',              color: ['#ff0000', '#660000'], chip: 'electronics', logo: '/logos/slot.png',        tile: { bg: '#FF0000', fg: '#fff', letter: 'S' }, slugs: ['slot-nigeria'], delivers: 'instore', store: 'SLOT', region: ['Nigeria'], about: 'brand_about_slot' },
  // Samsung: simple-icons glyph (lib/brandIcons.js siSamsung, #1428A0); the second stop is #1428A0 darkened, as Best Buy.
  { key: 'samsung',      name: 'Samsung',           color: ['#1428a0', '#081044'], chip: 'electronics', logo: '/logos/samsung.png', logoFit: 'wide', tile: { bg: '#1428A0', fg: '#fff', letter: 'S' }, slugs: ['samsung-nigeria'], delivers: 'instore', store: 'Samsung MGS', region: ['Nigeria'], about: 'brand_about_samsung' },
  { key: 'handm',       name: 'H&M',               color: ['#cf000f', '#4a0006'], chip: 'shopping',  logo: null, tile: { bg: '#E50010', fg: '#fff', letter: 'H' }, slugs: ['handm-usa', 'handm-uk'], delivers: 'pin', region: ['USA', 'UK'], about: 'brand_about_handm' },
  { key: 'nike',        name: 'Nike',              color: ['#3a3a3c', '#0b0b0c'], chip: 'shopping',  logo: null, tile: { bg: '#111111', fg: '#fff', letter: 'N' }, slugs: ['nike-usa', 'nike-uk'], delivers: 'pin', region: ['USA', 'UK'], about: 'brand_about_nike' },
  { key: 'disney',      name: 'Disney',            color: ['#1b4fe0', '#08185c'], chip: 'streaming', logo: '/logos/DGC-Logo.png', tile: { bg: '#113CCF', fg: '#fff', letter: 'D' }, slugs: ['disney-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_disney' },              // confirm
  { key: 'twitch',      name: 'Twitch',            color: ['#7d3ce6', '#1f0f45'], chip: 'streaming', logo: null, tile: { bg: '#9146FF', fg: '#fff', letter: 'T' }, slugs: ['twitch-usa', 'twitch-eu', 'twitch-uk'], delivers: 'code', region: ['USA', 'Europe', 'UK'], about: 'brand_about_twitch' },
  { key: 'starbucks',   name: 'Starbucks',         color: ['#00845a', '#002e20'], chip: 'food',      logo: null, tile: { bg: '#00704a', fg: '#fff', letter: 'S' }, slugs: ['starbucks-usa', 'starbucks-uk'], delivers: 'pin', region: ['USA', 'UK'], about: 'brand_about_starbucks' },           // confirm
  { key: 'doordash',    name: 'DoorDash',          color: ['#ff3008', '#6b1403'], chip: 'food',      logo: null, tile: { bg: '#ff3008', fg: '#fff', letter: 'D' }, slugs: ['doordash-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_doordash' },            // confirm
  { key: 'burgerking',  name: 'Burger King',       color: ['#d62300', '#502314'], chip: 'food',      logo: null, tile: { bg: '#D62300', fg: '#fff', letter: 'B' }, slugs: ['burger-king-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_burgerking' },
  // v1.8.0 AI & Tools: one USA (USD) version each (XI "international" USD cards count as USA). Surfshark draws its
  // simple-icons glyph (lib/brandIcons.js siSurfshark). v1.8.1: the others got their own logo files (app/public/logos).
  // All are square marks, so no logoFit 'wide'. chatgpt, ppq, exitlag, gworkspace and msoffice are coloured marks on a
  // transparent background, so they sit on the default white plate; nordpass is a white mountain on its own teal square,
  // so it gets a plate in that teal (#00cfb6) and the picture blends into it. v1.8.2: each card and letter tile now
  // carries the brand's own colour (the gradient's first stop is the tile.bg, the second a dark shade of it), with the
  // letter kept white. PayPerQ (key still ppq, slug ppq-ai-international) is never shown as Claude, Gemini or ChatGPT: its lead
  // line is the only place the models are named. Typing "ppq" still finds PayPerQ through aliases.
  { key: 'chatgpt',     name: 'ChatGPT',           color: ['#10a37f', '#063d30'], chip: 'tools',     logo: '/logos/chatgpt.png', tile: { bg: '#10A37F', fg: '#fff', letter: 'C' }, slugs: ['openai-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_chatgpt' },
  { key: 'ppq',         name: 'PayPerQ',           color: ['#f2420d', '#5c1805'], chip: 'tools',     logo: '/logos/ppq.png', tile: { bg: '#F2420D', fg: '#fff', letter: 'P' }, aliases: ['ppq'], slugs: ['ppq-ai-international'], delivers: 'code', region: ['USA'], about: 'brand_about_ppq' },
  { key: 'surfshark',   name: 'Surfshark',         color: ['#1ebfbf', '#0a4747'], chip: 'tools',     logo: null, tile: { bg: '#1EBFBF', fg: '#fff', letter: 'S' }, slugs: ['surfshark-vpn-international'], delivers: 'code', region: ['USA'], about: 'brand_about_surfshark' },
  { key: 'nordpass',    name: 'NordPass',          color: ['#00c8b4', '#004a43'], chip: 'tools',     logo: '/logos/nordpass.png', logoPlate: '#00cfb6', tile: { bg: '#00C8B4', fg: '#fff', letter: 'N' }, slugs: ['nordpass-international'], delivers: 'code', region: ['USA'], about: 'brand_about_nordpass' },
  { key: 'exitlag',     name: 'ExitLag',           color: ['#c41414', '#4a0707'], chip: 'tools',     logo: '/logos/exitlag.png', tile: { bg: '#C41414', fg: '#fff', letter: 'E' }, slugs: ['exitlag-international'], delivers: 'code', region: ['USA'], about: 'brand_about_exitlag' },
  { key: 'gworkspace',  name: 'Google Workspace',  color: ['#4285f4', '#173a78'], chip: 'tools',     logo: '/logos/gworkspace.png', tile: { bg: '#4285F4', fg: '#fff', letter: 'G' }, slugs: ['google-workspace-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_gworkspace' },
  { key: 'msoffice',    name: 'Microsoft Office',  color: ['#eb3c00', '#5a1700'], chip: 'tools',     logo: '/logos/msoffice.png', tile: { bg: '#EB3C00', fg: '#fff', letter: 'M' }, slugs: ['office-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_msoffice' },
  // v1.8.4: 15 brands in the existing categories. Logos: EA, Crunchyroll, KFC, Adidas, Zalando, IKEA and Lyft draw their
  // simple-icons glyph (lib/brandIcons.js). v1.8.5: Minecraft, Domino's, Pizza Hut and Walmart got logo files on the white
  // plate; Hulu and FlixBus are marks on their own coloured tile, so a plate in that colour (logoPlate). v1.8.6: Mobile
  // Legends got its logo file (orange mark on transparency, white plate). v1.8.7: iStore got its logo file, its own black
  // square, so logoPlate 'fill' and the card goes black (color and tile.bg) to match. Each card and tile carries the brand
  // colour (gradient first stop = tile.bg, second a dark shade), the letter white unless the colour is light (Hulu,
  // FlixBus: ink). delivers 'code' for all, as in v1.8.0.
  { key: 'minecraft',   name: 'Minecraft',         color: ['#62b47a', '#1f4029'], chip: 'games',     logo: '/logos/minecraft.png', tile: { bg: '#62B47A', fg: '#fff', letter: 'M' }, slugs: ['minecraft-international', 'minecraft-java-international'], delivers: 'code', region: ['USA'], about: 'brand_about_minecraft' },
  { key: 'ea',          name: 'EA Games',          color: ['#ff4747', '#5c1414'], chip: 'games',     logo: null, tile: { bg: '#FF4747', fg: '#fff', letter: 'E' }, slugs: ['ea-games-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_ea' },
  { key: 'mlbb',        name: 'Mobile Legends',    color: ['#2a5bd7', '#0f2152'], chip: 'games',     logo: '/logos/mlbb.png', tile: { bg: '#2A5BD7', fg: '#fff', letter: 'M' }, slugs: ['mobile-legends-international'], delivers: 'code', region: ['USA'], about: 'brand_about_mlbb' },
  { key: 'crunchyroll', name: 'Crunchyroll',       color: ['#f47521', '#5c2a0a'], chip: 'streaming', logo: null, tile: { bg: '#F47521', fg: '#fff', letter: 'C' }, slugs: ['crunchyroll-on-vrv-united-kingdom'], delivers: 'code', region: ['UK'], about: 'brand_about_crunchyroll' },
  { key: 'hulu',        name: 'Hulu',              color: ['#1ce783', '#0a4a2a'], chip: 'streaming', logo: '/logos/hulu.png', logoPlate: '#1CE783', tile: { bg: '#1CE783', fg: '#23212B', letter: 'H' }, slugs: ['hulu-plus-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_hulu' },
  { key: 'dominos',     name: "Domino's",          color: ['#006491', '#002638'], chip: 'food',      logo: '/logos/dominos.png', tile: { bg: '#006491', fg: '#fff', letter: 'D' }, slugs: ['dominos-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_dominos' },
  { key: 'kfc',         name: 'KFC',               color: ['#e4002b', '#560010'], chip: 'food',      logo: null, tile: { bg: '#E4002B', fg: '#fff', letter: 'K' }, slugs: ['kfc-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_kfc' },
  { key: 'pizzahut',    name: 'Pizza Hut',         color: ['#ee3124', '#5a120d'], chip: 'food',      logo: '/logos/pizzahut.png', tile: { bg: '#EE3124', fg: '#fff', letter: 'P' }, slugs: ['pizza-hut-usa', 'pizza-hut-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_pizzahut' },
  { key: 'walmart',     name: 'Walmart',           color: ['#0071ce', '#002a4d'], chip: 'shopping',  logo: '/logos/walmart.png', tile: { bg: '#0071CE', fg: '#fff', letter: 'W' }, slugs: ['walmart-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_walmart' },
  { key: 'adidas',      name: 'Adidas',            color: ['#3a3744', '#000000'], chip: 'shopping',  logo: null, tile: { bg: '#000000', fg: '#fff', letter: 'A' }, slugs: ['adidas-usa', 'adidas-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_adidas' },
  { key: 'zalando',     name: 'Zalando',           color: ['#ff6900', '#5c2600'], chip: 'shopping',  logo: null, tile: { bg: '#FF6900', fg: '#fff', letter: 'Z' }, slugs: ['zalando-uk', 'zalando-germany', 'zalando-france'], delivers: 'code', region: ['Germany', 'France', 'UK'], about: 'brand_about_zalando' },
  { key: 'ikea',        name: 'IKEA',              color: ['#0058a3', '#00213d'], chip: 'shopping',  logo: null, tile: { bg: '#0058A3', fg: '#fff', letter: 'I' }, slugs: ['ikea-us', 'ikea-germany', 'ikea-france'], delivers: 'code', region: ['USA', 'Germany', 'France'], about: 'brand_about_ikea' },
  { key: 'flixbus',     name: 'FlixBus',           color: ['#73d700', '#2a5000'], chip: 'travel',    logo: '/logos/flixbus.png', logoPlate: '#73D700', tile: { bg: '#73D700', fg: '#23212B', letter: 'F' }, slugs: ['flixbus-international'], delivers: 'code', region: ['Germany'], about: 'brand_about_flixbus' },
  { key: 'lyft',        name: 'Lyft',              color: ['#ff00bf', '#5c0045'], chip: 'travel',    logo: null, tile: { bg: '#FF00BF', fg: '#fff', letter: 'L' }, slugs: ['lyft-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_lyft' },
  { key: 'istore',      name: 'iStore',            color: ['#3a3744', '#000000'], chip: 'electronics', logo: '/logos/istore.jpg', logoPlate: 'fill', tile: { bg: '#000000', fg: '#fff', letter: 'i' }, slugs: ['istore-nigeria'], delivers: 'code', region: ['Nigeria'], about: 'brand_about_istore' },
  // v1.11 part 1 (Holiday gifts): 17 brands in the existing categories. Logos: Battle.net, PUBG, Paramount+, Deezer,
  // Fandango, Instacart, Deliveroo, Just Eat, Target and Etsy draw their simple-icons glyph (lib/brandIcons.js); the rest
  // (Xbox Game Pass, Meta Quest, Subway, LEGO, Eurostar, Global Hotel Card, GAME) keep their letter tile until a logo file
  // is added in public/logos. Each card and tile carries the brand colour (gradient first stop = tile.bg, second a dark
  // shade), the letter white unless the colour is light (PUBG, Deliveroo: ink). delivers 'code' for all, to confirm on a
  // first real purchase as in v1.8.0. Game Pass is the Ultimate tier only (one slug, so the value pills stay distinct).
  { key: 'battlenet',   name: 'Battle.net',        color: ['#4381c3', '#183048'], chip: 'games',     logo: null, tile: { bg: '#4381C3', fg: '#fff', letter: 'B' }, slugs: ['battle_net-usa', 'blizzard-battle_net-uk-united-kingdom'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_battlenet' },
  { key: 'gamepass',    name: 'Xbox Game Pass',    color: ['#0b4d0b', '#031a03'], chip: 'games',     logo: '/logos/gamepass.png', tile: { bg: '#0B4D0B', fg: '#fff', letter: 'G' }, slugs: ['xbox-game-pass-ultimate-uk'], delivers: 'code', region: ['UK'], about: 'brand_about_gamepass' },
  { key: 'metaquest',   name: 'Meta Quest',        color: ['#0081fb', '#00305d'], chip: 'games',     logo: null, tile: { bg: '#0081FB', fg: '#fff', letter: 'M' }, slugs: ['meta-quest-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_metaquest' },
  { key: 'pubg',        name: 'PUBG Mobile',       color: ['#f4b942', '#5a4418'], chip: 'games',     logo: null, tile: { bg: '#F4B942', fg: '#23212B', letter: 'P' }, slugs: ['pubg-mobile'], delivers: 'code', region: ['USA'], about: 'brand_about_pubg' },
  { key: 'paramount',   name: 'Paramount+',        color: ['#0064ff', '#00255e'], chip: 'streaming', logo: null, tile: { bg: '#0064FF', fg: '#fff', letter: 'P' }, slugs: ['cbsi-paramount-plus-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_paramount' },
  { key: 'deezer',      name: 'Deezer',            color: ['#a238ff', '#3c155e'], chip: 'streaming', logo: null, tile: { bg: '#A238FF', fg: '#fff', letter: 'D' }, slugs: ['deezer-premium-gift-card-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_deezer' },
  { key: 'fandango',    name: 'Fandango',          color: ['#ff7300', '#5e2b00'], chip: 'streaming', logo: null, tile: { bg: '#FF7300', fg: '#fff', letter: 'F' }, slugs: ['fandango-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_fandango' },
  { key: 'instacart',   name: 'Instacart',         color: ['#43b02a', '#194110'], chip: 'food',      logo: null, tile: { bg: '#43B02A', fg: '#fff', letter: 'I' }, slugs: ['instacart-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_instacart' },
  { key: 'subway',      name: 'Subway',            color: ['#008c15', '#003408'], chip: 'food',      logo: '/logos/subway.png', tile: { bg: '#008C15', fg: '#fff', letter: 'S' }, slugs: ['subway-usa', 'subway_-gift-card-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_subway' },
  { key: 'deliveroo',   name: 'Deliveroo',         color: ['#00ccbc', '#004b46'], chip: 'food',      logo: null, tile: { bg: '#00CCBC', fg: '#23212B', letter: 'D' }, slugs: ['deliveroo-uk'], delivers: 'code', region: ['UK'], about: 'brand_about_deliveroo' },
  { key: 'justeat',     name: 'Just Eat',          color: ['#ff8000', '#5e2f00'], chip: 'food',      logo: null, tile: { bg: '#FF8000', fg: '#fff', letter: 'J' }, slugs: ['just-eat-uk'], delivers: 'code', region: ['UK'], about: 'brand_about_justeat' },
  { key: 'target',      name: 'Target',            color: ['#cc0000', '#4b0000'], chip: 'shopping',  logo: null, tile: { bg: '#CC0000', fg: '#fff', letter: 'T' }, slugs: ['target-usa'], delivers: 'code', region: ['USA'], about: 'brand_about_target' },
  { key: 'etsy',        name: 'Etsy',              color: ['#f16521', '#59250c'], chip: 'shopping',  logo: null, tile: { bg: '#F16521', fg: '#fff', letter: 'E' }, slugs: ['etsy-usa', 'etsy-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_etsy' },
  { key: 'lego',        name: 'LEGO',              color: ['#d01012', '#4d0607'], chip: 'shopping',  logo: '/logos/lego.png', logoPlate: 'fill', tile: { bg: '#D01012', fg: '#fff', letter: 'L' }, slugs: ['lego-uk-united-kingdom'], delivers: 'code', region: ['UK'], about: 'brand_about_lego' },
  { key: 'eurostar',    name: 'Eurostar',          color: ['#00286a', '#000f27'], chip: 'travel',    logo: '/logos/eurostar.png', logoPlate: 'fill', tile: { bg: '#00286A', fg: '#fff', letter: 'E' }, slugs: ['eurostar-uk'], delivers: 'code', region: ['UK'], about: 'brand_about_eurostar' },
  { key: 'globalhotel', name: 'Global Hotel Card', color: ['#00355f', '#001423'], chip: 'travel',    logo: null, tile: { bg: '#00355F', fg: '#fff', letter: 'G' }, slugs: ['global-hotel-card-usa', 'global-hotel-card-uk'], delivers: 'code', region: ['USA', 'UK'], about: 'brand_about_globalhotel' },
  { key: 'game',        name: 'GAME',              color: ['#7b2d8e', '#2e1135'], chip: 'electronics', logo: '/logos/game.png', logoFit: 'wide', tile: { bg: '#7B2D8E', fg: '#fff', letter: 'G' }, slugs: ['game-united-kingdom'], delivers: 'code', region: ['UK'], about: 'brand_about_game' },
]

// About this card (Goal Details): about = i18n key of the one-line description; delivers = what the shop sends
// ('code' | 'pin' = card number + PIN | 'link' | 'instore' = a code shown at the shop's counter, never online);
// region = the versions it sells (USA, Europe, Germany, France, UK, Nigeria; the live catalogue
// decides what shows: catalogBrands().regions). Airbnb, Discord, Flightgift and
// Disney: the shop's product data does not state the delivery form, so these follow the brand sheet (9 Nov).
// Chip order on the Catalog screen, after All. A chip shows only when a visible brand uses it (Catalog usedChips).
export const CHIPS = ['electronics', 'tools', 'games', 'travel', 'shopping', 'streaming', 'food']
// The five categories before v1.6.0. The Full set badge stays on these (nobody needs an Electronics card for a badge
// they were close to), and quests use them while the live catalogue is not loaded (it says nothing about what is sold).
export const CLASSIC_CHIPS = ['games', 'travel', 'shopping', 'streaming', 'food']
// The categories a quest may ask for: chips with at least one visible brand in the live catalogue (a chip whose
// brands are all pending, out of stock or withdrawn is skipped), else CLASSIC_CHIPS. Pure form for tests: shownChips.
export const shownChips = (brands, fromServer) => (fromServer ? CHIPS.filter((c) => brands.some((b) => b.chip === c)) : CLASSIC_CHIPS)
export const questChips = () => (catalogFromServer() ? shownChips(catalogBrands(), true) : CLASSIC_CHIPS)
// Dibs 2.0 part 15: the 16 px icon on each category chip (ui.jsx Icon names). The "All" chip carries no icon.
// electronics -> a device (phone); tools (AI & Tools, led by VPN/password brands) -> a sparkle; the rest map to their kind.
export const CHIP_ICONS = { electronics: 'phone', tools: 'sparkle', games: 'game', travel: 'travel', shopping: 'bag', streaming: 'play', food: 'food' }

const slugOf = (item) => (item.shopUrl || '').split('/').filter(Boolean).pop() || ''

export function brandOf(item) {
  if (!item) return null
  const slug = slugOf(item)
  return BRANDS.find((b) => b.slugs.includes(slug))
    || { key: slug || item.id, name: item.name.replace(/ gift card$/i, ''), chip: 'shopping', logo: null, slugs: [slug] }
}

// Gift card background (catalogue tiles, brand sheet): the brand's two colours, top left to bottom right.
const GRAD_FALLBACK = ['#3a3744', '#1b1a20']
export function brandGrad(key) {
  const [from, to] = BRANDS.find((x) => x.key === key)?.color || GRAD_FALLBACK
  return `linear-gradient(145deg, ${from} 0%, ${to} 100%)`
}
// Dibs 2.0 part 15: the solid bottom edge under a gift tile. The brand's dark colour (the gradient's second stop) when
// known, else a neutral dark so a fallback brand still sits on an edge.
export function brandEdge(key) {
  return BRANDS.find((x) => x.key === key)?.color?.[1] || 'rgba(0, 0, 0, .45)'
}

// Card versions: USA (USD), Europe (EUR), Germany (EUR), France (EUR), UK (GBP), Nigeria (NGN), in this order.
// Germany and France are single-country cards (MediaMarkt Germany): never valid in the rest of the EU. A version is the shop's own
// product (steam-usa, steam-eur-international); what a card works with depends on the brand (Steam: the wallet
// currency; Riot: the account region; others: the store country), so Dibs never guesses it: each version carries
// the shop's line (worksWith, from the server catalogue) and the user picks.
export const REGION_ORDER = ['USA', 'Europe', 'Germany', 'France', 'UK', 'Nigeria']
const CURRENCY_OF = { USA: 'USD', Europe: 'EUR', Germany: 'EUR', France: 'EUR', UK: 'GBP', Nigeria: 'NGN' }
// Versions valid in one country only: the brand sheet says "Germany only" and "Not valid in other EU countries".
export const SINGLE_COUNTRY = ['Germany', 'France']
const regionRank = (k) => { const i = REGION_ORDER.indexOf(k); return i < 0 ? 99 : i }
const byValue = (x, y) => (Number(x.faceValue) || 0) - (Number(y.faceValue) || 0) || (x.usd ?? 0) - (y.usd ?? 0)

// The version a brand opens on: the user's saved version for that brand (Your accounts, dibs.prefs), else the version
// for the currency the user chose in Dibs (More > Preferences > Currency, lib/currency.js: USD USA, EUR Europe, GBP UK,
// NGN Nigeria; Auto chooses none), else USA, else the brand's first version. Never derived from the Nimiq Pay currency
// or the language. Choosing a currency saves nothing to Your accounts. A chip on the brand sheet only changes what is
// shown; nothing is saved from it (lib/prefs.js). A goal keeps its own version and never reads this again.
export function defaultRegion(brand) {
  const regions = brand?.regions || []
  const find = (key) => (key ? regions.find((r) => r.key === key) : null)
  return find(getPref(brand?.key)) || find(regionForCurrency(getCurrency())) || find('USA') || regions[0] || null
}
// One version of a brand by key, or the default one.
export const brandRegion = (brand, key) => brand?.regions?.find((r) => r.key === key) || defaultRegion(brand)

// Brands that have at least one item in the live catalogue.
//   regions: [{ key, currency, worksWith, items }] (items sorted by value; REGION_ORDER)
//   items:   the default version's items, so screens that show one list (tiles, Home) keep working
export function catalogBrands(all = getCatalog()) {
  const map = new Map()
  for (const raw of all) {
    // A value the shop no longer sells (lib/availability.js notSold) stays hidden, as today. An out-of-stock value is
    // KEPT and marked (_out): the tile, sheet and chips show it greyed as "Sold out for now" (sold out + Notify me,
    // spec section 0). A goal already on such a card keeps working; it gets the "not available" choices and a watch.
    if (notSold(raw, all)) continue
    const item = { ...raw, _out: raw.inStock === false }
    const b = brandOf(item)
    if (!map.has(b.key)) map.set(b.key, { ...b, byRegion: new Map() })
    const r = item.region || 'USA'
    const by = map.get(b.key).byRegion
    if (!by.has(r)) by.set(r, [])
    by.get(r).push(item)
  }
  const order = (k) => { const i = BRANDS.findIndex((b) => b.key === k); return i < 0 ? 99 : i }
  return [...map.values()]
    .map(({ byRegion, ...b }) => {
      const regions = [...byRegion.entries()]
        // soldOut: every value of this product is out of stock (stock is per product, not per value), so the whole
        // region greys together. A region with one in-stock value is not sold out.
        .map(([key, list]) => {
          const items = list.slice().sort(byValue)
          return { key, currency: items[0].currency || CURRENCY_OF[key] || null, worksWith: items.find((i) => i.worksWith)?.worksWith || null, items, soldOut: items.every((i) => i._out) }
        })
        .sort((x, y) => regionRank(x.key) - regionRank(y.key))
      const brand = { ...b, regions }
      const def = defaultRegion(brand)
      // estimated: at least one value has no live shop quote (live: false), so its price is the catalogue's
      // stored placeholder (server fallbackUsd) and is only confirmed at checkout.
      // Price line: lib/itemName.js fromText() formats items[0] in the user's language.
      // soldOut: the region the app would open on (defaultRegion) is sold out; a fully sold-out brand still gets a tile.
      return { ...brand, region: regions.map((r) => r.key), defaultRegion: def.key, items: def.items, soldOut: Boolean(def.soldOut), estimated: def.items.some((i) => i.live === false) }
    })
    .sort((a, b) => order(a.key) - order(b.key))
}

// A single value out of stock at the shop (sold out for now, not withdrawn). Pure; the Plan and Redeem screens use it
// to keep a sold-out card from reaching an order (spec: a sold-out card is never buyable).
export const itemSoldOut = (item) => item?.inStock === false

export function brandLogo(item) {
  return brandOf(item)?.logo || null
}

// A works-with line ({ en, fr, es }) in the user's language, and the sentence shown under a card's values:
// "For Steam accounts with a USD wallet. Check your account before you call dibs." Empty when unknown.
export const worksText = (t, w) => (w ? w[t.lang] || w.en || '' : '')
// A line that already ends with a period ("EE. UU.") does not get a second one from the template.
export const worksLine = (t, w) => (w ? t('works_line', { worksWith: worksText(t, w).replace(/\.\s*$/, '') }) : '')

// Catalogue search: the start of any word in the brand name, any case ("st": Steam, PlayStation Store, Starbucks;
// not Best Buy). A brand may also carry aliases (old or short names), matched the same way, so "ppq" still finds
// PayPerQ. chip: a category or 'all'.
export function filterBrands(brands, { q = '', chip = 'all' } = {}) {
  const query = String(q).trim()
  const match = query ? new RegExp(`(^|[^\\p{L}\\p{N}])${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu') : null
  const hits = (b) => match.test(b.name) || (b.aliases || []).some((a) => match.test(a))
  return brands.filter((b) => (chip === 'all' || b.chip === chip) && (!match || hits(b)))
}

// Add a preference: brands sold in more than one version (one version: nothing to choose), with their versions and
// the saved one (prefs: { [brandKey]: versionKey }).
export const prefBrands = (brands, prefs = {}) => brands
  .filter((b) => (b.regions || []).length > 1)
  .map((b) => ({ brand: b, versions: b.regions.map((r) => r.key), saved: b.regions.some((r) => r.key === prefs[b.key]) ? prefs[b.key] : null }))
