(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var RARITIES = {
    common: {
      id: 'common',
      label: '普通',
      code: 'N',
      weight: 48,
      rateText: '48%',
      badgeBg: '#EFE3D8',
      badgeColor: '#7B584A',
      cardBg: 'linear-gradient(155deg, #FFFDF9 0%, #FFEFE6 56%, #FDE2D5 100%)',
      ringColor: '#E8B8A2',
      glowColor: 'rgba(244, 174, 148, 0.34)'
    },
    rare: {
      id: 'rare',
      label: '稀有',
      code: 'R',
      weight: 28,
      rateText: '28%',
      badgeBg: '#E6E9FF',
      badgeColor: '#48529E',
      cardBg: 'linear-gradient(155deg, #F8FAFF 0%, #EAEBFF 55%, #DCEEFF 100%)',
      ringColor: '#9AA8F2',
      glowColor: 'rgba(130, 149, 245, 0.36)'
    },
    epic: {
      id: 'epic',
      label: '超稀有',
      code: 'SR',
      weight: 16,
      rateText: '16%',
      badgeBg: '#FFE7D6',
      badgeColor: '#B24B24',
      cardBg: 'linear-gradient(155deg, #FFFBF2 0%, #FFE6D4 48%, #FFD2C8 100%)',
      ringColor: '#F5976B',
      glowColor: 'rgba(245, 138, 86, 0.42)'
    },
    legend: {
      id: 'legend',
      label: '隐藏款',
      code: 'SSR',
      weight: 8,
      rateText: '8%',
      badgeBg: '#2F2654',
      badgeColor: '#FFE599',
      cardBg: 'linear-gradient(148deg, #27204A 0%, #4E3474 44%, #7A4B88 76%, #B46A8E 100%)',
      ringColor: '#FFD97A',
      glowColor: 'rgba(255, 206, 117, 0.45)',
      darkCard: true
    }
  };

  var ITEMS = [
    {
      id: 'peach-mochi',
      no: '01',
      name: '白桃奶冻',
      rarity: 'common',
      material: 'mochi',
      materialLabel: '软糯Q弹',
      shape: 'bun',
      face: 'smile',
      hasShell: true,
      shellName: '薄糖霜',
      shellStrength: 0.72,
      shellColor: 'rgba(255, 244, 238, 0.62)',
      shellEdge: 'rgba(255, 255, 255, 0.88)',
      shardColors: ['#FFF6F2', '#FFD6D0', '#FFB9B0'],
      bodyTop: '#FFDAD4',
      bodyMid: '#FFB6AE',
      bodyBottom: '#F28E88',
      rimColor: '#FFF3EE',
      cheeks: 'rgba(245, 108, 120, 0.48)',
      ink: '#633738',
      accent: '#FF9896',
      texture: 'powder',
      textureColor: 'rgba(255, 255, 255, 0.55)',
      stiffness: 1.0,
      damping: 0.88,
      quote: '软到指尖不想走，焦虑全揉成白桃霜。'
    },
    {
      id: 'caramel-puff',
      no: '02',
      name: '焦糖脆皮泡芙',
      rarity: 'common',
      material: 'crisp',
      materialLabel: '脆皮糖衣',
      shape: 'puff',
      face: 'wink',
      hasShell: true,
      shellName: '焦糖壳',
      shellStrength: 0.62,
      shellColor: 'rgba(229, 146, 54, 0.58)',
      shellEdge: 'rgba(255, 232, 186, 0.92)',
      shardColors: ['#E5963B', '#B8621E', '#FFE2AD', '#D47B2B'],
      bodyTop: '#FFE4BA',
      bodyMid: '#F3BD77',
      bodyBottom: '#D98E44',
      rimColor: '#FFF6DE',
      cheeks: 'rgba(226, 98, 72, 0.46)',
      ink: '#5A341C',
      accent: '#DF8B3B',
      texture: 'sugar',
      textureColor: 'rgba(255, 240, 200, 0.72)',
      stiffness: 1.15,
      damping: 0.86,
      quote: '喀嚓一声脆壳碎开，吵闹念头当场静音。'
    },
    {
      id: 'mint-jelly',
      no: '03',
      name: '薄荷冰晶团子',
      rarity: 'common',
      material: 'jelly',
      materialLabel: '冰透果冻',
      shape: 'drop',
      face: 'sparkle',
      hasShell: false,
      shellName: '',
      shellStrength: 1.0,
      shellColor: 'rgba(220, 255, 248, 0.42)',
      shellEdge: 'rgba(255, 255, 255, 0.75)',
      shardColors: ['#DFFBF5', '#8EE6D4'],
      bodyTop: '#C9FAF0',
      bodyMid: '#7FE0CE',
      bodyBottom: '#42B6A6',
      rimColor: '#F0FFFC',
      cheeks: 'rgba(255, 138, 152, 0.42)',
      ink: '#20524E',
      accent: '#49C3B1',
      texture: 'bubbles',
      textureColor: 'rgba(255, 255, 255, 0.6)',
      stiffness: 0.86,
      damping: 0.91,
      quote: '凉丝丝晃悠悠，按一下暑气化成气泡。'
    },
    {
      id: 'taro-velvet',
      no: '04',
      name: '香芋芝士麻薯',
      rarity: 'rare',
      material: 'velvet',
      materialLabel: '丝绒麻薯',
      shape: 'cloud',
      face: 'sleepy',
      hasShell: false,
      shellName: '',
      shellStrength: 1.0,
      shellColor: 'rgba(244, 236, 255, 0.35)',
      shellEdge: 'rgba(255, 255, 255, 0.6)',
      shardColors: ['#EFE6FF', '#C4A1F2'],
      bodyTop: '#EAD9FF',
      bodyMid: '#C3A0F2',
      bodyBottom: '#936FD0',
      rimColor: '#F9F3FF',
      cheeks: 'rgba(244, 128, 168, 0.46)',
      ink: '#482E6B',
      accent: '#A17AE0',
      texture: 'powder',
      textureColor: 'rgba(255, 250, 255, 0.62)',
      stiffness: 0.8,
      damping: 0.84,
      quote: '慢吞吞的小胖芋，陪你合法发呆十秒钟。'
    },
    {
      id: 'soda-pop',
      no: '05',
      name: '海盐波子汽水',
      rarity: 'rare',
      material: 'soda-crisp',
      materialLabel: '爆裂跳糖',
      shape: 'cat',
      face: 'surprised',
      hasShell: true,
      shellName: '跳糖冰壳',
      shellStrength: 0.56,
      shellColor: 'rgba(130, 212, 255, 0.52)',
      shellEdge: 'rgba(232, 250, 255, 0.94)',
      shardColors: ['#B6EAFF', '#58B6F5', '#FFFFFF', '#97DCFF'],
      bodyTop: '#D6F3FF',
      bodyMid: '#86CCFF',
      bodyBottom: '#4C98E8',
      rimColor: '#F4FBFF',
      cheeks: 'rgba(255, 126, 154, 0.48)',
      ink: '#1E436D',
      accent: '#4FA5F0',
      texture: 'bubbles',
      textureColor: 'rgba(255, 255, 255, 0.78)',
      stiffness: 1.05,
      damping: 0.9,
      quote: '啪啦炸开小冰晶，像刚撬开冰镇好心情。'
    },
    {
      id: 'matcha-crisp',
      no: '06',
      name: '抹茶脆脆团',
      rarity: 'rare',
      material: 'crisp',
      materialLabel: '厚壳脆皮',
      shape: 'bunny',
      face: 'cat',
      hasShell: true,
      shellName: '抹茶脆釉',
      shellStrength: 0.76,
      shellColor: 'rgba(72, 134, 62, 0.52)',
      shellEdge: 'rgba(220, 248, 198, 0.88)',
      shardColors: ['#69AE56', '#3F7D38', '#C5E8A8', '#89C872'],
      bodyTop: '#DDF2BE',
      bodyMid: '#9FD382',
      bodyBottom: '#6CA755',
      rimColor: '#F5FFE8',
      cheeks: 'rgba(244, 126, 118, 0.44)',
      ink: '#2C4E26',
      accent: '#6BA952',
      texture: 'sugar',
      textureColor: 'rgba(232, 248, 200, 0.68)',
      stiffness: 1.12,
      damping: 0.87,
      quote: '微苦回甘的厚脆糖衣，越用力捏越上头。'
    },
    {
      id: 'yuzu-amber',
      no: '07',
      name: '蜜柚琉璃布丁',
      rarity: 'epic',
      material: 'jelly-crisp',
      materialLabel: '流心琥珀',
      shape: 'pudding',
      face: 'starry',
      hasShell: true,
      shellName: '琥珀琉璃',
      shellStrength: 0.68,
      shellColor: 'rgba(255, 168, 66, 0.56)',
      shellEdge: 'rgba(255, 245, 208, 0.96)',
      shardColors: ['#FFBE57', '#F27D38', '#FFF2B8', '#FF9C52'],
      bodyTop: '#FFE3B0',
      bodyMid: '#FFA974',
      bodyBottom: '#E96F56',
      rimColor: '#FFF7E4',
      cheeks: 'rgba(238, 78, 92, 0.45)',
      ink: '#63281E',
      accent: '#F07F4F',
      texture: 'glitter',
      textureColor: 'rgba(255, 244, 198, 0.88)',
      stiffness: 0.92,
      damping: 0.92,
      quote: '捏裂琥珀那秒，空气亮成发光蜜柚酱。'
    },
    {
      id: 'galaxy-holo',
      no: '08',
      name: '星河幻彩软胶',
      rarity: 'legend',
      material: 'holo-crisp',
      materialLabel: '星辉幻胶',
      shape: 'starcloud',
      face: 'crescent',
      hasShell: true,
      shellName: '星尘幻壳',
      shellStrength: 0.64,
      shellColor: 'rgba(196, 152, 255, 0.5)',
      shellEdge: 'rgba(255, 236, 174, 0.96)',
      shardColors: ['#FFE68E', '#FF94DA', '#99B8FF', '#D5B0FF'],
      bodyTop: '#B5C5FF',
      bodyMid: '#A68CFF',
      bodyBottom: '#F28EC8',
      rimColor: '#FFF5CC',
      cheeks: 'rgba(255, 198, 130, 0.55)',
      ink: '#2D1C52',
      accent: '#FFD36E',
      texture: 'glitter',
      textureColor: 'rgba(255, 242, 186, 0.95)',
      stiffness: 0.96,
      damping: 0.91,
      quote: '隐藏款到手！烦躁碎成银河，好运回弹。'
    }
  ];

  function getItemById(id) {
    for (var i = 0; i < ITEMS.length; i += 1) {
      if (ITEMS[i].id === id) return ITEMS[i];
    }
    return ITEMS[0];
  }

  function getRarityMeta(rarityId) {
    return RARITIES[rarityId] || RARITIES.common;
  }

  function rollUnlock(unlockedIds) {
    var owned = {};
    var i;
    for (i = 0; i < unlockedIds.length; i += 1) {
      owned[unlockedIds[i]] = true;
    }
    var pool = [];
    var totalWeight = 0;
    for (i = 0; i < ITEMS.length; i += 1) {
      if (!owned[ITEMS[i].id]) {
        var r = getRarityMeta(ITEMS[i].rarity);
        pool.push({ item: ITEMS[i], weight: r.weight });
        totalWeight += r.weight;
      }
    }
    if (pool.length === 0) {
      return null;
    }
    var roll = Math.random() * totalWeight;
    var acc = 0;
    for (i = 0; i < pool.length; i += 1) {
      acc += pool[i].weight;
      if (roll <= acc) {
        return pool[i].item;
      }
    }
    return pool[pool.length - 1].item;
  }

  function buildShareText(item, unlockedCount) {
    var r = getRarityMeta(item.rarity);
    var suffix = unlockedCount ? '（图鉴 ' + unlockedCount + '/' + ITEMS.length + '）' : '';
    return '我在《脆皮捏捏屋》捏出了【' + r.label + '·' + r.code + '】' + item.name + suffix + '！「' + item.quote + '」你今天解压了吗？';
  }

  window.DecompApp.Catalog = {
    RARITIES: RARITIES,
    ITEMS: ITEMS,
    getItemById: getItemById,
    getRarityMeta: getRarityMeta,
    rollUnlock: rollUnlock,
    buildShareText: buildShareText
  };
})();
