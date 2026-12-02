export interface GameCatalogItem {
  id: string;
  title: string;
  category: 'featured' | 'recent' | 'explore';
  tag?: string;
  playersOnline: string;
  expReward: number;
  coinReward: number;
  description: string;
}

export interface GiftCatalogItem {
  key: string;
  name: string;
  tab: 'Gift' | 'Package' | 'Special' | 'VIP';
  goldCost: number;
  charmExcluded?: boolean;
  surprisingEffect?: string;
  badgeGroup?: string;
}

export interface ShopItem {
  key: string;
  name: string;
  tab:
    | 'Relationship'
    | 'Decorations'
    | 'Voice Room'
    | 'Room Decor'
    | 'Items'
    | 'Gold Shop';
  subType:
    | 'token'
    | 'ring'
    | 'frame'
    | 'mount'
    | 'bubble'
    | 'effect'
    | 'room_bg'
    | 'room_decor'
    | 'supply'
    | 'gold_pack'
    | 'coin_pack';
  currency: 'gold' | 'orange' | 'blue' | 'inr' | 'activity';
  price: number;
  displayPrice: string;
  goldBonus?: number;
  coinBonus?: number;
  extraGold?: number;
  badgeText?: string;
  note: string;
}

export interface DailyCheckinRewardItem {
  day: number;
  title: string;
  rewardLabel: string;
  orangeCoins: number;
  gold: number;
  blueCoins: number;
  exp: number;
  uniqueItemKey?: string;
  uniqueItemName?: string;
  uniqueItemCategory?: string;
}

export interface RoomDecorCatalogItem {
  key: string;
  name: string;
  category: 'Seating' | 'Lighting' | 'Tech' | 'Nature' | 'Romance';
  starterUnlocked: boolean;
  shopItemKey?: string;
  defaultColor: string;
  footprintRadius: number;
  description: string;
}

export interface TaskItem {
  key: string;
  group: 'Daily' | 'Growth' | 'Family';
  title: string;
  progressText: string;
  activenessGain: number;
  rewardText: string;
  coinReward: number;
  goldReward: number;
  expReward: number;
  goView?: 'home' | 'voice' | 'chats' | 'shop';
}

