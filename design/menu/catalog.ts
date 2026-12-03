import { sections } from '../../routes';

import wool from './fabrics/wool.jpg?inline';
import silk from './fabrics/silk.jpg?inline';
import denim from './fabrics/denim.jpg?inline';

export const clothImages = { wool, silk, denim };
export type Cloth = keyof typeof clothImages;
export const chapters = [
  { name: '옷장', entry: 'closet', action: '내 옷장 열기', cloth: 'wool', shortcuts: ['register', 'purchases'] },
  { name: '코디', entry: 'direct', action: '직접 코디하기', cloth: 'silk', shortcuts: ['ai', 'stylist', 'palette'] },
  { name: '피팅', entry: 'fitting', action: '가상 피팅 열기', cloth: 'denim', shortcuts: ['model', 'saved'] },
] as const;
export const directory = sections.flatMap(s => Object.entries(s.pages));
export const alias: Record<string, string> = {
  register: '사진 촬영 의류 추가 카메라 옷 등록', wear: '달력 캘린더 착장', saved: '북마크 보관함',
  palette: '컬러 색상 팔레트', shop: '가격 쇼핑', fitting: '가상 착용 입어보기', preferences: '스타일 설정',
};
