import {parseDocument,DomUtils} from 'htmlparser2';

// The shop links this revision of the manufacturer's finished-garment chart.
// Keep the original inch measurements. Its metric columns are separately rounded.
const guide='https://cdn.shopify.com/s/files/1/0160/7500/files/Anvil_Size_Guide_2019.pdf?v=1598542444';
const royal='https://store.wikimedia.org/products/royal-wikipedia-globe-t-shirt-with-wikipedia-written-in-multiple-languages';
const chartRows=[
  ['S',36,27.25],['M',40,28.5],['L',44,29.5],['XL',48,30.5],['2XL',52,31.75],['3XL',56,32.75],
];
export function linkedGarmentChart(page,description){
  if(page.href!==royal||typeof description!=='string')return;
  const root=parseDocument(description);
  const linked=DomUtils.findAll(el=>el.name==='a',root.children).some(el=>{
    try{return new URL(el.attribs.href,page).href===guide;}catch{return false;}
  });
  if(!linked)return;
  return {productUrl:page.href,sourceUrl:guide,unit:'in',rows:chartRows.map(([size,hemRound,length])=>({size,values:{hemRound,length}}))};
}
export function catalogSize(value){
  if(typeof value!=='string')return '';
  const s=value.trim();
  const names={'small':'S','medium':'M','large':'L','x-large':'XL','2x-large':'2XL','3x-large':'3XL','4x-large':'4XL'};
  return names[s.toLowerCase()]??s.slice(0,50);
}

// Read retailer-provided HTML from the product's own description. Related-item
// tables, body-size guides, unlabeled units and unspecified measuring landmarks
// have no safe mapping to a garment measurement.
const labels=new Map([
  ['겨드랑이선가슴단면','chestFlat'],['겨드랑이선가슴둘레','chestRound'],
  ['밑단단면','hemFlat'],['밑단둘레','hemRound'],['허리밴드단면','waistFlat'],['허리밴드둘레','waistRound'],
  ['엉덩이최대단면','hipFlat'],['엉덩이최대둘레','hipRound'],['가랑이선허벅지단면','thighFlat'],
  ['양끝솔기어깨너비','shoulder'],['어깨선부터소매길이','sleeve'],['뒷목중심부터소매길이','sleeveCenter'],
  ['뒷목중심총장','back'],['총장','length'],['인심','inseam'],
  ['hemcircumference','hemRound'],['hemwidth(flat)','hemFlat'],['inseam','inseam'],
  ['lengthfromcenterbackneck','back'],['sleevefromshoulderseam','sleeve'],
]);
const words=el=>DomUtils.textContent(el).trim();
export function embeddedGarmentChart(page,description){
  if(typeof description!=='string'||!description||description.length>150000)return;
  const root=parseDocument(description);
  const candidates=DomUtils.findAll(el=>el.name==='table',root.children).map(table=>{
    const caption=DomUtils.findOne(el=>el.name==='caption',table.children);
    const title=caption&&words(caption);
    if(!title||!/상품\s*실측|제품\s*실측|의류\s*실측|garment\s*measurements/i.test(title)||/신체|body\s*(size|measurements)/i.test(title))return;
    const units=title.toLowerCase().match(/\b(?:cm|inches|in)\b/g);
    if(units?.length!==1)return;
    const unit=units[0]==='cm'?'cm':'in';
    const tr=DomUtils.findAll(el=>el.name==='tr',table.children);
    if(tr.length<2||tr.length>61)return;
    const cells=row=>row.children.filter(c=>c.type==='tag'&&(c.name==='td'||c.name==='th'));
    const headers=cells(tr[0]).map(cell=>words(cell).replace(/\s+/g,'').toLowerCase());
    if(!['size','사이즈'].includes(headers[0]))return;
    const keys=headers.map(h=>labels.get(h));
    const matched=keys.filter(Boolean);
    if(!matched.length||new Set(matched).size!==matched.length)return;
    const sizes=new Set();
    const rows=[];
    for(const row of tr.slice(1)){
      const columns=cells(row);
      if(columns.length!==headers.length || columns.some(c=>c.attribs.rowspan||c.attribs.colspan))return;
      const size=catalogSize(words(columns[0]));
      if(!size||sizes.has(size))return;
      const values={};
      for(let i=1;i<keys.length;i++){
        if(!keys[i])continue;
        const content=words(columns[i]);
        if(!content||/^[-—–]$/.test(content))continue;
        if(!/^\d+(\.\d+)?$/.test(content))return;
        const v=Number(content);
        if(v<=0||v*(unit==='in'?2.54:1)>400)return;
        values[keys[i]]=v;
      }
      if(!Object.keys(values).length)return;
      sizes.add(size);rows.push({size,values});
    }
    return {productUrl:page.href,sourceUrl:page.href,unit,rows};
  }).filter(Boolean);
  return candidates.length===1?candidates[0]:undefined;
}
