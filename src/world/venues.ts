import { getDistrictAt } from './worldConfig';
import type { HandcraftedLandmark } from './districtBlueprints';
import type { OpenWorldActivityDef } from '../types/game';

type Category = 'mall'|'cinema'|'clinic'|'park'|'food'|'fuel'|'shop';
const lots: [Category,string,number,number,string][] = [
  ['mall','Vindhya Galleria',99,-18,'#19616a'],
  ['cinema','Ganga Talkies',-100,-18,'#922941'],
  ['clinic','Jan Seva Hospital',160,192.9,'#057a87'],
  ['park','Azad Sports Ground',-100,-107.4,'#287547'],
  ['food','Kesar Restaurant',142,-18,'#bf521c'],
  ['fuel','Shakti Petrol',-294,-18,'#d55615'],
  ['shop','Mohalla Bazaar',-159,-18,'#365592'],
  ['park','Nehru Playfield',137,72.4,'#328657'],
  ['food','Kisan Dhaba',39,-317.2,'#ae5312'],
  ['fuel','Highway Motors',204,370.2,'#16569a'],
  ['cinema','Sangam Cinema',378,192.9,'#672751'],
  ['clinic','Ganga Hospital',-394,192.9,'#18708e'],
  ['mall','Sarai Centre',-302,370.2,'#463e73'],
  ['shop','Ghat Provisions',321,-348.6,'#9a5929'],
  ['food','Peepal Chai House',-267,-66.9,'#b55130'],
  ['park','Purvanchal Maidan',456,267.4,'#497b37'],
];
export const venues = lots.map(([category,label,x,z,trimColor],i)=>{
  const id = ('venue_'+i) as `venue_${number}`;
  const width = category==='park'||category==='mall'?24:category==='food'||category==='shop'?14:20;
  const height = {mall:12,cinema:9,clinic:11,park:1,fuel:5,food:4.5,shop:5}[category];
  const base = {id,label,x,z,width,height,depth:14};
  const landmark:HandcraftedLandmark = {id,districtId:getDistrictAt(x,z),chunkCx:Math.floor(x/120),chunkCz:Math.floor(z/120),
    structure:{...base,kind:category==='fuel'?'pump':'shop',color:'#f5e6ce',trimColor},
    collider:{...base,kind:'shop'}};
  const [shortLabel,cost] = ({
    clinic:['Treatment',180],mall:['Food court',90],cinema:['Film show',80],park:['Exercise',0],
    food:['Meal',65],fuel:['Fuel & repair',150],shop:['Groceries',40]
  } as const)[category];
  const activity:OpenWorldActivityDef = {id,name:label,shortLabel,districtId:landmark.districtId,
    pos:{x,y:0,z:z+(category==='park'?0:8.6)},cost,rewardMoney:0,repeatable:true,color:trimColor,
    description:category==='fuel'?'Refuel and repair your vehicle.':category==='cinema'?'Watch a two-hour film and rest.':shortLabel+' restores health.',
    kind:category==='fuel'?'repair':category==='cinema'?'film':'heal'};
  return {landmark,activity,category};
});
export const venueById = new Map(venues.map(v=>[v.landmark.id,v]));
