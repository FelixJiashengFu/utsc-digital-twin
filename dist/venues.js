// Illustrative units in the L-shaped building at 790 Military Trail (OSM way
// 69706858). Keep original point IDs for saved places, but route to the frontage.
// Offsets are from the inside corner, in metres, along each of the two wings.
export const shops = [
  {id:'coco', en:'CoCo Fresh Tea & Juice', zh:'CoCo 都可奶茶', sign:'CoCo', unit:'5',
    aliases:'珍珠奶茶 茶饮 bubble tea milk tea boba coco都可', tint:'#f47522', along:6, width:9.7},
  {id:'zaks', en:"Zak’s Bar & Grill", zh:'Zak’s 餐吧', sign:"ZAK’S", source:"Zak's Bar and Grill",
    aliases:'billiards 台球 酒吧', tint:'#174f45', along:16.2, width:10.7},
  {id:'osmows', en:'Osmow’s Shawarma', zh:'Osmow’s 沙威玛', sign:'OSMOW’S', source:"Osmow's",
    aliases:'中东烤肉', tint:'#922627', along:25.8, width:8.5},
  {id:'popeyes', en:'Popeyes', zh:'Popeyes 炸鸡', sign:'POPEYES', unit:'9', source:'Popeyes',
    aliases:'louisiana chicken 大力水手', tint:'#e85818', along:34.6, width:9.1},
  {id:'reginos', en:'Regino’s Pizza', zh:'Regino’s 披萨', sign:'REGINO’S PIZZA', unit:'2', source:"Regino's Pizza",
    aliases:'比萨', tint:'#b52d23', side:true, along:7, width:10},
  {id:'super-chicken', en:'Super Chicken', zh:'Super Chicken 炸鸡', sign:'SUPER CHICKEN', unit:'1A', source:'Gelato Shack',
    aliases:'鸡排', tint:'#ce3325', side:true, along:17.6, width:11.2},
];
export const plaza = { id:'plaza', en:'790 Military Trail', zh:'790 Military Trail 商业广场' };
export const campusRooms = [
  {id:'atrium',code:'AQ',en:'South atrium food court',zh:'南中庭美食区',aliases:'food hall 餐厅 美食广场'},
  {id:'pool',code:'AQ',en:'Competition pool',zh:'比赛泳池',aliases:'swim swimming 游泳馆 游泳池'},
  {id:'court',code:'AQ',en:'Basketball court',zh:'篮球馆',aliases:'field house 篮球场 体育馆 gym'},
  {id:'library',code:'AC',en:'Library',zh:'图书馆',aliases:'reading room 阅览室'},
  {id:'lecture',code:'IC',en:'Lecture hall',zh:'教室',aliases:'classroom 课堂 讲堂'},
  {id:'study',code:'SL',en:'Student Centre lounge',zh:'学生中心休息区',aliases:'study 自习 休闲区'},
  {id:'lab',code:'EV',en:'Chemistry teaching lab',zh:'化学教学实验室',aliases:'laboratory 化学实验室'},
  {id:'dining',code:'N',en:'Harmony Commons dining hall',zh:'Harmony Commons 餐厅',aliases:'食堂 自助餐'},
];
export const venues = [plaza,...shops,...campusRooms];
export const byId = new Map(venues.map(v => [v.id,v]));
export const isShop = id => shops.some(s => s.id === id);
export function address(v) {
  return v.code ? v.code === 'AQ' ? 'AQ · 875 Morningside Ave' : v.code :
    '790 Military Trail' + (v.unit ? ' · #'+v.unit : '');
}

export function frontage(shop) {
  const [dx,dy] = shop.side ? [-8.7,-22.2] : [38.2,-11.1];
  const length = Math.hypot(dx,dy), east = dx/length, north = dy/length;
  const yaw = Math.atan2(north,east) + (shop.side ? Math.PI : 0);
  const x = -743.9 + shop.along*east, y = 581.2 + shop.along*north;
  return {x,y,yaw};
}
export function plazaFootprint(rec) {
  return rec?.outer.some(([x,y]) => Math.hypot(x+743.9,y-581.2)<.5);
}

// The stored snapshot stays intact. Overlay the newer tenant at #1A and
// collapse duplicate food-court labels while still resolving old permalinks.
export function venuePois(data) {
  const result = data.pois.map(p => ({...p}));
  for (const shop of shops) {
    const source = result.find(p=>p.t==='food' && p.x < -690 && p.y>540 && p.y<610 &&
      ((shop.source && p.n===shop.source) || p.n===shop.en));
    const {x,y,yaw} = frontage(shop);
    const entry = {t:'food', n:shop.en, zh:shop.zh, room:shop.id,
      x:+(x+1.3*Math.sin(yaw)).toFixed(1), y:+(y-1.3*Math.cos(yaw)).toFixed(1)};
    if (source) Object.assign(source, entry, {key:[source.t,source.x,source.y].join('~')});
    else result.push(entry);
  }
  for (const p of result) {
    if (p.t!=='food' || p.x < -600 || p.x > -540 || p.y < 550 || p.y > 590) continue;
    p.room='atrium';
    if (p.n==='Pool Sides Bar and Grill' || (p.n==='Tim Hortons' && p.x===-580.7)) p.duplicate=true;
  }
  return result;
}
export function roomsFor(sel,data) {
  if (!sel) return [];
  if (sel.kind==='ctx') return plazaFootprint(sel.rec) ? [plaza,...shops] : [];
  if (sel.kind==='campus') return campusRooms.filter(v=>v.code===data.info[sel.info].code);
  if (isShop(sel.room)) return [byId.get(sel.room),plaza];
  return sel.room ? [byId.get(sel.room)] : [];
}
export function placeFor(v,places) {
  return [...places.values()].find(p=>v.code ? p.code===v.code : p.room===(v.id==='plaza'?'coco':v.id));
}
