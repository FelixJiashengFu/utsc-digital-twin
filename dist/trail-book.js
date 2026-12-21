import {trailSites} from './trail-site.js?v=775537e84d';

// The four marks are ephemeral room state. No profile storage or location
// history. The browser can request a stamp, only the room can award one.
export const stampTour={id:'stamp-walk',name:{en:'Four corners stamp walk',zh:'校园四站集章游'}};
const notes={
  cycle:{en:'A bike of your own can be a whole campus in five minutes. Who taught you to balance on two wheels?',
    zh:'有辆单车，校园一下就小了。你还记得是谁扶着车后座，教你骑车的吗？'},
  books:{en:'Imagine leaving a book for the next class at this little cedar library. Which title would you choose?',
    zh:'假如能把一本书留在这间木屋书亭，送给下一届的同学，你会选哪一本？'},
  maple:{en:'Look up through the maple leaves. Here’s a spot for a photo each time we come back.',
    zh:'抬头看枫叶落下的光斑。以后每次回学校，我们都来花廊拍张照吧。'},
  orbit:{en:'The planets keep turning in this little garden. Meet me here on our next lap around the Sun?',
    zh:'看，花园里的小行星还在转。再绕太阳一圈，我们还在这里见吗？'},
};
export const stampStops=trailSites.map((s,i)=>({...s,bit:1<<i,note:notes[s.id]}));
export const fullBook=(1<<stampStops.length)-1;
export const stampCount=marks=>stampStops.reduce((n,s)=>n+Number(!!(marks&s.bit)),0);
export const stamped=(person,site)=>!!(person.stamps&site.bit);
export function canStamp(site,pose,leader) {
  if(!site || !pose) return false;
  const near=(p,d)=>Math.hypot(p.x-site.x,p.y-site.y)<=d;
  // In a twenty-person file the last walkers can be metres behind. Include
  // everyone assigned to this guide while the guide is at a scheduled stop.
  return near(pose,5.6) || (!!leader && !leader.walking && near(leader,.15));
}
