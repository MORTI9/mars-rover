import { mkdirSync, writeFileSync } from 'node:fs';

const root = new URL('./', import.meta.url);
for (const name of ['assets', 'data', 'media']) mkdirSync(new URL(name, root), {recursive: true});
const save = (path, data) => writeFileSync(new URL(path, root), data);
const fixed = value => value.toFixed(5).replace(/\.?0+$/, '') || '0';

class Mesh {
  constructor(name, palette) {
    this.name = name;
    this.palette = palette;
    this.vertexCount = 0;
    this.material = '';
    this.lines = ['mtllib ' + name + '.mtl'];
  }

  group(name) {
    this.lines.push('g ' + name);
  }

  shape(vertices, faces, material) {
    for (const point of vertices) this.lines.push('v ' + point.map(fixed).join(' '));
    for (const face of faces) {
      const color = face.material ?? material;
      if (color !== this.material) {
        this.lines.push('usemtl ' + color);
        this.material = color;
      }
      const indices = (face.indices ?? face).map(index => index + this.vertexCount + 1);
      this.lines.push('f ' + indices.join(' '));
    }
    this.vertexCount += vertices.length;
  }

  quad(points, material) {
    this.shape(points, [[0, 1, 2, 3]], material);
  }

  box(x0,y0,z0,x1,y1,z1,material,top = material) {
    this.shape([
      [x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],
      [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]
    ], [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],
      {indices:[3,7,6,2],material:top}], material);
  }

  ringStack(rings, segments, bandMaterial) {
    const points = rings.flat();
    const faces = [];
    for (let ring = 0; ring < rings.length - 1; ring++) {
      for (let side = 0; side < segments; side++) {
        const a = ring*segments+side;
        const b = ring*segments+(side+1)%segments;
        faces.push({indices:[a,b,b+segments,a+segments],material:bandMaterial(ring, side)});
      }
    }
    const first = Array.from({length: segments}, (_, i) => segments-1-i);
    const last = first.map(i => points.length-1-i);
    faces.push({indices:first,material:bandMaterial(0,0)});
    faces.push({indices:last,material:bandMaterial(rings.length-2,0)});
    this.shape(points, faces);
  }

  finish() {
    save('assets/' + this.name + '.obj', this.lines.join('\n') + '\n');
    const materials = Object.entries(this.palette).map(([name, rgb]) =>
      'newmtl ' + name + '\nKd ' + rgb.map(c => fixed(c/255)).join(' '));
    save('assets/' + this.name + '.mtl', materials.join('\n\n') + '\n');
  }
}

const rover = new Mesh('rover', {
  orange:[234,130,50], safety:[255,189,86], ivory:[241,220,171],
  navy:[33,49,59], charcoal:[42,42,45], rubber:[53,51,50], tread:[70,64,59],
  hub:[174,154,124], glass:[43,117,131], glint:[102,174,181],
  solar:[40,67,102], grid:[89,128,154], lamps:[255,233,165], rear:[202,59,46]
});
rover.group('chassis');
rover.box(-2.51,-.42,-.95,2.52,.17,.95,'navy');
rover.box(-2.37,-.10,-1.02,2.38,.35,1.02,'orange','safety');
rover.box(-2.71,-.25,-1.10,-2.36,.00,1.10,'hub');
rover.box(2.36,-.24,-1.10,2.76,.04,1.10,'charcoal');
rover.box(-2.23,.33,-.80,2.15,.42,.80,'ivory');

rover.group('cabin');
const cabin = [[-.88,.42,-.85],[1.92,.42,-.85],[1.48,1.17,-.66],[-.65,1.17,-.66],
  [-.88,.42,.85],[1.92,.42,.85],[1.48,1.17,.66],[-.65,1.17,.66]];