export interface ActivenessChestItem {
  key: string;
  group: 'Daily' | 'Family';
  milestone: number;
  rewardText: string;
  coinReward: number;
  goldReward: number;
  expReward: number;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'mic_grab',
    title: 'Mic Grab',
    category: 'recent',
    playersOnline: 'Voice Sing-Off',
    expReward: 45,
    coinReward: 30,
    description: 'Fast-paced lyric grab & singing showdown on live voice mics.',
  },
  {
    id: 'oh_my_card',
    title: 'Oh My Card',
    category: 'recent',
    playersOnline: '4P Card Table',
    expReward: 40,
    coinReward: 25,
    description: 'Draw action cards, counter rivals, and clear your hand first.',
  },
  {
    id: 'petrol_pump',
    title: 'Petrol Pump Simulator',
    category: 'featured',
    tag: 'Featured',
    playersOnline: 'Arcade Sim',
    expReward: 60,
    coinReward: 45,
    description: 'Fuel arriving vehicles fast, manage nozzles, and beat the shift timer.',
  },
  {
    id: 'whos_the_spy',
    title: "Who's the Spy",
    category: 'featured',
    tag: 'Hot',
    playersOnline: '6-8 Players',
    expReward: 55,
    coinReward: 35,
    description: 'Give subtle one-line clues and vote out the undercover spy.',
  },
  {
    id: 'paint_to_hide',
    title: 'Paint to Hide',
    category: 'featured',
    tag: 'New',
    playersOnline: 'Color Tag',
    expReward: 65,
    coinReward: 50,
    description: 'Blend into matching color tiles before the seeker spots you.',
  },
  {
    id: 'tricksters_cafe',
    title: "Trickster's Cafe",
    category: 'explore',
    playersOnline: 'Bluff & Serve',
    expReward: 35,
    coinReward: 25,
    description: 'Outsmart bluffing patrons across themed cafe rounds.',
  },
  {
    id: 'hide_and_seek',
    title: 'Hide And Seek',
    category: 'explore',
    playersOnline: 'Prop Hunt',
    expReward: 45,
    coinReward: 30,
    description: 'Transform into room props and survive the countdown.',
  },
  {
    id: 'space_werewolf',
    title: 'Space Werewolf',
    category: 'explore',
    playersOnline: 'Social Deduction',
    expReward: 70,
    coinReward: 50,
    description: 'Complete starship tasks and eject impostors during meetings.',
  },
  {
    id: 'ludo',
    title: 'Ludo Live 4P',
    category: 'explore',
    tag: 'Live 4P',
    playersOnline: '4P Board · Voice & Coins',
    expReward: 50,
    coinReward: 35,
    description: '4 real players battle live on the 15x15 Ludo board with Voice Chat, Table Gifts & Free or Coin Wagers.',
  },
  {
    id: 'guess_my_drawing',
    title: 'Guess My Drawing',
    category: 'explore',
    playersOnline: 'Sketch & Guess',
    expReward: 50,
    coinReward: 35,
    description: 'Draw prompts on the live canvas while squadmates guess fast.',
  },
  {
    id: 'crazy_alpaca',
    title: 'Crazy Alpaca',
    category: 'explore',
    playersOnline: 'Party Dash',
    expReward: 35,
    coinReward: 20,
    description: 'Knock rivals off the floating stage in quick rounds.',
  },
  {
    id: 'jackaroo',
    title: 'Jackaroo',
    category: 'explore',
    playersOnline: '2v2 Strategy',
    expReward: 55,
    coinReward: 40,
    description: 'Play strategic cards to guide marbles into your base.',
  },
  {
    id: 'survival_challenge',
    title: 'Survival Challenge',
    category: 'explore',
    playersOnline: 'Red Light · Green Light',
    expReward: 50,
    coinReward: 40,
    description: 'Sprint on Green Light and freeze instantly on Red Light.',
  },
  {
    id: 'video_room',
    title: 'Video Room',
    category: 'explore',
    playersOnline: 'Live Watch Party',
    expReward: 30,
    coinReward: 20,
    description: 'Hang out, drop gifts, and react together with friends.',
  },
  {
    id: 'bingo',
    title: 'Bingo',
    category: 'explore',
    tag: 'New',
    playersOnline: 'Number Call',
    expReward: 50,
    coinReward: 45,
    description: 'Use free power-ups to complete 5-in-a-row Bingo lines.',
  },
  {
    id: 'liars_party',
    title: "Liar's Party",
    category: 'featured',
    tag: 'Party',
    playersOnline: '4P Bluff Table',
    expReward: 65,
    coinReward: 50,
    description: 'Play mystery cards face-down, bluff your squad, and call out liars.',
  },
  {
    id: 'pool',
    title: 'Pool',
    category: 'explore',
    playersOnline: '8-Ball Duel',
    expReward: 45,
    coinReward: 35,
    description: 'Line up bank shots, sink solids or stripes, and pocket the 8-ball.',
  },
  {
    id: 'spin',
    title: 'Spin',
    category: 'explore',
    playersOnline: 'Lucky Wheel',
    expReward: 35,
    coinReward: 30,
    description: 'Spin the party bottle or prize wheel for instant dares and coin drops.',
  },
  {
    id: 'duelo',
    title: 'Duelo',
    category: 'explore',
    tag: 'Live',
    playersOnline: '1v1 Quick Match',
    expReward: 55,
    coinReward: 45,
    description: 'Challenge nearby online players to a fast head-to-head duel.',
  },
  {
    id: 'farm_simulator',
    title: 'Farm Simulator',
    category: 'explore',
    tag: 'New Crops',
    playersOnline: 'Cozy Harvest',
    expReward: 50,
    coinReward: 40,
    description: 'Plant crops, feed friendly cows, and harvest golden coins.',
  },
  {
    id: 'food_rush',
    title: 'Food Rush',
    category: 'explore',
    tag: 'Season Upgrade',
    playersOnline: 'Kitchen Dash',
    expReward: 45,
    coinReward: 35,
    description: 'Serve hot dishes fast to keep hungry customers happy.',
  },
  {
    id: 'prank_simulator',
    title: 'Prank Simulator',
    category: 'explore',
    playersOnline: 'Party Fun',
    expReward: 35,
    coinReward: 25,
    description: 'Pull cheeky pranks on your squad without getting spotted.',
  },
  {
    id: 'dont_get_caught',
    title: "Don't Get Caught",
    category: 'explore',
    playersOnline: 'Stealth Escape',
    expReward: 55,
    coinReward: 40,
    description: 'Sneak past guards, grab treasure keys, and slip out cleanly.',
  },
  {
    id: 'brain_challenge',
    title: 'Brain Challenge',
    category: 'explore',
    playersOnline: 'Quick Quiz',
    expReward: 45,
    coinReward: 35,
    description: 'Beat rival squads in rapid-fire trivia and puzzle rounds.',
  },
];

