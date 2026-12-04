export const sections: { title: string; pages: Record<string, string> }[] = [
  {
    title: '패션 공간',
    pages: {
      home: '홈',
      closet: '내 옷장',
      register: '옷 인식·등록',
      purchases: '구매 내역',
    },
  },
  {
    title: '코디 스튜디오',
    pages: {
      ai: 'AI 코디',
      direct: '직접 코디',
      colors: '색상별 코디',
      palette: '팔레트 조합',
      'color-analysis': '옷장 색상 분포',
      stylist: 'AI 스타일리스트',
      'image-search': '이미지로 코디 찾기',
    },
  },
  {
    title: '모델과 피팅',
    pages: {
      model: '체형·핏 프로필',
      fitting: '가상 피팅',
    },
  },
  {
    title: '맞춤 쇼핑',
    pages: {
      shop: '맞춤 쇼핑',
      wishlist: '관심 상품',
      'price-alerts': '가격 알림',
    },
  },
  {
    title: '패션 라이프',
    pages: {
      saved: '저장한 코디',
      lookbook: '나의 룩북',
      wear: '착용 기록',
      travel: '여행 스타일링',
      weather: '날씨와 일정',
    },
  },
  {
    title: '내 설정',
    pages: {
      preferences: '스타일 취향',
      account: '마이페이지',
      privacy: '개인정보',
      connections: '외부 서비스 연결',
      data: '데이터 관리',
      onboarding: '시작 안내',
    },
  },
];
export const stateRoutes: Record<string, string> = {
  'closet-empty': '빈 옷장',
  review: '등록 검토',
  'recognition-pending': '의류 분석 대기',
  'analysis-error': '인식 실패',
  offline: '오프라인 등록',
  'camera-denied': '카메라 접근',
  duplicate: '중복 의류',
  'fitting-wait': '피팅 대기',
  'fitting-error': '피팅 오류',
  'price-unavailable': '가격 미제공',
  'product-unavailable': '상품 정보 미제공',
};
export const titles: Record<string, string> = {
  ...Object.assign({}, ...sections.map((s) => s.pages)),
  ...stateRoutes,
  'wardrobe-analysis':'옷장 분석',candidates:'위시리스트',
  tools: '전체 메뉴 시안',
  memory: 'BELLO 기억', 'edit-look': '저장한 코디 편집',
  direct: '스타일링',
  alternatives: '위시리스트 비교',
  compare: '동일 옵션 가격 비교',
  analysis: '구매 전 코디 분석',
  product: '상품 상세',
  'fitting-result': '착장 비교',
  'image-result': '이미지 분석',
  result: '코디 결과',
  'purchase-link': '상품 링크 등록',
  camera: '연속 촬영',
  garment: '의류 상세',
  recognition: '옷 인식',
  'wear-add': '착용 기록 추가',
};
export const closetPages = [
  'closet',
  'wardrobe-analysis','candidates',
  'garment',
  'register',
  'camera',
  'recognition',
  'purchases',
  'purchase-link',
  'direct',
  'saved',
  'closet-empty',
  'review',
  'recognition-pending',
  'analysis-error',
  'offline',
  'camera-denied',
  'duplicate',
];
export const lookPages = [
  'ai',
  'colors',
  'palette',
  'color-analysis',
  'result',
  'stylist',
  'wear',
  'wear-add',
  'travel',
  'weather',
];
export const atelierPages = [
  'model',
  'fitting',
  'fitting-result',
  'fitting-wait',
  'fitting-error',
  'image-search',
  'image-result',
  'shop',
  'product',
  'analysis',
  'compare',
  'alternatives',
  'wishlist',
  'price-alerts',
  'price-unavailable',
  'product-unavailable',
];
export const navItems = [
  ['closet', '내 옷', 'shirt'], ['home', 'bello', 'home'],
  ['wear', '기록', 'calendar'],
];

// Keep old bookmarks and archived studies usable without migrating anyone's wardrobe.
const aliases: Record<string, string> = { 'color-analysis':'wardrobe-analysis', space: 'closet', calendar: 'wear', analytics: 'wear' };
export const productAliases: Record<string, string> = {
  tools: 'home', ai: 'home', colors: 'palette', recognition: 'register',
  'home-classic': 'home', 'home-reel': 'home', connections: 'privacy',
  'closet-empty': 'closet', review: 'register', 'recognition-pending': 'register',
  'analysis-error': 'register', offline: 'register', 'camera-denied': 'register', duplicate: 'register',
  'fitting-result': 'fitting', 'fitting-wait': 'fitting', 'fitting-error': 'fitting', 'price-unavailable': 'shop', 'product-unavailable': 'shop',
};
export function canonicalRoute(page: string, study = false) {
  if (Object.hasOwn(aliases, page)) return aliases[page];
  return !study && Object.hasOwn(productAliases, page) ? productAliases[page] : page;
}
export function activeTab(page: string) {
  if (['home','palette','stylist','weather','onboarding','home-classic','home-reel'].includes(page)) return 'home';
  if (['wear','wear-add','saved','travel','lookbook','edit-look'].includes(page)) return 'wear';
  if (['account','preferences','memory','privacy','data','connections','model','wishlist','price-alerts'].includes(page)) return 'account';
  if (page === 'color-analysis' || closetPages.includes(page)) return 'closet';
  if (page === 'direct' || lookPages.includes(page) || atelierPages.includes(page)) return 'home';
  return '';
}
