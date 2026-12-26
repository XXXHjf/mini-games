(function () {
  'use strict';

  if (!window.ChoiceTest) {
    window.ChoiceTest = {};
  }

  var AXES = [
    { id: 'risk', label: '搞钱胆量', negLabel: '稳健派', posLabel: '冲锋派', color: '#FF5C35' },
    { id: 'impulse', label: '脑热指数', negLabel: '算计派', posLabel: '即兴派', color: '#FFB800' },
    { id: 'social', label: '工位社交', negLabel: '省电派', posLabel: '外放派', color: '#00C2A8' }
  ];

  // 12道打工人/搞钱/生活方式二选一自嘲题（不含真实投资建议、真实股票代码或公司名）
  var QUESTIONS = [
    {
      id: 'chase-or-nap',
      axis: 'risk',
      featured: true,
      prompt: '面对波动，你的第一本能是？',
      hookTopic: '面对波动那题',
      choices: [
        { text: '追涨杀跌冲', sub: '刺激才是刚需', weights: { risk: 2 } },
        { text: '躺平吃息苟', sub: '睡好比啥都强', weights: { risk: -2 } }
      ]
    },
    {
      id: 'side-hustle',
      axis: 'risk',
      prompt: '朋友拉你周末折腾个新副业',
      hookTopic: '朋友拉副业那题',
      choices: [
        { text: '先冲再说', sub: '错过容易拍大腿', weights: { risk: 2 } },
        { text: '我先围观', sub: '成了记得带我', weights: { risk: -2 } }
      ]
    },
    {
      id: 'boss-pie',
      axis: 'risk',
      prompt: '领导画大饼说年底翻倍',
      hookTopic: '领导画大饼那题',
      choices: [
        { text: '再信一次', sub: '万一真兑现呢', weights: { risk: 2 } },
        { text: '准点下班', sub: '饼画再圆不顶饿', weights: { risk: -2 } }
      ]
    },
    {
      id: 'job-offer',
      axis: 'risk',
      prompt: '新机会二选一，哪个更上头？',
      hookTopic: '新机会二选一那题',
      choices: [
        { text: '高波动拼一把', sub: '赌一把大的', weights: { risk: 2 } },
        { text: '稳岗不折腾', sub: '命和头发更贵', weights: { risk: -2 } }
      ]
    },
    {
      id: 'late-night-cart',
      axis: 'impulse',
      prompt: '凌晨两点刷到巨心动好物',
      hookTopic: '凌晨两点购物车那题',
      choices: [
        { text: '闭眼直接冲', sub: '早买早快乐', weights: { impulse: 2 } },
        { text: '先放购物车', sub: '天亮再清醒', weights: { impulse: -2 } }
      ]
    },
    {
      id: 'flash-trip',
      axis: 'impulse',
      prompt: '突然多出三天假，怎么过？',
      hookTopic: '三天假期那题',
      choices: [
        { text: '拎包就出发', sub: '攻略边走边想', weights: { impulse: 2 } },
        { text: '宅家列计划', sub: '出门太耗电量', weights: { impulse: -2 } }
      ]
    },
    {
      id: 'alarm-snooze',
      axis: 'impulse',
      prompt: '早上闹钟响了第一遍',
      hookTopic: '早起闹钟那题',
      choices: [
        { text: '再睡五分钟', sub: '极限卡点王者', weights: { impulse: 2 } },
        { text: '秒起去洗漱', sub: '掌控感拉满', weights: { impulse: -2 } }
      ]
    },
    {
      id: 'delivery-coupon',
      axis: 'impulse',
      prompt: '点外卖差一点点就能满减',
      hookTopic: '外卖凑满减那题',
      choices: [
        { text: '随手加个蛋', sub: '开心别算太细', weights: { impulse: 2 } },
        { text: '算到最划算', sub: '数学课没白上', weights: { impulse: -2 } }
      ]
    },
    {
      id: 'friday-dinner',
      axis: 'social',
      prompt: '周五傍晚突然喊部门聚餐',
      hookTopic: '周五部门聚餐那题',
      choices: [
        { text: '冲去吃回本', sub: '顺便听点八卦', weights: { social: 2 } },
        { text: '婉拒快跑路', sub: '沙发正在喊我', weights: { social: -2 } }
      ]
    },
    {
      id: 'elevator-boss',
      axis: 'social',
      prompt: '电梯里刚好只剩你和老板',
      hookTopic: '电梯偶遇老板那题',
      choices: [
        { text: '主动唠两句', sub: '刷波存在感', weights: { social: 2 } },
        { text: '盯紧楼层号', sub: '耳机是防弹衣', weights: { social: -2 } }
      ]
    },
    {
      id: 'work-ping',
      axis: 'social',
      prompt: '下班后工作群突然@所有人',
      hookTopic: '下班群里@所有人那题',
      choices: [
        { text: '秒回已收到', sub: '靠谱氛围组', weights: { social: 2 } },
        { text: '明天再开机', sub: '灵魂已离线', weights: { social: -2 } }
      ]
    },
    {
      id: 'share-meme',
      axis: 'social',
      prompt: '刷到一条巨好笑的打工梗',
      hookTopic: '刷到打工梗那题',
      choices: [
        { text: '火速甩群里', sub: '快乐必须传染', weights: { social: 2 } },
        { text: '默默点收藏', sub: '自己乐就够了', weights: { social: -2 } }
      ]
    }
  ];

  // 10种人格结果：8种主轴组合 + 2种特殊彩蛋
  var ARCHETYPES = {
    '+++': {
      id: 'surge-surfer',
      key: '+++',
      title: '风口冲浪搭子',
      kicker: '冲锋 × 即兴 × 外放',
      tags: ['搞钱莽夫', '气氛永动机', '先冲再想'],
      quote: '你不是怕错过风口，你是怕大家在浪头上蹦迪的时候没喊你。',
      rarity: '8.4%',
      accent: '#FF5C35',
      secondary: '#FFD166',
      theme: 'surge',
      symbol: 'bolt'
    },
    '++-': {
      id: 'solo-gambler',
      key: '++-',
      title: '深夜梭哈独狼',
      kicker: '冲锋 × 即兴 × 省电',
      tags: ['独行玩家', '一秒上头', '闷声折腾'],
      quote: '白天工位一句话不说，晚上一个人把心跳拉到像在闯关。',
      rarity: '6.9%',
      accent: '#FF477E',
      secondary: '#FFB800',
      theme: 'solo',
      symbol: 'moon'
    },
    '+-+': {
      id: 'office-director',
      key: '+-+',
      title: '工位画饼操盘手',
      kicker: '冲锋 × 算计 × 外放',
      tags: ['格局拉满', '嘴强王者', '精算野心'],
      quote: '嘴上喊着把格局打开，心里早把退路和台阶都量好了尺寸。',
      rarity: '10.2%',
      accent: '#FF8800',
      secondary: '#00C2A8',
      theme: 'director',
      symbol: 'crown'
    },
    '+--': {
      id: 'silent-shark',
      key: '+--',
      title: '冷面闷声狠人',
      kicker: '冲锋 × 算计 × 省电',
      tags: ['人狠话少', '暗中发力', '算准出手'],
      quote: '群里从不接龙表决心，真要出手的时候，连波动都得给你让路。',
      rarity: '5.8%',
      accent: '#E63946',
      secondary: '#4CC9F0',
      theme: 'shark',
      symbol: 'diamond'
    },
    '-++': {
      id: 'joy-buyer',
      key: '-++',
      title: '凑单开心果',
      kicker: '稳健 × 即兴 × 外放',
      tags: ['及时行乐', '团购首席', '快乐无价'],
      quote: '大冒险绝不碰，小快乐绝不忍，毕竟心情好才是最高性价比。',
      rarity: '15.6%',
      accent: '#00C2A8',
      secondary: '#FF70A6',
      theme: 'joy',
      symbol: 'spark'
    },
    '-+-': {
      id: 'nap-cat',
      key: '-+-',
      title: '躺平吃息猫猫',
      kicker: '稳健 × 即兴 × 省电',
      tags: ['松弛本弛', '佛系续命', '拒绝内卷'],
      quote: '别问我今年目标是什么，能准点关灯钻被窝就是重大胜利。',
      rarity: '17.3%',
      accent: '#4CC9F0',
      secondary: '#A8DADC',
      theme: 'cat',
      symbol: 'wave'
    },
    '--+': {
      id: 'aa-keeper',
      key: '--+',
      title: '团建记账大管家',
      kicker: '稳健 × 算计 × 外放',
      tags: ['靠谱铁面', '避坑雷达', '群聊定海针'],
      quote: '有你在的饭局从不踩雷，大家负责快乐，你负责把坑全部绕开。',
      rarity: '13.9%',
      accent: '#2EC4B6',
      secondary: '#FFBF69',
      theme: 'keeper',
      symbol: 'shield'
    },
    '---': {
      id: 'eco-native',
      key: '---',
      title: '省电模式原住民',
      kicker: '稳健 × 算计 × 省电',
      tags: ['低耗天才', '绝不内耗', '静音求生'],
      quote: '别人拼命往上卷，你连情绪电量都死死锁在 20% 超级省电档。',
      rarity: '18.2%',
      accent: '#83C5BE',
      secondary: '#9B87F5',
      theme: 'eco',
      symbol: 'battery'
    },
    'balanced': {
      id: 'balance-master',
      key: 'balanced',
      title: '人间端水大师',
      kicker: '隐藏款 · 左右横跳',
      tags: ['极限拉扯', '谁也不得罪', '天平本人'],
      quote: '你的人生哲学就是：既要稳稳接住，又想偶尔上头，端得比水平仪还稳。',
      rarity: '2.4%',
      accent: '#9B87F5',
      secondary: '#FFD166',
      theme: 'balance',
      symbol: 'scale'
    },
    'ghost': {
      id: 'ghost-reader',
      key: 'ghost',
      title: '已读不回幽灵体',
      kicker: '彩蛋款 · 灵魂离线',
      tags: ['佛系旁观', '手速省电', '拒绝站队'],
      quote: '选项还没看清，你的灵魂已经自动切到了“明天再说”频道。',
      rarity: '1.3%',
      accent: '#A5B4FC',
      secondary: '#F472B6',
      theme: 'ghost',
      symbol: 'cloud'
    }
  };

  window.ChoiceTest.DATA = {
    AXES: AXES,
    QUESTIONS: QUESTIONS,
    ARCHETYPES: ARCHETYPES,
    ROUND_SIZE: 10,
    QUESTION_SECONDS: 15,
    READING_SECONDS: 2
  };
})();
