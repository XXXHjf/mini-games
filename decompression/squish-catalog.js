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
      bodyTop: '#FFE4DF',
      bodyMid: '#FFABA6',
      bodyBottom: '#DF6C70',
      coreColor: '#FFF5F1',
      sssColor: '#FF9888',
      shadowColor: '#BE4D58',
      causticColor: '#FFB8AC',
      finish: 'matte-mochi',
      glossiness: 0.56,
      translucency: 0.62,
      viscosity: 0.72,
      jiggle: 1.05,
      burstStrength: 1.02,
      rimColor: '#FFF5F0',
      cheeks: 'rgba(240, 96, 114, 0.54)',
      ink: '#5E2E33',
      accent: '#FF8E8C',
      texture: 'powder',
      textureColor: 'rgba(255, 255, 255, 0.58)',
      stiffness: 0.94,
      damping: 0.89,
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
      shellEdge: 'rgba(255, 234, 184, 0.94)',
      shardColors: ['#E5963B', '#B8621E', '#FFE2AD', '#D47B2B'],
      bodyTop: '#FFECC6',
      bodyMid: '#F5B562',
      bodyBottom: '#C96F24',
      coreColor: '#FFF6DD',
      sssColor: '#FFA444',
      shadowColor: '#984712',
      causticColor: '#FFCC6E',
      finish: 'glossy-glaze',
      glossiness: 0.9,
      translucency: 0.68,
      viscosity: 0.42,
      jiggle: 0.95,
      burstStrength: 0.96,
      rimColor: '#FFF7DF',
      cheeks: 'rgba(224, 92, 62, 0.5)',
      ink: '#542D14',
      accent: '#DF8430',
      texture: 'sugar',
      textureColor: 'rgba(255, 242, 204, 0.78)',
      stiffness: 1.08,
      damping: 0.88,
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
      shellEdge: 'rgba(255, 255, 255, 0.78)',
      shardColors: ['#DFFBF5', '#8EE6D4'],
      bodyTop: '#DCFFF8',
      bodyMid: '#68DAC8',
      bodyBottom: '#1F9E92',
      coreColor: '#EFFFFC',
      sssColor: '#66F5DE',
      shadowColor: '#0E726B',
      causticColor: '#76FCE6',
      finish: 'clear-jelly',
      glossiness: 0.96,
      translucency: 0.9,
      viscosity: 0.28,
      jiggle: 1.32,
      burstStrength: 0.86,
      rimColor: '#F2FFFC',
      cheeks: 'rgba(255, 134, 152, 0.44)',
      ink: '#174845',
      accent: '#3CC0B0',
      texture: 'bubbles',
      textureColor: 'rgba(255, 255, 255, 0.76)',
      stiffness: 0.82,
      damping: 0.935,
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
      shellEdge: 'rgba(255, 255, 255, 0.62)',
      shardColors: ['#EFE6FF', '#C4A1F2'],
      bodyTop: '#F3E7FF',
      bodyMid: '#BF93F0',
      bodyBottom: '#7E54C2',
      coreColor: '#FFF7FF',
      sssColor: '#D498FF',
      shadowColor: '#5B3498',
      causticColor: '#D5AEFF',
      finish: 'velvet-powder',
      glossiness: 0.44,
      translucency: 0.5,
      viscosity: 0.82,
      jiggle: 0.82,
      burstStrength: 1.08,
      rimColor: '#FBF5FF',
      cheeks: 'rgba(242, 118, 166, 0.52)',
      ink: '#422466',
      accent: '#9A6CE0',
      texture: 'powder',
      textureColor: 'rgba(255, 250, 255, 0.65)',
      stiffness: 0.78,
      damping: 0.85,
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
      shellEdge: 'rgba(232, 250, 255, 0.96)',
      shardColors: ['#B6EAFF', '#58B6F5', '#FFFFFF', '#97DCFF'],
      bodyTop: '#E2F7FF',
      bodyMid: '#68C2FF',
      bodyBottom: '#2B7CD8',
      coreColor: '#F2FCFF',
      sssColor: '#66E0FF',
      shadowColor: '#1954A6',
      causticColor: '#84E6FF',
      finish: 'crystal-ice',
      glossiness: 0.97,
      translucency: 0.92,
      viscosity: 0.3,
      jiggle: 1.24,
      burstStrength: 0.88,
      rimColor: '#F4FBFF',
      cheeks: 'rgba(255, 118, 152, 0.5)',
      ink: '#173A64',
      accent: '#429DF0',
      texture: 'bubbles',
      textureColor: 'rgba(255, 255, 255, 0.84)',
      stiffness: 0.98,
      damping: 0.92,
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
      shellEdge: 'rgba(220, 248, 198, 0.9)',
      shardColors: ['#69AE56', '#3F7D38', '#C5E8A8', '#89C872'],
      bodyTop: '#E5F7C8',
      bodyMid: '#92CE6E',
      bodyBottom: '#4E8F3E',
      coreColor: '#F5FFE4',
      sssColor: '#B8EC7A',
      shadowColor: '#2F6426',
      causticColor: '#B9F07E',
      finish: 'glossy-glaze',
      glossiness: 0.84,
      translucency: 0.64,
      viscosity: 0.56,
      jiggle: 0.98,
      burstStrength: 1.04,
      rimColor: '#F5FFE8',
      cheeks: 'rgba(242, 120, 112, 0.48)',
      ink: '#254620',
      accent: '#64A64A',
      texture: 'sugar',
      textureColor: 'rgba(232, 248, 200, 0.74)',
      stiffness: 1.06,
      damping: 0.89,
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
      bodyTop: '#FFE9BA',
      bodyMid: '#FF9E56',
      bodyBottom: '#CE4E3C',
      coreColor: '#FFF5CE',
      sssColor: '#FFD15A',
      shadowColor: '#982B22',
      causticColor: '#FFD166',
      finish: 'amber-glass',
      glossiness: 0.98,
      translucency: 0.88,
      viscosity: 0.38,
      jiggle: 1.28,
      burstStrength: 0.92,
      rimColor: '#FFF7E4',
      cheeks: 'rgba(238, 72, 88, 0.48)',
      ink: '#5E2018',
      accent: '#F07644',
      texture: 'glitter',
      textureColor: 'rgba(255, 246, 202, 0.92)',
      stiffness: 0.86,
      damping: 0.93,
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
      shellEdge: 'rgba(255, 236, 174, 0.98)',
      shardColors: ['#FFE68E', '#FF94DA', '#99B8FF', '#D5B0FF'],
      bodyTop: '#C9D6FF',
      bodyMid: '#9B7EFF',
      bodyBottom: '#DB5CAE',
      coreColor: '#FDEEFF',
      sssColor: '#FF9CE4',
      shadowColor: '#5B2884',
      causticColor: '#D4A8FF',
      finish: 'holo-gel',
      glossiness: 0.95,
      translucency: 0.84,
      viscosity: 0.48,
      jiggle: 1.18,
      burstStrength: 0.96,
      rimColor: '#FFF5CC',
      cheeks: 'rgba(255, 194, 122, 0.58)',
      ink: '#29174D',
      accent: '#FFD36E',
      texture: 'glitter',
      textureColor: 'rgba(255, 244, 192, 0.96)',
      stiffness: 0.9,
      damping: 0.925,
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
