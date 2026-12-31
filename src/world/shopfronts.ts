export const shopfronts=[
  ['मिठाई घर','Sweet shop','#963d32'],['दवा केन्द्र','Pharmacy','#116653'],
  ['चश्मा घर','Opticians','#33587e'],['पुस्तक भंडार','Books & stationery','#844535'],
  ['जूता घर','Footwear','#533d30'],['साइकिल सेवा','Cycle repairs','#2c5660'],
  ['फूल माला','Florist','#923565'],['टेलर्स','Tailoring','#553e71'],
  ['दूध दही','Dairy','#266291'],['आटा चक्की','Flour mill','#88522c'],
  ['मोबाइल सेवा','Phone repair','#305077'],['बर्तन भंडार','Kitchenware','#24635c'],
  ['बाल कटिंग','Barber','#843b40'],['बेकरी','Bakery','#974d25'],
  ['कृषि सेवा','Farm supplies','#406435'],['रंग महल','Paints & tools','#6c3381']
] as const;
export function shopFor(id:string){
  const [,cx,cz,,index]=id.split('_');
  return shopfronts[Math.abs(Number(cx)*37+Number(cz)*19+Number(index)*7)%shopfronts.length];
}