rover.shape(cabin,[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2]],'orange');
rover.box(-.72,1.14,-.69,1.54,1.28,.69,'ivory');
rover.quad([[1.843,.56,-.74],[1.565,1.035,-.59],[1.565,1.035,.59],[1.843,.56,.74]],'glass');
rover.quad([[1.846,.56,-.027],[1.567,1.036,-.024],[1.567,1.036,.024],[1.846,.56,.027]],'navy');
for (const side of [-1,1]) {
  const sideWindow = points => {
    const polygon=points.map(([x,y])=>[x,y,side*(.852-(y-.42)*.19/.75)]);
    rover.quad(side>0 ? polygon : polygon.reverse(),'glass');
  };
  sideWindow([[-.48,.63],[.41,.63],[.41,1.04],[-.41,1.04]]);
  sideWindow([[.52,.63],[1.63,.63],[1.39,1.04],[.52,1.04]]);
  const z = side*.76;
  rover.box(2.391,.12,z-.16,2.42,.27,z+.16,'lamps');
  rover.box(-2.41,.10,z-.14,-2.37,.23,z+.14,'rear');
  const zs = Math.min(side*.94,side*1.04);
  const ze = Math.max(side*.94,side*1.04);
  rover.box(-2.10,.11,zs,2.07,.20,ze,'ivory');
}
rover.group('solar_panel');
rover.box(-2.39,.40,-.77,-1.00,.56,.77,'navy');
rover.box(-2.36,.56,-.73,-1.03,.582,.73,'solar');
for (let i=0;i<5;i++) {
  const x = -2.35+.32*i;
  rover.box(x,.58,-.73,x+.026,.589,.73,'grid');
}
for (const z of [-.69,-.34,0,.34,.69]) rover.box(-2.35,.581,z,-1.05,.59,z+.018,'grid');
rover.group('camera_mast');
rover.box(-.62,1.27,-.11,-.43,1.93,.11,'hub');
rover.box(-.82,1.86,-.30,-.24,2.11,.30,'ivory');
rover.box(-.241,1.909,-.245,-.212,2.06,.245,'navy');
for (const z of [-.125,.125]) rover.box(-.210,1.928,z-.055,-.192,2.047,z+.055,'glint');

const wheelCenters = [];
const tireRadius = .615;
const routeRadius = 18*tireRadius;
const wheelOffset = 2*tireRadius;
for (const side of [-1,1]) {
  rover.group('suspension');
  const z0=Math.min(side*.86,side*1.38), z1=Math.max(side*.86,side*1.38);
  rover.box(-2.11,-.36,z0,2.11,-.23,z1,'hub');
  for (const x of [-1.84,0,1.84]) {
    rover.group('suspension');
    rover.box(x-.13,-.55,z0,x+.13,-.22,z1,'navy');
    const y = -.51, z = side*wheelOffset;
    const group = 'wheel_' + wheelCenters.length;
    wheelCenters.push([group,x,y,z]);
    rover.group(group);
    const sections = [[-.295,.33],[-.291,.48],[-.20,tireRadius],[.20,tireRadius],[.291,.48],[.295,.33]];
    const rings = sections.map(([offset,radius]) => Array.from({length:20},(_,i) => {
      const a=i/20*2*Math.PI;
      return [x+radius*Math.cos(a),y+radius*Math.sin(a),z+offset];
    }));
    rover.ringStack(rings,20,(ring,i)=>ring===2 ? (i%2===0 ? 'tread' : 'rubber') : 'charcoal');
    for (const offset of [-1,1]) {
      const hub = [z+offset*.296,z+offset*.322].sort((a,b)=>a-b);
      const caps = hub.map(zz=>Array.from({length:12},(_,i)=>{
        const a=i/12*2*Math.PI;
        return [x+.268*Math.cos(a),y+.268*Math.sin(a),zz];
      }));
      rover.ringStack(caps,12,()=> 'hub');
      const marker = [z+offset*.323,z+offset*.343].sort((a,b)=>a-b);
      rover.box(x-.062,y+.018,marker[0],x+.062,y+.23,marker[1],'ivory');
      rover.box(x-.048,y-.087,marker[0],x+.048,y+.008,marker[1],'charcoal');
    }
  }
}
rover.finish();
save('data/wheels.json', JSON.stringify(Object.fromEntries(wheelCenters.map(([g,...p])=>[g,p])), null, 2)+'\n');

const mars = new Mesh('canyon', {
  trackA:[194,126,82],trackB:[188,119,78],trackC:[200,131,87],rut:[161,98,68],
  sandA:[173,104,72],sandB:[177,109,75],sandC:[183,113,80],sandD:[165,98,70],
  pale:[229,155,102],clay:[197,113,73],rust:[161,78,56],plum:[126,65,56],
  basalt:[97,66,61],boulder:[148,82,57],dune:[201,126,84]
});
let seed = 329;
function random() {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}