export const GIFT_CATALOG: GiftCatalogItem[] = [
  {key: 'like', name: 'Like', tab: 'Gift', goldCost: 5},
  {key: 'roses', name: 'Roses', tab: 'Gift', goldCost: 10},
  {key: 'samosa', name: 'Samosa', tab: 'Gift', goldCost: 15},
  {key: 'flower', name: 'Flower', tab: 'Gift', goldCost: 15},
  {key: 'ice_cream', name: 'Ice Cream', tab: 'Gift', goldCost: 20},
  {key: 'bubble_tea', name: 'Bubble Tea', tab: 'Gift', goldCost: 25},
  {key: 'love_letter', name: 'Love Letter', tab: 'Gift', goldCost: 30},
  {key: 'finger_heart', name: 'Finger Heart', tab: 'Gift', goldCost: 40},
  {key: 'lucky_star', name: 'Lucky Star', tab: 'Gift', goldCost: 50},
  {key: 'colorful_diya', name: 'Colorful Diya', tab: 'Gift', goldCost: 60},
  {key: 'golden_rose', name: 'Golden Rose', tab: 'Gift', goldCost: 100},
  {key: 'flower_basket', name: 'Flower Basket', tab: 'Gift', goldCost: 120},
  {key: 'moon_pillow', name: 'Moon Pillow', tab: 'Gift', goldCost: 150},
  {key: 'kiss', name: 'Kiss', tab: 'Gift', goldCost: 200, badgeGroup: 'Romance'},
  {key: 'diamond', name: 'Diamond', tab: 'Gift', goldCost: 300},
  {key: 'weplay_star', name: 'WePlay Star', tab: 'Package', goldCost: 50},
  {key: 'bingo_candy', name: 'Bingo Candy', tab: 'Package', goldCost: 25},
  {key: 'lucky_box', name: 'Lucky Box', tab: 'Package', goldCost: 100, surprisingEffect: 'Bonus Gold Surprise'},
  {key: 'mutation_potion', name: 'Mutation Potion Gift Box', tab: 'Package', goldCost: 120, surprisingEffect: 'Mystery Effect'},
  {key: 'pandora_box', name: 'Pandora Blind Box', tab: 'Package', goldCost: 250, surprisingEffect: 'Rare Drop Chance'},
  {key: 'fireworks', name: 'Fireworks', tab: 'Special', goldCost: 500, badgeGroup: 'Fireworks Fan'},
  {key: 'peacock_rangoli', name: 'Peacock Rangoli', tab: 'Special', goldCost: 350},
  {key: 'dream_blossoms', name: 'Dream Blossoms', tab: 'Special', goldCost: 400, badgeGroup: 'Starry Night'},
  {key: 'wish_bottle', name: 'Wish Bottle', tab: 'Special', goldCost: 450},
  {key: 'poop', name: 'Prank Poop', tab: 'Special', goldCost: 20, charmExcluded: true, surprisingEffect: 'Cheeky Prank (-Charm excluded)'},
  {key: 'motorcycle', name: 'Motorcycle', tab: 'VIP', goldCost: 1500, badgeGroup: 'Sports Car Fan'},
  {key: 'sacred_crown', name: 'Sacred Crown', tab: 'VIP', goldCost: 2500, badgeGroup: 'Castle Owner'},
  {key: 'starlight_park', name: 'Starlight Park', tab: 'VIP', goldCost: 4000, badgeGroup: 'Galactic Fairyland'},
  {key: 'luxury_cruise', name: 'Luxury Cruise Ship', tab: 'VIP', goldCost: 5000, badgeGroup: 'Galactic Fairyland'},
];

export const GIFT_BADGES = [
  {name: 'Fireworks Fan', requirement: 'Send or collect Fireworks sets', unlocked: true},
  {name: 'Sports Car Fan', requirement: 'Collect Motorcycle & Supercar gifts', unlocked: true},
  {name: 'Castle Owner', requirement: 'Collect Sacred Crown & Castle drops', unlocked: false},
  {name: 'Starry Night', requirement: 'Reach 100+ Stars with Dream Blossoms', unlocked: true},
  {name: 'Galactic Fairyland', requirement: 'Collect Starlight Park & Cruise Ship', unlocked: false},
];

export const CHARM_LEVEL_LADDER = [
  {threshold: 1000, label: '1,000', icon: 'Yellow Star'},
  {threshold: 4000, label: '4,000', icon: 'Double Star'},
  {threshold: 12000, label: '12k', icon: 'Emerald Star'},
  {threshold: 30000, label: '30k', icon: 'Sapphire Diamond'},
  {threshold: 80000, label: '80k', icon: 'Ruby Diamond'},
  {threshold: 160000, label: '160k', icon: 'Royal Diamond'},
  {threshold: 300000, label: '300k', icon: 'Silver Crown'},
  {threshold: 500000, label: '500k', icon: 'Gold Crown'},
  {threshold: 1000000, label: '1m', icon: 'Imperial Crown'},
  {threshold: 3500000, label: '3.5m', icon: 'Celestial Crown'},
  {threshold: 12000000, label: '12m', icon: 'Mythic Crown'},
  {threshold: 86000000, label: '86m', icon: 'Eternal Crown'},
  {threshold: 360000000, label: '360m', icon: 'Supreme Crown'},
];

