// Fictional stamp stations for the digital twin, not surveyed UTSC amenities.
// x/y are outdoor walk-network junctions in metres east/north. A visitor at
// that junction faces the prop (yaw 0 south, pi/2 east), which faces back.
function stop(id,en,zh,color,model,x,y,degrees,offset) {
  const yaw=degrees*Math.PI/180;
  return {id,en,zh,color,model,x,y,yaw,virtual:true,landmark:{
    x:x+offset*Math.sin(yaw),y:y-offset*Math.cos(yaw),yaw:yaw-Math.PI,
  }};
}

// Clockwise from the Student Centre. The book and bicycle stops sit along
// the approaches to AC, followed by the gardens near HW and SW.
export const trailSites=[
  stop('cycle','Campus Bike Works','校园单车工坊','#ffbe60','BikeWorks',55.5,-87,100,5.4),
  stop('books','Cedar Book Nook','木屋书亭','#72e4c7','BookNook',21.1,-163.2,230,4.15),
  stop('maple','Maple Arbour','枫影花廊','#ff8675','MapleArbour',-31.6,-151.2,330,4.25),
  stop('orbit','Planet Garden','行星花园','#b9a0ff','PlanetGarden',-83.1,-118.6,330,4.58),
];
