import {getBoxStyle} from './vendor/packbox/boxBuilders.ts';
import {computeFlatLayout, flattenTree} from './vendor/packbox/layout.ts';

const styles = {
  rsc:['对口运输箱','电商发货、瓦楞外箱'],
  hsc:['半开槽箱','周转、货架补货'],
  'card-deck':['胶封卡牌盒','收藏卡、桌游补充包'],
  'card-deck-lock':['锁舌卡牌盒','扑克牌、可重复开合'],
  'auto-lock-tray':['锁底展示托','零售陈列、组合装'],
  'tuck-top-auto-bottom':['插盖糊底盒','日化、食品零售'],
  'book-magnetic':['书型翻盖礼盒','茶礼、高档礼赠、3C 数码','top'],
  'shoulder-box':['围框天地盖','香水、珠宝、精品礼盒','top'],
  'hang-tab-tuck':['吊挂插口盒','数据线、耳机、商超挂架'],
  'window-tuck':['开窗插口盒','烘焙、手办、文创零售'],
  'double-wall-tuck':['双壁加厚插口盒','玻璃瓶、精油、护肤品'],
  'pizza-flip':['斜边翻盖薄盒','烘焙、披萨、服饰礼盒','top'],
  'display-counter':['台面陈列展示盒','盲盒、口红、零售柜台'],
  'angled-tray':['斜口陈列托盘','零食条、袋泡茶、货架展示'],
  'fol-box':['全重叠重型箱','重物运输、家电、工业配件'],
  'five-panel-folder':['五片式长条折包箱','卷轴、灯管、键盘、长件电商'],
  'telescope-tray':['平邮套盖快递箱','画册、服装、扁平电商件','top'],
  'gable-mini':['迷你梯形手提盒','伴手礼、烘焙点心、喜糖'],
  'flip-clamshell':['磁吸翻盖书型盒','高档礼赠、茶礼、数码套装','top'],
  'double-door-gift':['双开门对开礼盒','节庆礼盒、美妆套装、酒礼','top'],
  'drawer-ribbon':['指抠抽拉礼盒','首饰、香水、文创礼赠','top'],
  'collar-lidbase':['高围边天地盖','茶叶罐、红酒、香薰礼盒'],
  'window-sleeve':['开窗抽拉纸套','烘焙点心、零食、礼品腰封','top'],
  'reverse-tuck-lock':['反插防脱锁口盒','美妆精华、护肤品、医药保健'],
  'crash-lock-bottom':['扣底重物彩盒','食品罐、饮料、日化重物'],
  'dispenser-tuck':['底部抽取条装盒','挂耳咖啡、茶包、一次性用品'],
  'euro-slot-box':['欧式飞机孔挂盒','3C 配件、数据线、商超挂架'],
  'bottle-neck-carton':['瓶装内衬定位盒','精油、精华液、香水瓶'],
  'side-window-carton':['侧开窗展示彩盒','手办、文创、烘焙零售'],
  'card-tuck-thumb':['拇指缺口扑克盒','扑克牌、桌游、塔罗牌'],
  'mailer-front-lock':['前双锁舌飞机盒','潮牌服饰、3C 数码礼盒、品牌电商','top'],
  'mailer-cherry-lock':['樱桃锁扣平口盒','精品电商、文创、零食订阅盒','top'],
  'roll-end-tray':['卷边双层加深托盘','烘焙甜品、生鲜礼盒、组合装'],
  'hinged-cake-box':['前开式蛋糕翻盖盒','生日蛋糕、烘焙礼盒、慕斯点心','top'],
  'sleeve-tray-combo':['抽套烘焙礼盒托','蛋黄酥、月饼、伴手礼','top'],
  'tiered-display-tray':['阶梯柜台陈列托','口红、盲盒、零食柜台陈列'],
  'css-overlap':['特种接缝运输箱','重物发货、五金配件、工业周转'],
  'book-wrap-mailer':['书籍画册防撞包裹箱','图书、画册、相框、平板电商','top'],
  'snap-bottom-shipper':['速折锁底电商箱','高频电商发货、日百零售'],
  'flat-apparel-box':['服饰扁平折盒','衬衫、针织衫、围巾礼盒','top'],
  'divider-4cell':['四格防撞内格箱','杯具、瓶装酱料、酒饮套装'],
  'card-two-piece':['精品双件卡牌盒','收藏卡牌、桌游豪华版'],
  'trapezoid-prism':['梯形立体棱柱盒','花茶、零食、创意礼赠'],
  'pillow-gift':['经典枕头盒','喜糖、饰品、围巾、伴手礼'],
  'pyramid-box':['金字塔尖顶礼盒','喜糖、花茶、香薰蜡烛、节庆伴手礼'],
  'paper-tote-bag':['立式折底手提纸袋','品牌伴手礼袋、服装购物袋、茶礼手提袋'],
  'takeaway-handle':['餐饮斜顶外带手提盒','轻食、烘焙点心、咖啡外带'],
  'card-flip-deck':['翻盖卡组收纳盒','TCG 集换卡、桌游卡组'],
  'slim-device-box':['手机耳机超薄天地盒','手机、蓝牙耳机、智能手表','top'],
  'cable-sleeve-box':['数码配件抽拉小盒','充电头、数据线、U盘礼盒','top']
};
export const packBoxes = Object.fromEntries(Object.entries(styles).map(([id,[name,use,hero]])=>{
  const d=getBoxStyle(id).defaultDimensions;
  return [id,{name,use,hero:hero||'front',size:[d.length,d.width,d.height],limits:[[30,600],[15,450],[20,500]]}];
}));

export function packGeometry(id,size){
  const [length,width,height]=size;
  const style=getBoxStyle(id);
  const tree=style.build({length,width,height,endFlapRight:Math.min(width*.75,style.defaultDimensions.endFlapRight)});
  // Upstream runtime IDs change between builds. Persist artwork against stable face roles.
  const counts=new Map();
  for(const node of flattenTree(tree)){
    const count=(counts.get(node.face)||0)+1;
    counts.set(node.face,count);
    node.id=count===1?node.face:node.face+'-'+count;
  }
  const layout=computeFlatLayout(tree);
  const {width:w,height:h}=layout.bounds;
  const flip=([x,y])=>[x,h-y];
  const panels=layout.panels.map(p=>({panelId:p.id,role:p.id==='front'?'hero':'design',surface:'outside',pts:p.points.map(flip)}));
  const segs=[...layout.cutOutline.map(points=>({t:'cut',pts:points.map(flip)})),...layout.foldLines.map(({a,b})=>({t:'crease',pts:[flip(a),flip(b)]}))];
  const path=points=>'M'+points.map(point=>point.join(' ')).join('L');
  const lines=type=>segs.filter(s=>s.t===type).map(s=>path(s.pts)).join(' ');
  return {tree,layout,panels,segs,sbb:[0,0,w,h],fills:panels.map(p=>p.pts),cutPath:lines('cut'),creasePath:lines('crease'),fillPath:panels.map(p=>path(p.pts)+'Z').join(' ')};
}
