import { useRef, useState, type MouseEvent } from 'react';
import { GarmentPhoto, Icon } from './presentation';
import SearchField from './ui/SearchField';
import { sections, titles } from './routes';
import { useStudio, useScopedState, type PageProps } from './studio';

const primary = [
  ['stylist', 'AI 스타일리스트', 'message'],
  ['register', '옷 인식·등록', 'camera'],
];
const destinations = [
  ['closet', '내 옷장', 'closet'],
  ['ai', 'AI 코디', 'layer'],
  ['direct', '직접 코디', 'outfit'],
  ['palette', '컬러 스타일링', 'palette'],
  ['fitting', '가상 피팅', 'fit'],
  ['saved', '저장한 코디', 'save'],
  ['wear', '착용 캘린더', 'calendar'],
  ['shop', '맞춤 쇼핑', 'shop'],
  ['purchases', '구매 내역', 'shop'],
  ['preferences', '스타일 설정', 'settings'],
];
const featured = new Set([
  'home',
  'account',
  ...primary.map(([id]) => id),
  ...destinations.map(([id]) => id),
]);
const extra = sections
  .flatMap((group) => Object.entries(group.pages))
  .filter(([id]) => !featured.has(id));
export default function Directory({ go }: Pick<PageProps, 'go'>) {
  const { garments, outfits } = useStudio();
  const [name] = useScopedState('display-name', '');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  function finishSearch() {
    setQuery('');
    setSearching(false);
    requestAnimationFrame(() => searchButton.current?.focus());
  }
  const q = query.trim().toLowerCase();
  function open(e: MouseEvent<HTMLAnchorElement>, id: string) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(id);
  }
  function link([id, label, icon]: string[]) {
    return (
      <a key={id} href={'#/' + id} onClick={(e) => open(e, id)}>
        {icon && <Icon name={icon} size={19} />}
        <span>{label}</span>
        <Icon name="right" size={13} />
      </a>
    );
  }
  const matches = [
    ...primary,
    ...destinations,
    ...extra,
    ['account', '마이페이지', 'user'],
  ].filter(([id, label]) =>
    (label + (titles[id] ?? '')).toLowerCase().includes(q),
  );
  return (
    <section className="menu-index">
      <h1 className="visually-hidden">전체 메뉴</h1>
      <a
        className="profile-entry"
        href="#/account"
        onClick={(e) => open(e, 'account')}
      >
        <div>
          <strong>{name || '마이페이지'}</strong>
          <small>
            내 옷 {garments.length}벌<span>·</span>저장한 코디 {outfits.length}
            개
          </small>
        </div>
        <span className="profile-collection" aria-hidden="true">
          {garments.slice(0, 3).map(item => <GarmentPhoto key={item.id} item={item} cutout />)}
        </span>
        <Icon name="right" size={17} />
      </a>
      <div className="menu-heading">
        {searching ? <div className="menu-search-field">
          <SearchField open={searching} setOpen={()=>{}} autoFocus label="기능 찾기" placeholder="찾을 기능 입력" value={query} change={setQuery}/>
          <button type="button" onClick={finishSearch}>완료</button>
        </div> : <><h2>바로가기</h2><button ref={searchButton} className="menu-find" onClick={() => setSearching(true)}>
          <Icon name="search" size={16} />메뉴 검색</button></>}
      </div>
      {q ? (
        <div className="index-links">
          {matches.map(link)}
          {!matches.length && <p role="status">일치하는 메뉴가 없어요.</p>}
        </div>
      ) : (
        <>
          <nav className="index-primary" aria-label="주요 기능">
            {primary.map(link)}
          </nav>
          <div className="menu-groups">{[
            { title: '옷장', ids: ['closet', 'purchases'] },
            { title: '스타일링', ids: ['ai', 'direct', 'palette', 'fitting'] },
            { title: '나의 기록', ids: ['saved', 'wear', 'preferences'] },
            { title: '쇼핑', ids: ['shop'] },
          ].map(group => <nav key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2><div className="index-links">{destinations.filter(([id]) => group.ids.includes(id)).map(link)}</div>
          </nav>)}</div>
          <details className="index-more">
            <summary>
              더 많은 기능 <Icon name="down" size={15} />
            </summary>
            <nav className="index-links">
              {extra.map(([id, label]) => link([id, label]))}
            </nav>
          </details>
        </>
      )}
    </section>
  );
}
