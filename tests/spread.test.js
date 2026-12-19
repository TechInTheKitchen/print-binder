import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../src/layout.js';
import {guideLines,pageNumbers} from '../src/guides.js';

const config={mode:'spread',matchSource:true,range:'',pageNumbers:true};
const letter={width:792,height:612};

test('reading-order spreads contribute two sequential pages before booklet imposition',()=>{
  const layout=makeLayout(config,[letter,letter,letter,letter]);
  assert.deepEqual(layout.sides,[[7,0],[1,6],[5,2],[3,4]]);
  assert.deepEqual(layout.placements[0].map(({index,label,x,crop,scale})=>[index,label,x,crop,scale]),[
    [3,'8',0,{x:396,y:0,width:396,height:612},1],
    [0,'1',396,{x:0,y:0,width:396,height:612},1],
  ]);
  assert.deepEqual(pageNumbers(layout,1),[{text:'2',x:198,y:600},{text:'7',x:594,y:600}]);
});

test('reading-order padding follows all source halves and keeps their numbers',()=>{
  const layout=makeLayout({...config,range:'3,1,2'},[letter,letter,letter]);
  assert.deepEqual(layout.sides,[[null,0],[1,null],[5,2],[3,4]]);
  assert.equal(layout.blank,2);
  assert.equal(layout.placements[0][1].index,2);
  assert.deepEqual(pageNumbers(layout,0),[{text:'1',x:594,y:600}]);
});

test('covers-first spreads retain the source halves and put covers on the outside',()=>{
  const layout=makeLayout({...config,coverOrder:'back-front'},[letter,letter,letter,letter]);
  assert.deepEqual(layout.sides,[[0,1],[2,7],[6,3],[4,5]]);
  assert.deepEqual(layout.placements[0].map(({label,x,crop,scale})=>[label,x,crop,scale]),[
    ['back cover',0,{x:0,y:0,width:396,height:612},1],
    ['front cover',396,{x:396,y:0,width:396,height:612},1],
  ]);
  assert.deepEqual(pageNumbers(layout,0),[]);
  assert.deepEqual(pageNumbers(layout,1),[{text:'1',x:198,y:600},{text:'6',x:594,y:600}]);
});

test('the first selected spread supplies the covers and padding stays inside them',()=>{
  const layout=makeLayout({...config,range:'3,1,2',coverOrder:'front-back'},[letter,letter,letter]);
  assert.deepEqual(layout.sides,[[1,0],[2,null],[null,3],[4,5]]);
  assert.deepEqual(layout.placements[0].map(({index})=>index),[2,2]);
  assert.deepEqual(layout.placements[1].map(p=>p?.index??null),[0,null]);
  assert.equal(layout.blank,2);
});

test('paper with a different aspect ratio leaves spare space beyond the center fold',()=>{
  const layout=makeLayout({...config,matchSource:false,width:900,height:612},[letter,letter]);
  const [left,right]=layout.placements[0];
  assert.equal(left.x,54);
  assert.equal(left.x+left.width,right.x);
  assert.equal(right.x,450);
  assert.equal(right.x+right.width,846);
  assert.equal(left.scale,1);
  assert.ok(layout.warnings.some(w=>w.includes('Aspect ratio mismatch')));
});

test('cut guides and fold guides can be selected independently',()=>{
  const layout={...makeLayout(config,[letter]),cols:2,rows:2,cellHeight:300,rowGap:12};
  assert.deepEqual(guideLines({...layout,mode:'booklet',columnCuts:true,rowCuts:true}),[
    {x1:0,y1:306,x2:792,y2:306,dash:[2,2]},
  ]);
  assert.deepEqual(guideLines({...layout,mode:'passport',foldTicks:true}).slice(0,2),[
    {x1:0,y1:306,x2:9,y2:306,dash:[]},{x1:387,y1:306,x2:396,y2:306,dash:[]},
  ]);
  assert.deepEqual(guideLines({...makeLayout(config,[letter]),foldLine:true}),[
    {x1:396,y1:0,x2:396,y2:612,dash:[6,3]},
  ]);
});
