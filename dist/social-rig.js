import {createSocialPose} from './social-poses.js?v=775537e84d';
import {drinks} from './festival-motion.js?v=775537e84d';

// One independent overlay per live skeleton. Keep static cup meshes shared
// across browsers' local characters but never share the object parentage.
const cups=[];
export function provideDrinkModels(templates) {
  cups.splice(0,cups.length,...templates);
}
export function socialRig(root) {
  let pose,held,flavour;
  function reset() { pose?.reset(); }
  function apply(a) {
    if(!a) {
      if(pose) pose.apply();
      delete root.userData.activityPose;
      return;
    }
    pose ||= createSocialPose(root);
    if(flavour!==a.flavour || (!held && a.flavour)) {
      flavour=a.flavour;
      held=cups[drinks.indexOf(flavour)]?.clone()||null;
      if(held) {
        held.name='Drink · '+flavour;
        held.frustumCulled=false;
        held.castShadow=true;
      }
    }
    root.userData.activityPose=a.pose;
    pose.apply({...a,cup:held});
  }
  return {reset,apply,dispose(){pose?.dispose();held=null;pose=null;}};
}
