function makePalette(rgb) {
  const count=new Uint32Array(32768);
  const sums=new Uint32Array(32768*3);
  const keys=new Uint16Array(rgb.length/3);
  for (let i=0;i<keys.length;i++) {
    const r=rgb[i*3], g=rgb[i*3+1], b=rgb[i*3+2];
    const key=((r>>3)<<10)|((g>>3)<<5)|(b>>3);
    keys[i]=key;
    count[key]++;
    sums[key*3]+=r;
    sums[key*3+1]+=g;
    sums[key*3+2]+=b;
  }
  const bins=[];
  for (let key=0;key<count.length;key++) {
    if (count[key]) bins.push({key,weight:count[key],value:[key>>10,(key>>5)&31,key&31]});
  }
  function box(entries) {
    const lo=[31,31,31], hi=[0,0,0];
    let weight=0;
    for (const bin of entries) {
      weight+=bin.weight;
      for (let c=0;c<3;c++) {
        lo[c]=Math.min(lo[c],bin.value[c]);
        hi[c]=Math.max(hi[c],bin.value[c]);
      }
    }
    const ranges=hi.map((n,i)=>n-lo[i]);
    const extent=Math.max(...ranges);
    return {entries,weight,channel:ranges.indexOf(extent),priority:extent*Math.sqrt(weight)};
  }
  const boxes=[box(bins)];
  while (boxes.length<256) {
    let index=-1;
    for (let i=0;i<boxes.length;i++) {
      if (boxes[i].entries.length>1 && (index<0 || boxes[i].priority>boxes[index].priority)) index=i;
    }
    if (index<0) break;
    const {entries,channel,weight}=boxes[index];
    entries.sort((a,b)=>a.value[channel]-b.value[channel]);
    let cumulative=0, split=0;
    while (split<entries.length-1 && cumulative<weight/2) cumulative+=entries[split++].weight;
    boxes[index]=box(entries.slice(0,split));
    boxes.push(box(entries.slice(split)));
  }
  const palette=new Uint8Array(256*3);
  const indexFor=new Uint8Array(count.length);
  boxes.forEach(({entries,weight},index)=>{
    const color=[0,0,0];
    for (const {key} of entries) {
      indexFor[key]=index;
      for (let c=0;c<3;c++) color[c]+=sums[key*3+c];
    }
    for (let c=0;c<3;c++) palette[index*3+c]=Math.round(color[c]/weight);
  });
  return {palette,pixels:Uint8Array.from(keys,key=>indexFor[key])};
}

function lzw(pixels) {
  const clear=256, end=257, capacity=4096;
  const dictionary=new Uint16Array(capacity*256);
  let next=258, width=9, pending=0, bits=0;
  const bytes=[];
  function code(value) {
    pending|=value<<bits;
    bits+=width;
    while (bits>=8) {
      bytes.push(pending&255);
      pending>>>=8;
      bits-=8;
    }
  }
  code(clear);
  let prefix=pixels[0];
  for (let i=1;i<pixels.length;i++) {
    const suffix=pixels[i], key=prefix*256+suffix;
    const known=dictionary[key];
    if (known) {
      prefix=known;
      continue;
    }
    code(prefix);
    if (next===capacity) {
      code(clear);
      dictionary.fill(0);
      next=258;
      width=9;
    } else {
      if (next===(1<<width)) width++;
      dictionary[key]=next++;
    }
    prefix=suffix;
  }
  code(prefix);
  if (width<12 && next===(1<<width)) width++;
  code(end);
  if (bits) bytes.push(pending&255);
  return Uint8Array.from(bytes);
}

const bytes = (...numbers)=>Buffer.from(numbers);
const pair = n=>[n&255,n>>8];
export class GifWriter {
  constructor(width,height) {
    this.width=width;
    this.height=height;
    this.blocks=[
      Buffer.from('GIF89a','ascii'),
      bytes(...pair(width),...pair(height),0x70,0,0),
      bytes(0x21,0xff,11),Buffer.from('NETSCAPE2.0','ascii'),bytes(3,1,0,0,0)
    ];
  }
  frame(rgb,delay) {
    const {palette,pixels}=makePalette(rgb);
    const packed=lzw(pixels);
    this.blocks.push(
      bytes(0x21,0xf9,4,0x04,...pair(delay),0,0),
      bytes(0x2c,0,0,0,0,...pair(this.width),...pair(this.height),0x87),
      palette,bytes(8)
    );
    for (let i=0;i<packed.length;i+=255) {
      const block=packed.subarray(i,i+255);
      this.blocks.push(bytes(block.length),block);
    }
    this.blocks.push(bytes(0));
  }
  finish() {
    return Buffer.concat([...this.blocks,bytes(0x3b)]);
  }
}
