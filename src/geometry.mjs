import {readFileSync} from 'node:fs';

export const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const scale = (v,k) => [v[0]*k,v[1]*k,v[2]*k];
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const rad = angle => angle*Math.PI/180;

export function turnX([x,y,z], angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [x,y*c-z*s,y*s+z*c];
}

export function turnY([x,y,z], angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [x*c+z*s,y,-x*s+z*c];
}

export function turnZ([x,y,z], angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [x*c-y*s,x*s+y*c,z];
}

function records(text) {
  return text.split(/\r?\n/).map(line => line.split('#')[0].trim()).filter(Boolean)
    .map(line => line.split(/\s+/));
}

function loadMtl(path, palette) {
  let name;
  for (const [command,...args] of records(readFileSync(path,'utf8'))) {
    if (command==='newmtl') name = args.join(' ');
    if (command==='Kd' && name) palette.set(name,args.slice(0,3).map(n=>255*Number(n)));
  }
}

export function loadObj(path) {
  const vertices=[];
  const groups=[];
  const triangles=[];
  const palette=new Map();
  let color=[200,200,200], group='';
  for (const [command,...args] of records(readFileSync(path,'utf8'))) {
    if (command==='mtllib') loadMtl(new URL(args.join(' '),path),palette);
    if (command==='usemtl') {
      color=palette.get(args.join(' '));
      if (!color) throw new Error('Undefined material: '+args.join(' '));
    }
    if (command==='g' || command==='o') group=args[0];
    if (command==='v') {
      const vertex=args.slice(0,3).map(Number);
      if (vertex.length!==3 || !vertex.every(Number.isFinite)) throw new Error('Invalid OBJ vertex');
      vertices.push(vertex);
      groups.push(group);
    }
    if (command==='f') {
      const face=args.map(arg=>{
        const index=Number(arg.split('/')[0]);
        const actual=index<0 ? vertices.length+index : index-1;
        if (!vertices[actual]) throw new Error('Invalid OBJ face index: '+arg);
        return actual;
      });
      for (let i=1;i+1<face.length;i++) triangles.push({indices:[face[0],face[i],face[i+1]],color});
    }
  }
  if (!triangles.length) throw new Error('OBJ contains no triangles: '+path);
  return {vertices,groups,triangles};
}

export function loadTimeline(path) {
  const [header,...lines] = readFileSync(path,'utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  const index = new Map(fields.map((name,i)=>[name,i]));
  const rows = lines.map((line,frame)=>{
    const values=line.split(',').map(Number);
    if (values.length!==fields.length || !values.every(Number.isFinite)) throw new Error('Invalid CSV row '+(frame+2));
    const pick = (...names) => names.map(name=>{
      if (!index.has(name)) throw new Error('Missing CSV column: '+name);
      return values[index.get(name)];
    });
    const [frameNumber,time,wheelAngle]=pick('frame','time_s','wheel_deg');
    if (frameNumber!==frame) throw new Error('CSV frame indices must be consecutive');
    const wheelTurnPerZ=index.has('wheel_turn_per_z_deg') ? values[index.get('wheel_turn_per_z_deg')] : 0;
    return {
      time, wheelAngle:rad(wheelAngle), wheelTurnPerZ:rad(wheelTurnPerZ),
      position:pick('rover_x','rover_y','rover_z'),
      roverAngles:pick('rover_roll_x_deg','rover_pitch_z_deg','rover_yaw_y_deg').map(rad),
      light:pick('light_x','light_y','light_z'),
      eye:pick('observer_x','observer_y','observer_z'),
      view:pick('view_pitch_x_deg','view_yaw_y_deg','view_roll_z_deg').map(rad)
    };
  });
  if (rows.length<2 || rows[0].time!==0) throw new Error('Expected at least two samples starting at zero');
  for (let i=1;i<rows.length;i++) {
    const delay=Math.round(100*(rows[i].time-rows[i-1].time));
    if (delay<1 || delay>65535) throw new Error('CSV frame delay is outside the GIF range');
  }
  return rows;
}
