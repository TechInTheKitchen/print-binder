// Visible content bounds, in the displayed page's top-left point coordinates.
// Include faint marks, borders, and footers; never trim blank pages.
export function pixelBounds(data,width,height,start=0,end=width) {
  let left=end,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=start;x<end;x++) {
    const i=(y*width+x)*4,a=data[i+3]/255;
    if(a&&(255-(255-data[i])*a<252||255-(255-data[i+1])*a<252||255-(255-data[i+2])*a<252)) {
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if(right<0)return null;
  left=Math.max(start,left-2);top=Math.max(0,top-2);
  right=Math.min(end,right+3);bottom=Math.min(height,bottom+3);
  return {x:left-start,y:top,width:right-left,height:bottom-top};
}
export function detectPageMargins(canvas,pageWidth,pageHeight) {
  let sample=canvas;
  if(Math.max(canvas.width,canvas.height)>1000) {
    sample=document.createElement('canvas');const scale=1000/Math.max(canvas.width,canvas.height);
    sample.width=Math.max(1,Math.round(canvas.width*scale));sample.height=Math.max(1,Math.round(canvas.height*scale));sample.getContext('2d').drawImage(canvas,0,0,sample.width,sample.height);
  }
  const {width,height}=sample,data=sample.getContext('2d',{willReadFrequently:true}).getImageData(0,0,width,height).data;
  const mid=Math.round(width/2);
  function bounds(start,end,points){
    const b=pixelBounds(data,width,height,start,end);
    return b?{x:b.x/(end-start)*points,y:b.y/height*pageHeight,width:b.width/(end-start)*points,height:b.height/height*pageHeight}:null;
  }
  return {contentBounds:bounds(0,width,pageWidth),halfBounds:[bounds(0,mid,pageWidth/2),bounds(mid,width,pageWidth/2)]};
}
export function sourceCrops(pages,indices,trim,padding=4.32,consistent=true) {
  const groups=new Map();
  for(const index of new Set(indices)) {
    const p=pages[index],b=p.contentBounds;if(!b)continue;
    const key=`${p.width.toFixed(2)}:${p.height.toFixed(2)}`,old=groups.get(key);
    groups.set(key,old?{x:Math.min(old.x,b.x),y:Math.min(old.y,b.y),right:Math.max(old.right,b.x+b.width),bottom:Math.max(old.bottom,b.y+b.height)}:{x:b.x,y:b.y,right:b.x+b.width,bottom:b.y+b.height});
  }
  return pages.map(p=>{
    const full={x:0,y:0,width:p.width,height:p.height};if(!trim||!p.contentBounds)return full;
    const b=consistent?groups.get(`${p.width.toFixed(2)}:${p.height.toFixed(2)}`):null;
    const bounds=b?{x:b.x,y:b.y,width:b.right-b.x,height:b.bottom-b.y}:p.contentBounds;
    const x=Math.max(0,bounds.x-padding),y=Math.max(0,bounds.y-padding),right=Math.min(p.width,bounds.x+bounds.width+padding),bottom=Math.min(p.height,bounds.y+bounds.height+padding);
    return {x,y,width:right-x,height:bottom-y};
  });
}