const fullTurn = 2*Math.PI;
const height = angle => .22*Math.sin(angle)+.08*Math.cos(2*angle);
const heightDerivative = angle => .22*Math.cos(angle)-.16*Math.sin(2*angle);
function ground(radius,angle) {
  const x=radius*Math.cos(angle), z=radius*Math.sin(angle);
  const distance=Math.max(0,Math.abs(radius-routeRadius)-3.3);
  const ruggedness=Math.min(1,distance/8);
  const uneven=.52*Math.sin(x*.27+z*.21)+.35*Math.cos(x*.16-z*.28);
  const y=Math.min(radius/5,1)*height(angle)+ruggedness*uneven;
  return [x,y,z];
}

mars.group('desert_and_tracks');
const offsets=[-6.8,-4.3,-3.25,-2.4,-1.55,-1.06,-.7,.7,1.06,1.55,2.4,3.25,4.3,6.7];
const radii=[0,2, ...offsets.map(offset=>routeRadius+offset),21,25,30,37,46,57,73,96,125];
const sands = ['sandA','sandB','sandC','sandD'];
const tracks = ['trackA','trackB','trackC'];
const sectors=120;
for (let i=0;i<sectors;i++) {
  const start=fullTurn*i/sectors, end=fullTurn*((i+1)%sectors)/sectors;
  for (let j=0;j<radii.length-1;j++) {
    const inner=radii[j], outer=radii[j+1];
    const distance=Math.abs((inner+outer)/2-routeRadius);
    const material=distance>3.25 ? sands[Math.floor(random()*sands.length)] :
      (distance>1.06 && distance<1.55 ? 'rut' : tracks[Math.floor(random()*tracks.length)]);
    const points=[ground(inner,start),ground(inner,end),ground(outer,end),ground(outer,start)];
    mars.shape(points,inner===0 ? [[0,2,3]] : [[0,1,2],[0,2,3]],material);
  }
}
function rock(x,y,z,rx,rz,rise,material) {
  const n=7;
  const offset=random()*Math.PI;
  const outline=Array.from({length:n},(_,i)=>{
    const angle=offset+2*Math.PI*i/n;
    const r=.78+.30*random();
    return [r*Math.cos(angle),r*Math.sin(angle)];
  });
  const base=outline.map(([a,b])=>[x+rx*a,y-.18,z+rz*b]);
  const middle=outline.map(([a,b])=>[x+rx*a*.91,y+rise*(.42+.2*random()),z+rz*b*.95]);
  const top=outline.map(([a,b])=>[x+rx*(a*.29+.08),y+rise,z+rz*(b*.32-.09)]);
  const faces=[];
  for(let i=0;i<n;i++) {
    const a=(i+1)%n;
    faces.push([a,i,i+n],[a,i+n,a+n],[a+n,i+n,i+2*n],[a+n,i+2*n,a+2*n]);
  }
  faces.push({indices:Array.from({length:n},(_,i)=>3*n-1-i),material:material==='basalt'?'plum':'clay'});
  mars.shape(base.concat(middle,top),faces,material);
}
mars.group('boulders_and_pebbles');
for(let i=0;i<124;i++){
  const angle=fullTurn*random();
  const central=i<28;
  const radius=central ? 5.7*random() : routeRadius+4.6+46*random()**1.6;
  const [x,y,z]=ground(radius,angle);
  const size=.13+(central ? .65 : 1.65)*random()**2;
  rock(x,y,z,size,size*(.58+random()*.64),size*(.32+.6*random()),i%4===0?'basalt':'boulder');
}
for (const [radius,angle,size] of [[22,-2.2,2.4],[23.3,-.72,3.0],[24.8,.26,2.2],
  [23.5,1.15,2.8],[25.1,2.0,3.1],[23.2,2.76,2.7],[4.1,.52,1.4]]) {
  const [x,y,z]=ground(radius,angle);
  rock(x,y,z,size,size*.78,size*.85,'boulder');
}

