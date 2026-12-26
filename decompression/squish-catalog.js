(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  // Deterministic Mulberry32 PRNG (shared utility for reproducible physics & tests)
  function createRng(seed) {
    var s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var PEACH_WAX_SPEC = {
    id: 'white-peach-wax-clay',
    name: '白桃蜡泥',
    defaultSeed: 20261226,
    palette: {
      matBgTop: '#E1E7E0',
      matBgBottom: '#CFD8CE',
      matLine: 'rgba(92, 108, 94, 0.08)',
      matBorder: 'rgba(92, 108, 94, 0.14)',

      waxLight: '#FFF6E1',
      waxBase: '#F7EBD0',
      waxShade: '#DFC9A4',
      waxEdgeRim: '#EDE0C2',
      waxCutWall: '#D8B987',
      waxCutDark: '#B89563',
      waxStressWhite: 'rgba(255, 252, 245, 0.88)',
      waxGapShadow: 'rgba(72, 46, 30, 0.56)',
      waxPourRing: 'rgba(218, 198, 162, 0.24)',

      clayBase: '#E88E88',
      clayBright: '#F7B3A1',
      clayShade: '#C06663',
      clayDeep: '#984B4B',
      clayPore: 'rgba(138, 66, 62, 0.22)',
      clayFiber: 'rgba(255, 214, 200, 0.24)',

      dustSurface: '#FAF2E1',
      dustShadow: 'rgba(96, 52, 46, 0.28)',
      dustEmbedded: '#F4DFCF'
    },
    physics: {
      fixedDt: 1 / 60,
      maxStepsPerFrame: 2,
      maxSubStepDistFactor: 0.5, // max half finger radius per resampled segment
      deadzoneR: 0.04,
      peelDragR: 0.07,
      rubStartR: 0.05,
      defaultFingerR: 0.21,
      minFingerPx: 22,
      maxFingerPx: 32,
      forceRampSec: 0.38,
      basePressForce: 0.22,
      maxSpreadP: 1.54,
      spreadTargetBare: 0.44,
      plasticFraction: 0.92,
      plasticTauSec: 0.12,
      elasticDecayTauSec: 0.34,
      waxUnderSpreadRatio: 0.08,
      claySpacingA: 0.098,
      clayRadius: 0.97,
      clayCenterHeight: 0.42,
      kernelFactor: 2.02,
      heightCellsPerR: 60,
      maxHeightGridDim: 192,
      minHeightGridDim: 64,
      maxBondsPerParticle: 8,
      bondCapacity: 1536,
      constraintIters: 3,
      repulseRatio: 0.65,
      shearElasticRatio: 0.10,
      shearRelaxRate: 4.5,
      // Wax constants
      waxSeedCount: 80,
      waxMinThick: 0.016,
      waxMaxThick: 0.028,
      waxMaxPieces: 320,
      waxMaxMovingLoose: 24,
      waxLoadShareRatio: 0.70,
      openRefRatio: 0.05,
      shearRefRatio: 0.10,
      bendRefRad: (9 * Math.PI) / 180,
      crackTipBoost: 0.85,
      maxPropagationPerStep: 2,
      propagationRadiusFactor: 1.8,
      minChipAreaRatio: 0.15,
      minShardWidthR: 0.035,
      maxSplitGen: 2,
      tableDustCellSize: 0.08,
      tableBoundX: 1.48,
      tableBoundY: 1.85,
      lightDir: [-0.55, -0.62, 0.56]
    },
    hints: {
      fresh: '压住白壳试试',
      cracked: '沿裂口再压，或把翘角往外拨',
      hinged: '继续往外拨，掀开这片蜡',
      exposed: '换个地方按压，或把碎蜡揉进泥里',
      pieces: '再压碎蜡可二分，来回碾成细屑',
      bare: '按压留印 · 沿边往里推可堆厚',
      repressLeftTip: '换个白色的地方按按看'
    }
  };

  window.DecompApp.Catalog = {
    SPEC: PEACH_WAX_SPEC,
    createRng: createRng
  };
})();
