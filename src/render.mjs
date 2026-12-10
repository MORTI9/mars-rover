import {add,sub,scale,dot,cross,turnX,turnY,turnZ,rad} from './geometry.mjs';

const near = .35;
const horizon = [234,175,134];
const zenith = [100,111,139];
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const lerp = (a,b,t) => a+(b-a)*t;

function cameraFor(sample,width,height) {
  const [pitch,yaw,roll]=sample.view;
  const toCamera = point=>{
    const [x,y,z]=turnZ(turnX(turnY(sub(point,sample.eye),-yaw),-pitch),-roll);
    return [x,y,-z];
  };
  const focal=(height/2)/Math.tan(rad(37)/2);
  const perspective=([x,y,d])=>[width/2+focal*x/d,height/2-focal*y/d,1/d];
  return {toCamera,perspective,focal,pitch,roll};
}

function clipNear(points) {
  const result=[];
  let a=points.at(-1);
  for (const b of points) {
    const aInside=a[2]>=near, bInside=b[2]>=near;
    if (aInside!==bInside) {
      const t=(near-a[2])/(b[2]-a[2]);
      result.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t),near]);
    }
    if (bInside) result.push(b);
    a=b;
  }
  return result;
}

function setSky(rgb,width,height,camera) {
  const pitch=Math.sin(camera.pitch);
  const tilt=Math.sin(camera.roll);
  for (let y=0;y<height;y++) {
    const row=(height/2-y)/camera.focal+pitch;
    for (let x=0;x<width;x++) {
      const angle=row+tilt*(x-width/2)/camera.focal;
      const blend=clamp(angle*1.25,0,1);
      const pixel=3*(y*width+x);
      for (let c=0;c<3;c++) rgb[pixel+c]=Math.round(lerp(horizon[c],zenith[c],blend));
    }
  }
}

const edge = (a,b,x,y) => (b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);

function rasterize(a,b,c,writePixel,width,height) {
  const area=edge(a,b,c[0],c[1]);
  if (Math.abs(area)<1e-8) return;
  const left=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5));
  const right=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
  const top=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5));
  const bottom=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
  const stepx=[(b[1]-c[1])/area,(c[1]-a[1])/area,(a[1]-b[1])/area];
  for (let y=top;y<=bottom;y++) {
    let wa=edge(b,c,left+.5,y+.5)/area;
    let wb=edge(c,a,left+.5,y+.5)/area;
    let wc=1-wa-wb;
    for (let x=left;x<=right;x++) {
      if (wa>=-1e-8 && wb>=-1e-8 && wc>=-1e-8) {
        writePixel(y*width+x,wa*a[2]+wb*b[2]+wc*c[2]);
      }
      wa+=stepx[0];
      wb+=stepx[1];
      wc+=stepx[2];
    }
  }
}

function renderMesh(mesh,points,camera,sample,width,height,depth,rgb) {
  const cameraPoints=points.map(camera.toCamera);
  for (const {indices,color} of mesh.triangles) {
    const [a,b,c]=indices.map(i=>points[i]);
    const normal=cross(sub(b,a),sub(c,a));
    if (dot(normal,sub(sample.eye,a))<=1e-10) continue;
    const visible=clipNear(indices.map(i=>cameraPoints[i])).map(camera.perspective);
    if (visible.length<3) continue;
    const center=scale(add(add(a,b),c),1/3);
    const toLight=sub(sample.light,center);
    const lightDistance2=dot(toLight,toLight);
    const diffuse=Math.max(0,dot(normal,toLight)/Math.sqrt(dot(normal,normal)*Math.max(lightDistance2,1e-8)));
    const sun=.66+diffuse*.66/(1+lightDistance2/1650);
    const lit=color.map((value,i)=>clamp(value*sun*[1.02,1,.96][i],0,255));
    const write = (pixel,invDepth)=>{
      if (invDepth<=depth[pixel]) return;
      depth[pixel]=invDepth;
      const fog=clamp((1/invDepth-23)/128,0,.79);
      for (let i=0;i<3;i++) rgb[pixel*3+i]=Math.round(lerp(lit[i],horizon[i],fog));
    };
    for (let i=1;i+1<visible.length;i++) rasterize(visible[0],visible[i],visible[i+1],write,width,height);
  }
}

function shadow(mesh,points,camera,sample,width,height,depth,rgb) {
  const seen=new Uint8Array(width*height);
  const base=sample.position[1]-1.115;
  const projected=points.map(point=>{
    const ray=sub(point,sample.light);
    const t=(base-sample.light[1])/ray[1];
    return camera.toCamera(add(sample.light,scale(ray,t)));
  });
  const write = (pixel,invDepth)=>{
    if (seen[pixel] || depth[pixel]===0 || Math.abs(1/invDepth-1/depth[pixel])>.37) return;
    seen[pixel]=1;
    for (let i=0;i<3;i++) rgb[pixel*3+i]*=[.71,.66,.65][i];
  };
  for (const {indices} of mesh.triangles) {
    const visible=clipNear(indices.map(i=>projected[i])).map(camera.perspective);
    for (let i=1;i+1<visible.length;i++) rasterize(visible[0],visible[i],visible[i+1],write,width,height);
  }
}

export function renderFrame(canyon,rover,wheels,sample,width,height) {
  const rgb=new Uint8Array(width*height*3);
  const depth=new Float64Array(width*height);
  const camera=cameraFor(sample,width,height);
  setSky(rgb,width,height,camera);
  const [roll,pitch,yaw]=sample.roverAngles;
  const moved=rover.vertices.map((vertex,i)=>{
    const pivot=wheels[rover.groups[i]];
    const angle=pivot ? sample.wheelAngle+sample.wheelTurnPerZ*pivot[2] : 0;
    const local=pivot ? add(pivot,turnZ(sub(vertex,pivot),angle)) : vertex;
    return add(sample.position,turnY(turnZ(turnX(local,roll),pitch),yaw));
  });
  renderMesh(canyon,canyon.vertices,camera,sample,width,height,depth,rgb);
  shadow(rover,moved,camera,sample,width,height,depth,rgb);
  renderMesh(rover,moved,camera,sample,width,height,depth,rgb);
  return rgb;
}