function mesa(x,z,rx,rz,high,phase) {
  const n = 9;
  const levels = [[0,1.42,'plum'],[.11,1.23,'rust'],[.31,1.02,'clay'],
    [.39,.99,'rust'],[.60,.89,'clay'],[.68,.88,'pale'],[.88,.80,'rust'],[1,.76,'clay']];
  const outline=Array.from({length:n},(_,i)=>{
    const angle=phase+i*2*Math.PI/n;
    const radius=.80+.30*random();
    return [Math.cos(angle)*radius,Math.sin(angle)*radius,(random()-.5)*.11];
  });
  const points=levels.flatMap(([altitude,radius])=>outline.map(([a,b,s])=>
    [x+(a*radius+.09*altitude)*rx,-.8+high*(altitude+s*Math.min(4*altitude,1)),z+(b*radius)*rz]));
  const faces=[];
  for(let ring=0;ring<levels.length-1;ring++){
    for(let i=0;i<n;i++){
      const a=ring*n+i,b=ring*n+(i+1)%n;
      const material=levels[ring][2];
      faces.push({indices:[b,a,a+n],material},{indices:[b,a+n,b+n],material});
    }
  }
  const start=(levels.length-1)*n;
  points.push([x+.09*rx,high-.8,z]);
  for(let i=0;i<n;i++) faces.push({indices:[points.length-1,start+(i+1)%n,start+i],material:'pale'});
  mars.shape(points,faces);
}
mars.group('layered_mesas');
for(const [radius,angle,rx,rz,h] of [
  [44,-2.9,8,8,10],[42,-2.4,11,10,13],[40,-1.8,8,9,11],
  [43,-1.08,8,7,13],[39,-.46,7,8,10],[44,.1,10,8,12],
  [42,.66,7,8,13],[41,1.23,8,8,11],[41,1.89,9,8,13],
  [42,2.46,9,8,11],[41,2.91,7,8,12],
  [65,-3.02,16,10,19],[62,-2.37,12,9,17],[63,-1.65,15,10,21],
  [66,-.99,13,12,20],[67,-.32,14,12,18],[67,.42,14,10,19],
  [61,1.04,11,10,17],[64,1.67,15,11,21],[65,2.32,15,12,19],[68,2.83,13,11,19]
]) mesa(radius*Math.cos(angle),radius*Math.sin(angle),rx,rz,h,random());
mars.finish();

const header = [
  'frame','time_s','rover_x','rover_y','rover_z','rover_roll_x_deg','rover_pitch_z_deg','rover_yaw_y_deg',
  'light_x','light_y','light_z','observer_x','observer_y','observer_z',
  'view_pitch_x_deg','view_yaw_y_deg','view_roll_z_deg','wheel_deg','wheel_turn_per_z_deg'
];
const deg = radians => radians*180/Math.PI;
const frames = 180;
const frameStep = .06;
const timeline = [header.join(',')];
for (let frame=0;frame<frames;frame++) {
  const turn=fullTurn*frame/frames;
  const angle=turn-1.04;
  const [sin,cos]=[Math.sin(angle),Math.cos(angle)];
  const x=routeRadius*cos, z=routeRadius*sin, y=height(angle)+1.15;
  const yaw=deg(Math.atan2(-cos,-sin));
  const pitch=deg(Math.atan2(heightDerivative(angle),routeRadius));
  const roll=-.7+.33*Math.sin(2*angle);
  const light=[x+4+5*Math.sin(angle+.6),12+2*sin,z+8+3*cos];
  const camera=[x+2.6+1.3*sin,y+3.55+.45*cos,z+11.3+cos];
  const target=[x-.08*sin,y+.9,z+.08*cos];
  const [dx,dy,dz]=target.map((value,i)=>value-camera[i]);
  const viewPitch=deg(Math.atan2(dy,Math.hypot(dx,dz)));
  const viewYaw=deg(Math.atan2(-dx,-dz));
  const viewRoll=.65*sin;
  timeline.push([frame,frame*frameStep,x,y,z,roll,pitch,yaw,...light,...camera,viewPitch,viewYaw,viewRoll,
    -deg(turn*routeRadius/tireRadius),deg(turn/tireRadius)].map(fixed).join(','));
}
save('data/timeline.csv',timeline.join('\n')+'\n');
