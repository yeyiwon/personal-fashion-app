import type {Finish,SurfaceRole} from '../glassMaterial';
// The product renderer and inspector share these units and limits.
export const sections = {
  pigment: '팔레트 안료',
  logo: '워드마크',
  date: '날짜',
  clothes: '의류 배치',
  drawer: '옷장 서랍',
  glass: '광학 유리',
  light: '빛과 배경',
  motion: '모션',
  header: '공통 헤더',
  tabs: '하단 탭바',
} as const;
export type Section = keyof typeof sections;
type Range = readonly [Section, string, number, number, number, number, string];
export const ranges = {
  pigmentRelief: ['pigment', '표면 요철', .72, 0, 1.6, .04, '×'],
  pigmentDiffusion: ['pigment', '안료 확산', .52, 0, 1, .02, ''],
  pigmentThickness: ['pigment', '물감 두께', .65, 0, 1.5, .05, '×'],
  pigmentShape: ['pigment', '형태 변화', 1, 0, 2, .05, '×'],
  pigmentLight: ['pigment', '조명 방향', -44, -180, 180, 2, '°'],
  pigmentStrength: ['pigment', '배색 농도', 1, .15, 1.5, .05, '×'],
  pigmentShare: ['pigment', '메인 색 비중', .55, .35, .72, .01, ''],
  pigmentOverlap: ['pigment', '안료 겹침', .45, 0, 1, .05, ''],
  tabLabel: ['tabs', '라벨 크기', 10, 9, 13, 1, 'px'],
  tabGap: ['tabs', '아이콘과 라벨 사이', 3, 1, 7, 1, 'px'],
  shuffleX: ['drawer', '전체 변경 가로 보정', 0, -16, 16, 1, 'px'],
  handleX: ['drawer', '손잡이 가로 보정', 0, -15, 15, 1, 'px'],
  saveX: ['drawer', '저장 방울 가로 보정', 0, -16, 16, 1, 'px'],
  controlGap: ['drawer', '조작부와 탭바 사이', 13, 6, 26, 1, 'px'],
  outfitGap: ['clothes', '옷과 조작부 사이', 18, 4, 45, 1, 'px'],
  menuBlur: ['motion', '메뉴 뒤 흐림', 1.5, 0, 9, 0.5, 'px'],
  menuLight: ['motion', '메뉴 뒤 밝기', 3, 0, 18, 1, '%'],
  weatherX: ['date', '헤더 중심 가로 보정', 0, -30, 30, 1, 'px'],
  weatherY: ['date', '헤더 중심 세로 보정', 0, -8, 18, 1, 'px'],
  ior: ['glass', '굴절률', 1.46, 1, 1.85, 0.01, ''],
  curvature: ['glass', '표면 곡률', 1.1, 0.5, 2, 0.05, '×'],
  fanAngle: ['motion', '분열 중심 각도', 42, 30, 60, 1, '°'],
  fanSpread: ['motion', '부채꼴 각도 간격', 1, 0.8, 1.2, 0.05, '×'],
  reach: ['motion', '확산 거리', 0.77, 0.72, 1.15, 0.01, '×'],
  dropSize: ['motion', '방울 크기', 1, 0.8, 1.12, 0.02, '×'],
  sequence: ['motion', '분열 순서 · 중심 / 연쇄 / 교차', 1, 0, 2, 1, ''],
  fissionDelay: ['motion', '분열 시간차', 53, 12, 90, 1, 'ms'],
  menuGap: ['motion', '메뉴 분리 간격', 13, 4, 25, 1, 'px'],
  logoSize: ['logo', '로고 크기', 26, 18, 38, 1, 'px'],
  logoX: ['logo', '가로 여백', 12, 4, 36, 1, 'px'],
  logoY: ['logo', '세로 여백', 10, 2, 30, 1, 'px'],
  weight: ['logo', '글자 굵기', 460, 350, 800, 10, ''],
  tracking: ['logo', '자간', 18, -8, 30, 0.5, '%'],
  dateSize: ['date', '글자 크기', 12, 10, 21, 1, 'px'],
  dateX: ['date', '가로 여백', 58, 40, 105, 1, 'px'],
  dateY: ['date', '세로 여백', 25, 7, 72, 1, 'px'],
  dateWeight: ['date', '글자 굵기', 480, 350, 700, 10, ''],
  leading: ['date', '행간', 1.25, 1, 1.8, 0.05, '×'],
  scale: ['clothes', '의류 크기', 1, 0.72, 1.1, 0.01, '×'],
  spread: ['clothes', '의류 사이 간격', 1, 0.66, 1.12, 0.01, '×'],
  center: ['clothes', '중심 위치', 0, -22, 22, 1, 'px'],
  sideInset: ['clothes', '좌우 안전 여백', 0, 0, 22, 1, 'px'],
  topInset: ['clothes', '상단 추가 여백', 0, 0, 28, 1, 'px'],
  bottomInset: ['drawer', '하단 추가 여백', 0, 0, 28, 1, 'px'],
  drawerHeight: ['drawer', '서랍 높이', 128, 114, 168, 1, 'px'],
  drawerWidth: ['drawer', '서랍 좌우 여백', 14, 7, 38, 1, 'px'],
  handleWidth: ['drawer', '손잡이 너비', 104, 84, 172, 1, 'px'],
  curve: ['drawer', '모서리 곡률', 24, 8, 28, 1, 'px'],
  refraction: ['glass', '굴절 거리', 24, 0, 40, 1, 'px'],
  thickness: ['glass', '렌즈 두께', 4.5, 2, 18, 0.5, 'px'],
  veil: ['glass', '표면 불투명도', 9, 0, 95, 1, '%'],
  reflection: ['glass', '반사 강도', 24, 0, 65, 1, '%'],
  fresnel: ['glass', '프레넬 반사', 18, 0, 65, 1, '%'],
  dispersion: ['glass', '색수차', 1.8, 0, 6, 0.1, 'px'],
  frost: ['glass', '프로스트 강도', 78, 0, 100, 1, '%'],
  blur: ['glass', '블러 반경', 5, 0, 12, 0.5, 'px'],
  roughness: ['glass', '표면 거칠기', 0, 0, 100, 1, '%'],
  highlight: ['glass', '가장자리 빛', 76, 0, 120, 1, '%'],
  shadow: ['glass', '그림자', 4, 0, 26, 0.5, '%'],
  film: ['glass', '박막 간섭색', 0, 0, 45, 1, '%'],
  response: ['glass', '터치 변형', 1, 0, 2, 0.1, '×'],
  glow: ['light', '색 확산', 0, 0, 70, 1, '%'],
  radius: ['light', '광원 반경', 100, 45, 145, 1, '%'],
  lightX: ['light', '광원 X', 35, 0, 100, 1, '%'],
  lightY: ['light', '광원 Y', 28, 0, 100, 1, '%'],
  grain: ['light', '종이 입자', 0, 0, 10, 0.5, '%'],
  depth: ['light', '명암 깊이', 8, 0, 22, 1, '%'],
  overshoot: ['motion', '오버슈트', 1, 0, 1, 0.05, '×'],
  stiffness: ['motion', '탄성', 190, 110, 300, 5, ''],
  damping: ['motion', '감쇠', 22, 17, 35, 1, ''],
  mass: ['motion', '질량', 1, 0.75, 1.6, 0.05, ''],
  join: ['motion', '방울 결합 거리', 16, 2, 30, 1, 'px'],
  split: ['motion', '저장 방울 이동', 52, 48, 65, 1, 'px'],
  splitSpeed: ['motion', '분리 속도', 1, 0.55, 1.6, 0.05, '×'],
  duration: ['motion', '탭 이동 시간', 420, 160, 750, 10, 'ms'],
  delay: ['motion', '메뉴 글자 지연', 90, 0, 180, 5, 'ms'],
  stagger: ['motion', '메뉴 글자 간격', 35, 0, 85, 5, 'ms'],
  tilt: ['motion', '겉옷 회전', -6, -12, 6, 1, '°'],
  inertia: ['motion', '목록 관성', 4.2, 2, 8, 0.1, ''],
  titleSize: ['header', '상세 제목 크기', 21, 18, 24, 1, 'px'],
  headerHeight: ['header', '헤더 높이', 54, 48, 76, 1, 'px'],
  headerPad: ['header', '좌우 여백', 16, 8, 34, 1, 'px'],
  buttonSize: ['header', '버튼 터치 영역', 44, 44, 54, 1, 'px'],
  tabWidth: ['tabs', '탭바 너비', 84, 64, 100, 1, '%'],
  tabBottom: ['tabs', '하단 여백', 10, 2, 24, 1, 'px'],
  tabHeight: ['tabs', '탭 높이', 46, 44, 64, 1, 'px'],
  tabFont: ['tabs', '아이콘 크기 보정', 11, 10, 15, 1, 'px'],
  tabRadius: ['tabs', '선택 렌즈 곡률', 16, 4, 24, 1, 'px'],
} as const satisfies Record<string, Range>;
export type Numeric = keyof typeof ranges;
export type Design = Record<Numeric, number> & {
  pigmentMaterial?: 'creamy' | 'watercolor' | 'impasto';
  wordmarkCase?: 'upper' | 'lower';
  iconSet?: 'thread' | 'cut' | 'fold';
  homeControls?: 'lens' | 'pull';
  commandLabels?: 'context' | 'always' | 'focus';
  railForm?: 'oval' | 'ribbon';
  menuLayout?: 'fan' | 'index';
  finishes?: Partial<Record<SurfaceRole,Finish | 'soft'>>;
  interaction?: 'handle' | 'looks' | 'nearby';
  font: 'sans' | 'serif' | 'system';
  ink: string;
  tint: string;
  dateAlign: 'right' | 'left';
  tabStyle: 'stack' | 'inline';
  easing: 'spring' | 'smooth' | 'linear';
};
export const numbers = Object.keys(ranges) as Numeric[];
export const base: Design = {
  ...(Object.fromEntries(numbers.map((k) => [k, ranges[k][2]])) as Record<
    Numeric,
    number
  >),
  font: 'sans',
  ink: '#262b2b',
  tint: '#bccbe0',
  dateAlign: 'right',
  tabStyle: 'stack',
  easing: 'spring',
};
export const presets = {
  A: {
    ...base,
    refraction: 19,
    thickness: 4,
    veil: 9,
    shadow: 4,
    highlight: 65,
    reflection: 17,
    fresnel: 12,
    logoSize: 25,
    weight: 605,
    interaction: 'handle',
    tabWidth: 78,
    stiffness: 215,
    damping: 26,
  },
  B: {
    ...base,
    tint: '#aebfd9',
    glow: 48,
    lightX: 73,
    lightY: 38,
    radius: 74,
    depth: 13,
    film: 13,
    grain: 2,
    refraction: 29,
    thickness: 9,
    veil: 14,
    sequence: 2, fanAngle: 48,
    shadow: 6,
    fresnel: 24,
    spread: 0.91,
    center: -9,
    scale: 0.94,
    drawerHeight: 145,
    curve: 27,
    mass: 1.25,
    damping: 21,
    interaction: 'looks',
    tabWidth: 80,
    tabBottom: 12,
  },
  C: {
    ...base,
    interaction: 'nearby', sequence: 0, fanAngle: 35,
    font: 'serif',
    weight: 490,
    logoSize: 36,
    logoX: 20,
    tracking: 1,
    dateAlign: 'left',
    dateY: 58,
    dateX: 48,
    dateSize: 13,
    scale: 0.88,
    spread: 1.1,
    center: 8,
    drawerHeight: 117,
    drawerWidth: 24,
    curve: 10,
    veil: 12,
    refraction: 9,
    thickness: 3,
    shadow: 3,
    depth: 4,
    headerHeight: 68,
    headerPad: 23,
    tabStyle: 'inline',
    tabRadius: 6,
    stiffness: 260,
    damping: 32,
    duration: 250,
    easing: 'smooth',
  },
} satisfies Record<string, Design>;
export type Variant = keyof typeof presets;
export const names: Record<Variant, string> = {
  A: 'Clean Optical',
  B: 'Atmospheric',
  C: 'Editorial',
};
export function validDesign(raw: unknown): raw is Design {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Design;
  return (
    numbers.every(
      (k) =>
        ((['pigmentRelief','pigmentDiffusion','pigmentThickness','pigmentShape','pigmentLight','pigmentStrength','pigmentShare','pigmentOverlap','tabLabel','tabGap','shuffleX','handleX','saveX','controlGap','outfitGap','menuBlur','menuLight','weatherX','weatherY','frost','titleSize','menuGap','ior','curvature','fanAngle','fanSpread','reach','dropSize','sequence','fissionDelay'].includes(k)) && d[k] === undefined) ||
        (Number.isFinite(d[k]) && d[k] >= ranges[k][3] && d[k] <= ranges[k][4]),
    ) &&
    (d.pigmentMaterial === undefined || ['creamy','watercolor','impasto'].includes(d.pigmentMaterial)) &&
    (d.wordmarkCase === undefined || ['upper','lower'].includes(d.wordmarkCase)) &&
    (d.iconSet === undefined || ['thread','cut','fold'].includes(d.iconSet)) &&
    (d.homeControls === undefined || ['lens','pull'].includes(d.homeControls)) &&
    (d.commandLabels === undefined || ['context','always','focus'].includes(d.commandLabels)) &&
    (d.railForm === undefined || ['oval','ribbon'].includes(d.railForm)) &&
    (d.menuLayout === undefined || ['fan','index'].includes(d.menuLayout)) &&
    (!d.finishes || (typeof d.finishes==='object' && !Array.isArray(d.finishes) && Object.entries(d.finishes).every(([key,value])=>['menu','dock','rail','tabs','calendar','search','sheet'].includes(key) && ['clear','soft','active','frosted','hybrid'].includes(value)))) &&
    (d.interaction === undefined || ['handle','looks','nearby'].includes(d.interaction)) &&
    ['sans', 'serif', 'system'].includes(d.font) &&
    ['left', 'right'].includes(d.dateAlign) &&
    ['stack', 'inline'].includes(d.tabStyle) &&
    ['spring', 'smooth', 'linear'].includes(d.easing) &&
    [d.tint, d.ink].every(
      (v) => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v),
    )
  );
}
export type Approval = {
  version: 1;
  current: Design | null;
  previous: Design | null;
  canRestore: boolean;
};
export const emptyApproval: Approval = {
  version: 1,
  current: null,
  previous: null,
  canRestore: false,
};
export function validApproval(v: unknown): v is Approval {
  if (!v || typeof v !== 'object') return false;
  const a = v as Approval;
  return (
    a.version === 1 &&
    typeof a.canRestore === 'boolean' &&
    [a.current, a.previous].every((d) => d === null || validDesign(d))
  );
}
