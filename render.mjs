import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {loadObj,loadTimeline} from './src/geometry.mjs';
import {renderFrame} from './src/render.mjs';
import {GifWriter} from './src/gif.mjs';

const root=new URL('./',import.meta.url);
const width=640, height=360;
const rover=loadObj(new URL('assets/rover.obj',root));
const canyon=loadObj(new URL('assets/canyon.obj',root));
const timeline=loadTimeline(new URL('data/timeline.csv',root));
const wheels=JSON.parse(readFileSync(new URL('data/wheels.json',root),'utf8'));

mkdirSync(new URL('media/',root),{recursive:true});
const gif=new GifWriter(width,height);
for(let i=0;i<timeline.length;i++) {
  const sample=timeline[i];
  const delay=i+1<timeline.length ? timeline[i+1].time-sample.time : sample.time-timeline[i-1].time;
  const supersampled=renderFrame(canyon,rover,wheels,sample,width*2,height*2);
  const pixels=new Uint8Array(width*height*3);
  const stride=width*2*3;
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;x++) {
      const topLeft=2*y*stride+6*x;
      const dest=3*(y*width+x);
      for (let c=0;c<3;c++) {
        const index=topLeft+c;
        pixels[dest+c]=Math.round((supersampled[index]+supersampled[index+3]+
          supersampled[index+stride]+supersampled[index+stride+3])/4);
      }
    }
  }
  gif.frame(pixels,Math.round(100*delay));
}
const result=gif.finish();
writeFileSync(new URL('media/mars-rover.gif',root),result);
console.log('media/mars-rover.gif | '+timeline.length+' frames | '+width+'x'+height+' | '+result.length+' bytes');
