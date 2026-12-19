import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRange,arrange,makeLayout} from '../src/layout.js';
import {checkReadability} from '../src/readability.js';
const pages=Array.from({length:8},()=>({width:612,height:792}));
const config={width:612,height:792,cols:2,rows:2,margin:18,gap:9,range:'',mode:'grid',rotate:true};
test('ranges preserve order and reject invalid page selections',()=>{assert.deepEqual(parseRange('4-6, 1',8),[3,4,5,0]);for(const value of ['0','9','6-3','1,,2','word'])assert.throws(()=>parseRange(value,8));});
test('grid pads only the final sheet',()=>{assert.deepEqual(arrange([0,1,2,3,4],2,2,'grid'),[[0,1,2,3],[4,null,null,null]]);});
test('booklet orders front and back sides and pads to multiples of four',()=>{assert.deepEqual(arrange([0,1,2,3,4,5,6,7],2,1,'booklet'),[[7,0],[1,6],[5,2],[3,4]]);assert.deepEqual(arrange([0,1,2,3,4],2,1,'booklet'),[[null,0],[1,null],[null,2],[3,4]]);});
test('2 by 2 booklet matches the requested eight-page front and back',()=>{const plan=makeLayout({...config,mode:'booklet',rotate:false},pages);assert.deepEqual(plan.sides,[[7,0,5,2],[1,6,3,4]]);assert.deepEqual(plan.placements.map(side=>side.map(p=>p.index)),[[7,0,5,2],[1,6,3,4]]);});
test('multirow booklet retains every page once and pads whole duplex sheets',()=>{for(const rows of [1,2,3,4])for(const count of [1,5,8,16,25]){const indices=Array.from({length:count},(_,i)=>i),sides=arrange(indices,2,rows,'booklet');assert.equal(sides.length%2,0);assert.ok(sides.every(side=>side.length===rows*2));assert.deepEqual(sides.flat().filter(p=>p!==null).sort((a,b)=>a-b),indices);}});
test('placements stay inside paper and preserve source aspect ratios',()=>{const plan=makeLayout(config,pages);assert.equal(plan.sides.length,2);for(const side of plan.placements)for(const p of side){assert.ok(p.x>=18&&p.y>=18);assert.ok(p.x+p.width<=594&&p.y+p.height<=774);assert.ok(Math.abs(p.width/p.height-(p.rotate?792/612:612/792))<1e-9);}});
test('rotation improves fit on wide cells',()=>{const plan=makeLayout({...config,cols:1,rows:3},pages);assert.equal(plan.placements[0][0].rotate,true);});
test('rejects impossible geometry and noninteger grid dimensions',()=>{for(const patch of [{margin:400},{cols:2.5},{gap:-1},{rows:0},{width:NaN},{width:4000}])assert.throws(()=>makeLayout({...config,...patch},pages));});
test('reports blank cells, tiny text and inefficient paper use',()=>{const plan=makeLayout({...config,cols:6,rows:6,range:'1'},pages);assert.equal(plan.blank,35);assert.ok(plan.warnings.length>=3);});
test('grid flow and reversal determine physical cell order',()=>{const input=[0,1,2,3,4,5];assert.deepEqual(arrange(input,3,2,'grid','column'),[[0,2,4,1,3,5]]);assert.deepEqual(arrange(input,3,2,'grid','snake'),[[0,1,2,5,4,3]]);assert.deepEqual(arrange(input,3,2,'grid','row',true),[[5,4,3,2,1,0]]);assert.deepEqual(arrange([0,1,2],2,2,'grid','column'),[[0,2,1,null]]);});
test('grid splits source spreads before applying ranges and cell flow',()=>{
  const spreads=Array.from({length:2},()=>({width:792,height:612}));
  const plan=makeLayout({...config,sourceSplit:'left-right',range:'4,1,2',flow:'column'},spreads);
  assert.deepEqual(plan.sides,[[3,1,0,null]]);
  assert.deepEqual(plan.placements[0].map(p=>p&&[p.index,p.crop.x,p.crop.width]),[[1,396,396],[0,396,396],[0,0,396],null]);
  assert.equal(makeLayout({...config,mode:'booklet',sourceSplit:'left-right'},spreads).indices.length,2);
});
test('grid can restore a duplex booklet to reading order before selecting split pages',()=>{
  const spreads=Array.from({length:4},()=>({width:792,height:612}));
  const options={...config,sourceSplit:'booklet'};
  const plan=makeLayout(options,spreads);
  assert.deepEqual(plan.placements.flat().map(p=>[p.index,p.half]),[[0,1],[1,0],[2,1],[3,0],[3,1],[2,0],[1,1],[0,0]]);
  const selected=makeLayout({...options,range:'8,1',reverse:true},spreads);
  assert.deepEqual(selected.placements[0].slice(0,2).map(p=>[p.index,p.half]),[[0,1],[0,0]]);
  assert.throws(()=>makeLayout(options,spreads.slice(0,3)),/front and back/);
});
test('split booklet printing pairs the last half with the first on the two-column outside face',()=>{
  const spreads=Array.from({length:16},()=>({width:792,height:612}));
  const plan=makeLayout({...config,sourceSplit:'booklet-print',cols:3,rows:1,reverse:true,flow:'column'},spreads);
  assert.equal(plan.mode,'booklet');
  assert.equal(plan.cols,2);
  assert.deepEqual(plan.sides.slice(0,2),[[31,0],[1,30]]);
  assert.deepEqual(plan.placements.slice(0,2).map(side=>side.map(p=>[p.index,p.crop.x])),[[[15,396],[0,0]],[[0,396],[15,0]]]);
  assert.equal(plan.sides.length,16);
});
test('split booklet padding preserves the outside pair after applying the source range',()=>{
  const spreads=Array.from({length:3},()=>({width:792,height:612}));
  const plan=makeLayout({...config,sourceSplit:'booklet-print',range:'1,3,6'},spreads);
  assert.deepEqual(plan.sides,[[5,0,null,null],[2,null,null,null]]);
  assert.equal(plan.blank,5);
});
test('split grid trimming and readability use the selected half of a spread',()=>{
  const spread={width:792,height:612,halfBounds:[{x:40,y:80,width:250,height:300},null],textSamples:[{x:70,size:12,count:10}]};
  const plan=makeLayout({...config,sourceSplit:'left-right',trimMargins:true,trimPadding:0},[spread]);
  assert.deepEqual(plan.placements[0].slice(0,2).map(p=>p.crop),[{x:40,y:80,width:250,height:300},{x:396,y:0,width:396,height:612}]);
  assert.equal(plan.trimmed,1);
  assert.deepEqual(checkReadability(plan.placements,[spread]).unknown,[2]);
});
test('alignment and independent gaps place scaled pages correctly',()=>{const plan=makeLayout({...config,rowGap:36,pageScale:50,alignX:'right',alignY:'bottom',rotate:false},pages),p=plan.placements[0][0];assert.equal(p.x+p.width,18+plan.cellWidth);assert.equal(p.y+p.height,18+plan.cellHeight);assert.equal(plan.placements[0][2].y+plan.placements[0][2].height,792-18);assert.equal(plan.rowGap,36);});
test('forced rotation and enlargement cap stay within each cell',()=>{const plan=makeLayout({...config,cols:1,rows:1,forceRotate:true,enlarge:false,pageScale:75},[{width:100,height:200}]);assert.equal(plan.placements[0][0].rotate,true);assert.equal(plan.placements[0][0].scale,.75);assert.throws(()=>makeLayout({...config,pageScale:101},pages));});
test('booklet placement ignores grid customization',()=>{const plan=makeLayout({...config,mode:'booklet',rotate:false,flow:'column',reverse:true,pageScale:25,forceRotate:true,alignX:'right',enlarge:false},pages),plain=makeLayout({...config,mode:'booklet',rotate:false},pages);assert.deepEqual(plan.placements,plain.placements);});
test('readability measures output point sizes, pages, and unavailable text',()=>{const input=[{textSamples:[{size:12,count:100},{size:20,count:50}]},{textSamples:[]}];const result=checkReadability([[{index:0,scale:.5},{index:1,scale:1}]],input,8);assert.equal(result.smallest,6);assert.deepEqual(result.affected,[1]);assert.deepEqual(result.unknown,[2]);assert.match(result.warnings[0],/67%/);assert.equal(checkReadability([[{index:0,scale:1}]],input,8).warnings.length,0);assert.equal(checkReadability([[null]],input).smallest,null);});