export const ABOUT_GIFT_RULES = [
  {
    title: '1. Gifts & Charm (5 Gold = 1 Charm)',
    body: 'Recipients earn Charm points proportional to gift value at 5 Gold = 1 Charm (special prank items excluded).',
  },
  {
    title: '2. Gifts & Gold Reward (Up to 5x)',
    body: 'Sending gifts worth 100 Gold or more can drop a surprise Gold reward for the recipient up to 5x the gift value.',
  },
  {
    title: '3. Collect Stars to Unlock Outfits',
    body: 'Earn up to 3 Stars per gift batch (1–9: 1 Star, 10–29: 2 Stars, 30+: 3 Stars). Milestones: 100 Stars (30-day Star Catcher title), 500 Stars (Twinkling Starlight Wall Decor), 1,000 Stars (Starlight Drizzle Wall + permanent Dream Weaver title).',
  },
  {
    title: '4. Surprising Gifts',
    body: 'Special mystery gift boxes may trigger rare item drops, Gold bonuses, or playful Charm effects.',
  },
  {
    title: '5. Send Privately',
    body: 'Private mode increases the recipient Charm score without boosting Guard points or appearing on public Recent Gifts.',
  },
  {
    title: '6. Gift Badge',
    body: 'Light up exclusive Gift Badges by collecting featured sets and showcase them directly on your Profile.',
  },
  {
    title: '7. Light Up the Gift Wall',
    body: 'Send unlit gifts to illuminate the wall. The top sender for each gift occupies the upper-right showcase slot.',
  },
];

