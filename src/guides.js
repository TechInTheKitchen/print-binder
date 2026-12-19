// All guide coordinates are measured from the top left in sheet points.
export function guideLines(layout) {
  const {mode,cols,rows,cellWidth,cellHeight,gap,rowGap}=layout;
  const left=layout.originX??layout.margin,top=layout.originY??layout.margin;
  const stepX=cellWidth+gap,stepY=cellHeight+rowGap;
  const right=left+cols*stepX-gap,bottom=top+rows*stepY-rowGap;
  const verticalFold=mode==='booklet'||mode==='spread',horizontalFold=mode==='passport';
  const lines=new Map();
  function line(x1,y1,x2,y2,dash) {
    const key=[x1,y1,x2,y2].map(value=>value.toFixed(5)).join(',');
    lines.set(key,{x1,y1,x2,y2,dash});
  }
  if(layout.guides&&mode!=='spread'){
    const pairCols=verticalFold?2:1,pairRows=horizontalFold?2:1;
    for(let r=0;r<rows;r+=pairRows)for(let c=0;c<cols;c+=pairCols){
      const x=left+c*stepX,y=top+r*stepY;
      const endX=x+pairCols*stepX-gap,endY=y+pairRows*stepY-rowGap;
      line(x,y,endX,y,[2,2]);
      line(x,endY,endX,endY,[2,2]);
      line(x,y,x,endY,[2,2]);
      line(endX,y,endX,endY,[2,2]);
    }
  }
  if(layout.columnCuts&&!verticalFold)for(let col=1;col<cols;col++){
    const x=left+col*stepX-gap/2;
    line(x,top,x,bottom,[2,2]);
  }
  if(layout.rowCuts&&!horizontalFold)for(let row=1;row<rows;row++){
    const y=top+row*stepY-rowGap/2;
    line(left,y,right,y,[2,2]);
  }
  function fold(start,end,fixed,vertical) {
    const draw=(a,b,dash)=>vertical?line(fixed,a,fixed,b,dash):line(a,fixed,b,fixed,dash);
    if(layout.foldLine)draw(start,end,[6,3]);
    if(layout.foldTicks){
      const length=Math.min(9,(end-start)/4);
      draw(start,start+length,[]);
      draw(end-length,end,[]);
    }
  }
  if(verticalFold)for(let row=0;row<rows;row++){
    const y=top+row*stepY;
    fold(y,y+cellHeight,left+cellWidth+gap/2,true);
  }
  if(horizontalFold)for(let col=0;col<cols;col++){
    const x=left+col*stepX;
    fold(x,x+cellWidth,top+cellHeight+rowGap/2,false);
  }
  return [...lines.values()];
}

export const guideColor=.38;
export const guideWidth=.5;
export const pageNumberSize=9;

export function pageNumbers(layout,side) {
  return layout.placements[side].filter(p=>p?.pageNumber!=null).map(p=>({
    text:String(p.pageNumber),x:p.x+p.width/2,y:p.y+p.height-12,
  }));
}
