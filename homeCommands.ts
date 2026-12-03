import type { Design } from './design/tokens';
export const commands = [
  ['account', '마이페이지', 'user'],
  ['stylist', 'AI 스타일리스트', 'message'],
  ['register', '옷 등록', 'camera'],
  ['direct', '직접 코디', 'shirt'],
  ['tools', '전체 메뉴', 'grid'],
] as const;

// The rays are authored in polar coordinates. Descendants start on an already
// moving parent. Sampling the same progress backwards rejoins the same neck.
const rays = [
  { angle: 16, travel: 71, radius: 17, parent: -1 },
  { angle: 32, travel: 140, radius: 28, parent: 0 },
  { angle: 66, travel: 105, radius: 19, parent: 0 },
  { angle: 33, travel: 221, radius: 23, parent: 1 },
  { angle: 55, travel: 195, radius: 18, parent: 2 },
];
const limit = (x: number) => Math.max(0, Math.min(1, x));
export function fissionPose(progress: number, d: Design, available: number) {
  const poses: {
    x: number;
    y: number;
    radius: number;
    parent: number;
    phase: number;
    growth: number;
  }[] = [];
  const fit = Math.min(1, (available - 60) / 272);
  for (const [i, ray] of rays.entries()) {
    const parent =
      d.sequence === 0 ? -1 : d.sequence === 2 && i === 4 ? 1 : ray.parent;
    const origin = poses[parent] ?? { x: 0, y: 0 };
    const rank = d.sequence === 2 ? [0, 2, 1, 4, 3][i] : i;
    const delay = (rank * d.fissionDelay) / 830;
    const t = limit((progress - delay) / (1 - delay));
    // Each daughter cell accelerates on its own branch and settles along its ray.
    const timing = Math.min(1,t * [1.12,1,1.08,1.02,1][i]);
    const eased = timing * timing * (3 - 2 * timing);
    const settle =
      t > 0.7
        ? (Math.sin(((t - 0.7) / 0.3) * Math.PI * 2) *
            Math.sin(((t - 0.7) / 0.3) * Math.PI) *
            [.020,.045,.032,.042,.028][i] *
            d.overshoot *
            22) /
          d.damping
        : 0;
    const a = ((d.fanAngle + (ray.angle - 42) * d.fanSpread) * Math.PI) / 180;
    const r = (ray.travel + (d.menuGap - 13) * i * 0.65) * d.reach * fit;
    const speed = eased + settle;
    poses.push({
      x: origin.x + (-Math.cos(a) * r - origin.x) * speed,
      y: origin.y + (Math.sin(a) * r - origin.y) * speed,
      radius: ray.radius * d.dropSize,
      parent,
      phase: t,
      growth: Math.sqrt(eased),
    });
  }
  return poses;
}