export const SHOP_ITEMS: ShopItem[] = [
  {key: 'paper_airplane', name: 'Paper Airplane', tab: 'Relationship', subType: 'token', currency: 'gold', price: 1500, displayPrice: '1,500 Gold', note: 'BFF & Bestie pairing token'},
  {key: 'friendship_bracelets', name: 'Friendship Bracelets', tab: 'Relationship', subType: 'token', currency: 'gold', price: 2000, displayPrice: '2,000 Gold', note: 'Unlock BFF slot with 1,000+ Guard'},
  {key: 'flower_ring', name: 'Flower Ring', tab: 'Relationship', subType: 'ring', currency: 'gold', price: 5200, displayPrice: '5,200 Gold', note: 'Partner & Soulmate token ring'},
  {key: 'half_ring', name: 'Half Ring', tab: 'Relationship', subType: 'ring', currency: 'gold', price: 11111, displayPrice: '11,111 Gold', note: 'Signature twin half ring'},
  {key: 'platinum_ring', name: 'Platinum Ring', tab: 'Relationship', subType: 'ring', currency: 'gold', price: 13142, displayPrice: '13,142 Gold', note: 'Forever Love milestone ring'},
  {key: 'shop_motorcycle', name: 'Motorcycle Token', tab: 'Relationship', subType: 'token', currency: 'gold', price: 15000, displayPrice: '15,000 Gold', note: 'High-tier duo pairing token'},
  {key: 'propeller_aircraft', name: 'Propeller Aircraft', tab: 'Relationship', subType: 'token', currency: 'gold', price: 50000, displayPrice: '50,000 Gold', note: 'VIP squad announcement token'},
  {key: 'castle_token', name: 'Castle Token', tab: 'Relationship', subType: 'token', currency: 'gold', price: 100000, displayPrice: '100,000 Gold', note: 'Grand partner sanctuary'},
  {key: 'magic_luxury_car', name: 'Magic Luxury Car', tab: 'Relationship', subType: 'token', currency: 'gold', price: 150000, displayPrice: '150,000 Gold', note: 'Luxury entrance showcase'},
  {key: 'crown_ring', name: 'Crown Ring', tab: 'Relationship', subType: 'ring', currency: 'gold', price: 520920, displayPrice: '520,920 Gold', note: 'Ultimate royal bond ring'},
  {key: 'paradise_castle_ring', name: 'Paradise Castle Ring', tab: 'Relationship', subType: 'ring', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Earned via seasonal events'},
  {key: 'dream_yacht_ring', name: 'Dream Yacht Ring', tab: 'Relationship', subType: 'ring', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Earned via Growth & Events'},

  // Decorations
  {key: 'frame_rainbow_unicorn', name: 'Rainbow Unicorn Frame', tab: 'Decorations', subType: 'frame', currency: 'orange', price: 600, displayPrice: '600 Orange Coins', note: 'Avatar border frame'},
  {key: 'frame_foxie', name: 'Foxie Frame', tab: 'Decorations', subType: 'frame', currency: 'orange', price: 600, displayPrice: '600 Orange Coins', note: 'Avatar border frame'},
  {key: 'frame_bubble_tea', name: 'Iced Bubble Tea Frame', tab: 'Decorations', subType: 'frame', currency: 'orange', price: 600, displayPrice: '600 Orange Coins', note: 'Avatar border frame'},
  {key: 'frame_ashu_op', name: 'ASHU OP Custom Frame', tab: 'Decorations', subType: 'frame', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Exclusive profile frame'},
  {key: 'frame_rose_scepter', name: 'Rose Scepter Frame', tab: 'Decorations', subType: 'frame', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Special event frame'},
  {key: 'mount_water_supercar', name: 'Water Supercar Mount', tab: 'Decorations', subType: 'mount', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Room entry mount showcase'},
  {key: 'bubble_chick', name: 'Chick Chat Bubble', tab: 'Decorations', subType: 'bubble', currency: 'orange', price: 300, displayPrice: '300 Orange Coins', note: 'Equip in Chats & Voice Room'},
  {key: 'bubble_neon_diamonds', name: 'Neon Diamonds Bubble', tab: 'Decorations', subType: 'bubble', currency: 'blue', price: 120, displayPrice: '120 Blue Coins (Family)', note: 'Family exclusive chat bubble'},
  {key: 'bubble_fire_dragon', name: 'Fire Dragon Bubble', tab: 'Decorations', subType: 'bubble', currency: 'blue', price: 180, displayPrice: '180 Blue Coins (Family)', note: 'Family exclusive chat bubble'},
  {key: 'effect_peak_genting', name: 'Peak of Genting Effect', tab: 'Decorations', subType: 'effect', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Profile entrance effect'},
  {key: 'effect_fire_hawk', name: 'Fire Hawk Effect', tab: 'Decorations', subType: 'effect', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Profile aura effect'},

  // Voice Room
  {key: 'bg_shining_stage', name: 'Shining Stage Room BG', tab: 'Voice Room', subType: 'room_bg', currency: 'orange', price: 750, displayPrice: '750 Orange Coins', note: 'Live Voice Room backdrop'},
  {key: 'bg_summer_breeze', name: 'Summer Breeze Room BG', tab: 'Voice Room', subType: 'room_bg', currency: 'orange', price: 750, displayPrice: '750 Orange Coins', note: 'Cozy beach Voice Room backdrop'},
  {key: 'bg_mystic_clocks', name: 'Mystic Clocks Room BG', tab: 'Voice Room', subType: 'room_bg', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Timed event room backdrop'},
  {key: 'bg_emperor_castle', name: 'Emperor Castle Room BG', tab: 'Voice Room', subType: 'room_bg', currency: 'activity', price: 0, displayPrice: 'From Activity', note: 'Royal Voice Room backdrop'},

  // 3D Room Decor (Unlockable Furniture for Cozy 3D Space)
  {key: 'decor_gaming_desk', name: 'Neon Gaming Desk', tab: 'Room Decor', subType: 'room_decor', currency: 'orange', price: 450, displayPrice: '450 Orange Coins', note: 'Dual-monitor RGB streamer desk for your 3D Space'},
  {key: 'decor_bookshelf', name: 'Oak Bookshelf', tab: 'Room Decor', subType: 'room_decor', currency: 'orange', price: 350, displayPrice: '350 Orange Coins', note: 'Warm timber bookcase with trophies & plants'},
  {key: 'decor_arcade', name: 'Retro Arcade Cabinet', tab: 'Room Decor', subType: 'room_decor', currency: 'orange', price: 650, displayPrice: '650 Orange Coins', note: 'Glowing playable 3D arcade machine prop'},
  {key: 'decor_rose_arch', name: 'Romantic Rose Arch', tab: 'Room Decor', subType: 'room_decor', currency: 'gold', price: 800, displayPrice: '800 Gold', note: 'Glowing floral arch for Hug & Kiss 3D moments'},
  {key: 'decor_king_bed', name: 'Cloud Canopy Bed', tab: 'Room Decor', subType: 'room_decor', currency: 'gold', price: 1200, displayPrice: '1,200 Gold', note: 'Plush two-tone cozy bed centerpiece'},

  // Items
  {key: 'normal_chest', name: 'Normal Supply Chest', tab: 'Items', subType: 'supply', currency: 'orange', price: 500, displayPrice: '500 Orange Coins', note: 'Grants +150 Gold & +60 EXP'},

  // Gold & Currency Shop
  {key: 'gold_pack_600', name: '600 Gold Pack', tab: 'Gold Shop', subType: 'gold_pack', currency: 'inr', price: 79, displayPrice: '$0.99 / ₹79', goldBonus: 720, extraGold: 120, badgeText: 'Extra +120', note: '600 Gold + 120 Extra + First Recharge Visitor Logbook'},
  {key: 'gold_pack_1800', name: '1,800 Gold Pack', tab: 'Gold Shop', subType: 'gold_pack', currency: 'inr', price: 249, displayPrice: '$2.99 / ₹249', goldBonus: 2160, extraGold: 360, badgeText: 'Extra +360', note: '1,800 Gold + 360 Extra bonus Gold'},
  {key: 'gold_pack_3000', name: '3,000 Gold Pack', tab: 'Gold Shop', subType: 'gold_pack', currency: 'inr', price: 499, displayPrice: '$4.99 / ₹499', goldBonus: 3600, extraGold: 600, badgeText: 'Extra +600', note: '3,000 Gold + 600 Extra bonus Gold'},
  {key: 'gold_pack_10000', name: '10,000 Gold Pack', tab: 'Gold Shop', subType: 'gold_pack', currency: 'inr', price: 1299, displayPrice: '$12.99 / ₹1,299', goldBonus: 12000, extraGold: 2000, badgeText: 'Extra +2000', note: '10,000 Gold + 2,000 Extra bonus Gold'},
  {key: 'gold_pack_50000', name: '50,000 Gold Pack', tab: 'Gold Shop', subType: 'gold_pack', currency: 'inr', price: 5999, displayPrice: '$59.99 / ₹5,999', goldBonus: 60000, extraGold: 10000, badgeText: 'Extra +10000 · Gift Broadcast', note: '50,000 Gold + 10,000 Extra + Room Gift Broadcast'},
  {key: 'orange_pack_1000', name: '1,000 Orange Coins Pouch', tab: 'Gold Shop', subType: 'coin_pack', currency: 'gold', price: 100, displayPrice: '100 Gold', coinBonus: 1000, badgeText: '+1,000 Coins', note: 'Convert 100 Gold into 1,000 Orange Coins instantly'},
  {key: 'orange_pack_5000', name: '5,000 Orange Coins Vault', tab: 'Gold Shop', subType: 'coin_pack', currency: 'gold', price: 450, displayPrice: '450 Gold', coinBonus: 5000, badgeText: '+5,000 Coins', note: 'Best-value 5,000 Orange Coins currency bundle'},
];

export const TASK_CATALOG: TaskItem[] = [
  // Daily Tasks (Reset 00:00 GMT+5.5)
  {key: 'daily_login', group: 'Daily', title: 'Daily Login', progressText: '1 / 1', activenessGain: 15, rewardText: '+60 Orange Coins · +40 EXP', coinReward: 60, goldReward: 0, expReward: 40},
  {key: 'daily_voice_room', group: 'Daily', title: 'Join Voice Room (0/60)', progressText: 'Stay in Voice Rooms', activenessGain: 20, rewardText: '+80 Orange Coins · +50 EXP', coinReward: 80, goldReward: 0, expReward: 50, goView: 'voice'},
  {key: 'daily_space_werewolf', group: 'Daily', title: 'Play Space Werewolf', progressText: 'Complete 1 round', activenessGain: 25, rewardText: '+100 Gold · +75 EXP', coinReward: 0, goldReward: 100, expReward: 75, goView: 'home'},
  {key: 'daily_whos_spy', group: 'Daily', title: "Play Who's the Spy", progressText: 'Complete 1 game', activenessGain: 20, rewardText: '+75 Orange Coins · +60 EXP', coinReward: 75, goldReward: 0, expReward: 60, goView: 'home'},
  {key: 'daily_mic_grab', group: 'Daily', title: 'Join Mic Grab', progressText: 'Complete 1 round', activenessGain: 20, rewardText: '+90 Orange Coins · +50 EXP', coinReward: 90, goldReward: 0, expReward: 50, goView: 'home'},
  {key: 'daily_oh_my_card', group: 'Daily', title: 'Clear Crazy Alpaca', progressText: 'Clear 1 game', activenessGain: 15, rewardText: '+50 Gold · +45 EXP', coinReward: 0, goldReward: 50, expReward: 45, goView: 'home'},
  {key: 'daily_happy_bingo', group: 'Daily', title: 'Happy Bingo with Free Power-ups', progressText: '1 Card', activenessGain: 15, rewardText: '+70 Orange Coins · +45 EXP', coinReward: 70, goldReward: 0, expReward: 45, goView: 'home'},
  {key: 'daily_red_light', group: 'Daily', title: 'Establish more good relations', progressText: 'Send gifts every day', activenessGain: 20, rewardText: '+80 Orange Coins · +55 EXP', coinReward: 80, goldReward: 0, expReward: 55, goView: 'chats'},

  // Growth Tasks
  {key: 'growth_charming', group: 'Growth', title: 'Charming Milestone (Reach 9,000+ Charm)', progressText: '8,357 / 9,000', activenessGain: 0, rewardText: '+300 Gold · +120 EXP', coinReward: 0, goldReward: 300, expReward: 120},
  {key: 'growth_social_butterfly', group: 'Growth', title: 'Social Butterfly (45 / 50 Friends)', progressText: '45 / 50', activenessGain: 0, rewardText: '+250 Orange Coins · +100 EXP', coinReward: 250, goldReward: 0, expReward: 100, goView: 'chats'},
  {key: 'growth_deep_love', group: 'Growth', title: 'Deep Love & Forever Love Bond', progressText: 'BFF Level 3', activenessGain: 0, rewardText: '+500 Gold · +150 EXP', coinReward: 0, goldReward: 500, expReward: 150, goView: 'voice'},
  {key: 'growth_first_attempt', group: 'Growth', title: 'First Attempt & New Challenger', progressText: 'Unlocked', activenessGain: 0, rewardText: '+200 Orange Coins · +80 EXP', coinReward: 200, goldReward: 0, expReward: 80},

  // Family Tasks
  {key: 'family_gacha_expert', group: 'Family', title: 'Gacha Expert (Family Activity)', progressText: 'RAINAKSH SQUAD', activenessGain: 30, rewardText: '+40 Blue Coins · +120 EXP', coinReward: 40, goldReward: 0, expReward: 120},
  {key: 'family_send_gifts', group: 'Family', title: 'Send Gifts in Family Group', progressText: 'Ready', activenessGain: 35, rewardText: '+50 Blue Coins · +200 Gold', coinReward: 50, goldReward: 200, expReward: 90, goView: 'chats'},
  {key: 'family_love_hope', group: 'Family', title: 'Love Family & Family Hope', progressText: 'Active Member', activenessGain: 35, rewardText: '+60 Blue Coins · +100 EXP', coinReward: 60, goldReward: 0, expReward: 100},
];

export const ACTIVENESS_CHEST_CATALOG: ActivenessChestItem[] = [
  {key: 'chest_daily_10', group: 'Daily', milestone: 10, rewardText: '+50 Orange Coins · +25 EXP', coinReward: 50, goldReward: 0, expReward: 25},
  {key: 'chest_daily_40', group: 'Daily', milestone: 40, rewardText: '+100 Orange Coins · +40 EXP', coinReward: 100, goldReward: 0, expReward: 40},
  {key: 'chest_daily_70', group: 'Daily', milestone: 70, rewardText: '+150 Gold · +60 EXP', coinReward: 0, goldReward: 150, expReward: 60},
  {key: 'chest_daily_100', group: 'Daily', milestone: 100, rewardText: '+300 Gold · +100 EXP', coinReward: 0, goldReward: 300, expReward: 100},
  {key: 'chest_family_20', group: 'Family', milestone: 20, rewardText: '+30 Blue Coins · +40 EXP', coinReward: 30, goldReward: 0, expReward: 40},
  {key: 'chest_family_60', group: 'Family', milestone: 60, rewardText: '+60 Blue Coins · +100 Gold', coinReward: 60, goldReward: 100, expReward: 60},
  {key: 'chest_family_100', group: 'Family', milestone: 100, rewardText: '+120 Blue Coins · +250 Gold', coinReward: 120, goldReward: 250, expReward: 100},
];

export const DAILY_CHECKIN_REWARDS: DailyCheckinRewardItem[] = [
  {
    day: 1,
    title: 'Welcome Spark',
    rewardLabel: '+80 Orange Coins',
    orangeCoins: 80,
    gold: 0,
    blueCoins: 0,
    exp: 35,
  },
  {
    day: 2,
    title: 'Cozy Room Decor',
    rewardLabel: 'Oak Bookshelf + 40 Coins',
    orangeCoins: 40,
    gold: 80,
    blueCoins: 0,
    exp: 40,
    uniqueItemKey: 'decor_bookshelf',
    uniqueItemName: 'Oak Bookshelf',
    uniqueItemCategory: 'room_decor',
  },
  {
    day: 3,
    title: 'Unique Streak Frame',
    rewardLabel: 'Streak Halo Frame + 100 Coins',
    orangeCoins: 100,
    gold: 0,
    blueCoins: 0,
    exp: 50,
    uniqueItemKey: 'frame_streak_halo',
    uniqueItemName: 'Streak Halo Frame',
    uniqueItemCategory: 'frame',
  },
  {
    day: 4,
    title: 'Family Coin Drop',
    rewardLabel: '+180 Coins · +80 Blue Coins',
    orangeCoins: 180,
    gold: 0,
    blueCoins: 80,
    exp: 55,
  },
  {
    day: 5,
    title: 'Treasure Chest',
    rewardLabel: '+300 Gold · +150 Coins',
    orangeCoins: 150,
    gold: 300,
    blueCoins: 0,
    exp: 65,
  },
  {
    day: 6,
    title: 'Unique 3D Room Item',
    rewardLabel: 'Retro Arcade + 250 Gold',
    orangeCoins: 0,
    gold: 250,
    blueCoins: 0,
    exp: 75,
    uniqueItemKey: 'decor_arcade',
    uniqueItemName: 'Retro Arcade Cabinet',
    uniqueItemCategory: 'room_decor',
  },
  {
    day: 7,
    title: 'Grand 7-Day Crown',
    rewardLabel: 'Golden Crown Aura + 500 Gold',
    orangeCoins: 300,
    gold: 500,
    blueCoins: 100,
    exp: 120,
    uniqueItemKey: 'frame_golden_crown_aura',
    uniqueItemName: 'Golden Crown Aura Frame',
    uniqueItemCategory: 'frame',
  },
];

export const ROOM_DECOR_CATALOG: RoomDecorCatalogItem[] = [
  {
    key: 'velvet_sofa',
    name: 'Cozy Velvet Sofa',
    category: 'Seating',
    starterUnlocked: true,
    defaultColor: '#2874F0',
    footprintRadius: 1.0,
    description: 'Plush two-seater lounge sofa with throw cushions.',
  },
  {
    key: 'coffee_table',
    name: 'Oak Coffee Table',
    category: 'Seating',
    starterUnlocked: true,
    defaultColor: '#D97706',
    footprintRadius: 0.65,
    description: 'Low rounded coffee table with warm ceramic mug.',
  },
  {
    key: 'floor_lamp',
    name: 'Warm Floor Lamp',
    category: 'Lighting',
    starterUnlocked: true,
    defaultColor: '#FFE500',
    footprintRadius: 0.4,
    description: 'Standing brass lamp casting a gentle cozy glow.',
  },
  {
    key: 'monstera_plant',
    name: 'Monstera Planter',
    category: 'Nature',
    starterUnlocked: true,
    defaultColor: '#16A34A',
    footprintRadius: 0.45,
    description: 'Lush potted indoor greenery in a ceramic pot.',
  },
  {
    key: 'cozy_rug',
    name: 'Woven Pastel Rug',
    category: 'Seating',
    starterUnlocked: true,
    defaultColor: '#E0E7FF',
    footprintRadius: 1.3,
    description: 'Soft patterned floor rug anchoring the living zone.',
  },
  {
    key: 'decor_gaming_desk',
    name: 'Neon Gaming Desk',
    category: 'Tech',
    starterUnlocked: false,
    shopItemKey: 'decor_gaming_desk',
    defaultColor: '#38BDF8',
    footprintRadius: 0.9,
    description: 'Dual-monitor RGB battlestation desk.',
  },
  {
    key: 'decor_bookshelf',
    name: 'Oak Bookshelf',
    category: 'Seating',
    starterUnlocked: false,
    shopItemKey: 'decor_bookshelf',
    defaultColor: '#B45309',
    footprintRadius: 0.7,
    description: 'Layered shelf stocked with books and trophies.',
  },
  {
    key: 'decor_arcade',
    name: 'Retro Arcade Cabinet',
    category: 'Tech',
    starterUnlocked: false,
    shopItemKey: 'decor_arcade',
    defaultColor: '#FB641B',
    footprintRadius: 0.6,
    description: 'Glowing classic arcade cabinet for game nights.',
  },
  {
    key: 'decor_rose_arch',
    name: 'Romantic Rose Arch',
    category: 'Romance',
    starterUnlocked: false,
    shopItemKey: 'decor_rose_arch',
    defaultColor: '#EC4899',
    footprintRadius: 1.0,
    description: 'Floral lighted arch for couple photos & hugs.',
  },
  {
    key: 'decor_king_bed',
    name: 'Cloud Canopy Bed',
    category: 'Romance',
    starterUnlocked: false,
    shopItemKey: 'decor_king_bed',
    defaultColor: '#8B5CF6',
    footprintRadius: 1.2,
    description: 'Plush twin-pillow bed with soft duvet.',
  },
];

export const DEFAULT_ROOM_LAYOUT = [
  {instanceId: 'dec_rug_1', decorKey: 'cozy_rug', x: 0, z: 0.1, rotationY: 0, colorHex: '#DBEAFE'},
  {instanceId: 'dec_sofa_1', decorKey: 'velvet_sofa', x: 0, z: -2.3, rotationY: 0, colorHex: '#2874F0'},
  {instanceId: 'dec_table_1', decorKey: 'coffee_table', x: 0, z: -0.95, rotationY: 0, colorHex: '#D97706'},
  {instanceId: 'dec_lamp_1', decorKey: 'floor_lamp', x: -2.2, z: -2.4, rotationY: 0.4, colorHex: '#FFE500'},
  {instanceId: 'dec_plant_1', decorKey: 'monstera_plant', x: 2.35, z: -2.35, rotationY: 0, colorHex: '#16A34A'},
];
