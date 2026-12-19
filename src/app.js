import './style.css';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {papers,makeLayout,foldedModes} from './layout.js';
import {loadPdf,sheetCanvas,exportPdf} from './pdf.js';
import {checkReadability} from './readability.js';
import {addCover} from './cover.js';

const $=id=>document.getElementById(id);
let source=null,outputSource=null,cover=null,layout=null,current=0,busy=false,previewVersion=0,loadingVersion=0;
const status=(text,error=false)=>{$('status').textContent=text;$('status').classList.toggle('error',error);};
function config(){
  const paper=$('paper').value,unit=$('units').value==='mm'?72/25.4:72,mode=$('mode').value;
  let [width,height]=paper==='custom'?[Number($('width').value)*72,Number($('height').value)*72]:papers[paper]??[];
  const landscape=mode==='spread'||$('orientation').value==='landscape';
  if(landscape&&width<height||!landscape&&width>height)[width,height]=[height,width];
  const threshold=Number($('min-text').value);
  if(!Number.isFinite(threshold)||threshold<4||threshold>24)throw new Error('Choose a text warning limit between 4 and 24 pt.');
  return {width,height,mode,range:$('range').value,threshold,sourceSplit:$('source-split').value,matchSource:paper==='source',coverOrder:$('cover-order').value,pageNumbers:mode==='spread'&&$('page-numbers').checked,
    cols:Number($('cols').value),rows:Number($('rows').value),margin:Number($('margin').value)*unit,gap:Number($('gap').value)*unit,rowGap:Number($('row-gap').value)*unit,
    guides:$('guides').checked,columnCuts:$('column-cuts').checked,rowCuts:$('row-cuts').checked,foldTicks:$('fold-ticks').checked,foldLine:$('fold-line').checked,
    stapleMarks:$('staple-marks').checked,stapleSide:$('staple-side').value,edgeToEdge:$('edge-to-edge').checked,passportActualSize:$('passport-actual-size').checked,
    rotate:$('rotate').checked,flow:$('flow').value,reverse:$('reverse').checked,alignX:$('align-x').value,alignY:$('align-y').value,
    pageScale:Number($('page-scale').value),enlarge:$('enlarge').checked,forceRotate:$('rotation').value==='clockwise',
    trimMargins:$('trim-margins').checked,consistentTrim:$('consistent-trim').checked,trimPadding:Number($('trim-padding').value)*unit};
}
function issue(text,error=false){const p=document.createElement('p');p.textContent=text;if(error)p.className='error';$('issues').append(p);}
function update(){
  const mode=$('mode').value,passport=mode==='passport',spread=mode==='spread';
  const sourceSplit=$('source-split').value,split=mode==='grid'&&sourceSplit!=='none';
  const splitBooklet=split&&sourceSplit==='booklet-print',booklet=splitBooklet||foldedModes.includes(mode);
  $('source-split-field').hidden=mode!=='grid';
  $('source-split-help').textContent={
    'booklet':'Upload one booklet with two pages per side, with the outer sheet first and each front followed by its back. For eight booklet pages, the file begins 8 | 1, then 2 | 7.',
    'booklet-print':'Split reading-order spreads into foldable pairs. The outside face puts the last half on the left and the first half on the right.',
  }[sourceSplit]??'Use this when each uploaded page already contains two pages side by side. The split goes through the center.';
  $('custom-paper').hidden=$('paper').value!=='custom';
  $('booklet-help').hidden=!booklet||spread;
  $('source-paper').hidden=!spread;
  for(const id of ['rows-field','orientation-field','spacing-fields','source-margin-options','tile-options','trim-marks-field'])$(id).hidden=spread;
  $('cols-field').hidden=spread||splitBooklet;
  $('cols').disabled=booklet&&!passport;$('rows').disabled=passport;
  $('spread-options').hidden=!spread;
  const hasSpreadCovers=$('cover-order').value!=='sequential';
  $('range-label').textContent=spread?'Source spreads':split?'Split pages':'Source pages';
  $('range-help').textContent=spread?`Use the uploaded file’s page numbers. ${hasSpreadCovers?'The first selected spread supplies the covers.':'Each selected spread contributes two pages, left half first.'}`:split?`Use ${sourceSplit==='booklet'?'restored reading-order':'split'} page numbers. Leave empty to include every half.`:'Ranges stay in the order you enter. Leave empty to include every page.';
  $('page-numbers-label').textContent=hasSpreadCovers?'Number interior pages in reading order':'Number pages in reading order';
  $('source-label').textContent=spread?'source spreads':split?'split pages':'source pages';
  $('column-cuts-field').hidden=mode==='booklet'||spread||splitBooklet||Number($('cols').value)<2;
  $('row-cuts-field').hidden=passport||spread||Number($('rows').value)<2;
  $('trim-marks-label').textContent=booklet?'Trim outlines around each foldable pair':'Trim outlines around each page';
  $('fold-ticks-field').hidden=$('fold-line-field').hidden=!booklet;
  $('fold-line-label').textContent=passport?'Horizontal fold line between the two pages':'Vertical fold line between the two pages';
  const edgeToEdge=$('edge-to-edge').checked;
  for(const id of ['gap','row-gap','align-y'])$(id).disabled=edgeToEdge;
  $('align-x').disabled=edgeToEdge||splitBooklet;
  $('flow').disabled=$('reverse').disabled=splitBooklet;
  $('grid-options').hidden=mode!=='grid';$('passport-options').hidden=!passport;
  $('booklet-help').textContent=passport?'Two rows form landscape inner pages. Pages retain their source orientation on both sides; Passport does not rotate or invert them. Bind or staple on the horizontal seam between the two pages. Nest the sheets in order; with multiple columns, cut columns apart first. Duplex: flip on the short edge for portrait sheets (long edge for landscape sheets). The portrait cover is a separate sheet; trim and bind it separately.':'Two columns in booklet order. Use one row to fold each sheet as printed. With multiple rows, cut the rows apart before folding and nesting. For duplex printing, flip on the long edge on portrait paper or the short edge on landscape paper.';
  $('staple-side-field').hidden=booklet||!$('staple-marks').checked;$('staple-help').hidden=!$('staple-marks').checked;
  $('staple-help').textContent=passport?'Two small crosses mark the horizontal fold seam of each column, one-third and two-thirds across.':booklet?'Two small crosses mark staple positions along the inside fold seam of each row, one-third and two-thirds down. Marks print on both sides of the sheet.':'Two small crosses mark staple positions, one-third and two-thirds down each page, 0.125 in inside the selected edge. Marks are printed; check their placement over your content.';
  $('rotate').disabled=mode!=='grid'||$('rotation').value==='clockwise';
  $('layout-tag').textContent=spread?'Two-column booklet':passport?'Passport':booklet?'Fold & bind':`${$('cols').value} × ${$('rows').value}`;
  $('issues').replaceChildren();layout=null;$('margin-check').textContent='Source margins will be checked when a document is loaded.';$('text-check').textContent='Text size will be checked when a document is loaded.';
  try {
    const c=config();
    $('trim-padding').disabled=$('consistent-trim').disabled=!c.trimMargins;
    if(source){
      const unit=$('units').value==='mm'?72/25.4:72;
      const body=makeLayout(c,source.pages);
      ({layout,source:outputSource}=addCover(body,source,cover,$('cover-blank-back').checked,{
        orientation:$('cover-orientation').value,margin:Number($('cover-margin').value)*unit,bleed:Number($('cover-bleed').value)*unit,
      }));
      $('margin-check').textContent=c.trimMargins?`${layout.trimmed} of ${new Set(layout.indices).size} selected pages trimmed · ${Math.round(layout.removed*100)}% average source area removed.`:'Original source margins retained. Detection is available when trimming is enabled.';
      current=Math.min(current,layout.sides.length-1);
      $('source-count').textContent=layout.indices.length;
      $('sheet-count').textContent=layout.sides.length;
      $('sheet-label').textContent=booklet?`sides · ${layout.sides.length/2} sheets`:'output pages';
      $('utilization').textContent=`${Math.round(layout.coverage*100)}%`;
      const readability=checkReadability(body.placements,source.pages,c.threshold);
      $('text-check').textContent=readability.smallest===null?'No measurable text detected. Manual print-size review needed.':`Estimated smallest text: ${readability.smallest.toFixed(1)} pt · ${readability.affected.length?'below warning limit':'no detected text below warning limit'}${readability.unknown.length?' · some pages could not be checked':''}`;
      for(const text of [...(source.warnings||[]),...layout.warnings,...readability.warnings])issue(text);
      if(cover){
        const coverReadability=checkReadability(layout.placements.slice(0,layout.coverSides).map(side=>side.map(p=>({...p,index:p.index-source.pages.length}))),cover.pages,c.threshold);
        for(const text of coverReadability.warnings)issue('Cover: '+text);
      }
      if($('format').value==='odt')issue('ODT output contains fixed sheet images at 144 dpi. PDF keeps source PDF text and lines sharp.');
      renderPreview();
    }
  }
  catch(error){issue(error.message,true);++previewVersion;$('preview-canvas').style.display='none';$('empty-preview').hidden=false;$('sheet-position').textContent='Fix layout to preview';$('sheet-count').textContent='—';$('utilization').textContent='—';}
  $('cover-file').disabled=busy;$('remove-cover').disabled=busy;$('cover-blank-back').disabled=busy||booklet;$('file').disabled=busy;$('demo').disabled=busy;
  $('download').disabled=busy||!layout;$('prev').disabled=busy||!layout||current===0;$('next').disabled=busy||!layout||current>=layout.sides.length-1;
}
async function renderPreview(){
  const version=++previewVersion,captured=layout,doc=outputSource,side=current;
  if(!captured)return;
  try{
    const {width,height}=captured.pageSizes?.[side]??captured;
    const canvas=await sheetCanvas(doc,captured,side,Math.min(1.5,1000/Math.max(width,height)));
    if(version!==previewVersion)return;
    const preview=$('preview-canvas');preview.width=canvas.width;preview.height=canvas.height;preview.getContext('2d').drawImage(canvas,0,0);
    preview.style.display='block';$('empty-preview').hidden=true;
    const bodySide=side-(captured.coverSides||0),coverType=captured.sideTypes?.[side],spread=captured.mode==='spread';
    let position=`Output page ${side+1} of ${captured.sides.length}`;
    let caption=`${captured.cols} columns × ${captured.rows} rows · ${captured.trimmed?'source margins trimmed':'original source margins'}`;
    if(coverType?.startsWith('cover')){
      const label={'cover-front':'Cover · front','cover-back':'Cover · reverse','cover-blank':'Cover · blank reverse'}[coverType];
      position=`${label} · output ${side+1} of ${captured.sides.length}`;
      caption=`cover · trim to ${(captured.coverTrim.width/72).toFixed(2)} × ${(captured.coverTrim.height/72).toFixed(2)} in`;
    }else if(foldedModes.includes(captured.mode)){
      let labels=captured.sides[side].map(x=>x===null?'blank':x+1);
      if(spread)labels=captured.placements[side].map(p=>p?.label??'blank');
      if(captured.split)labels=captured.placements[side].map(p=>p?`${p.index+1}${p.half===0?'a':'b'}`:'blank');
      position=`Sheet ${Math.floor(bodySide/2)+1} · ${bodySide%2?'back':'front'} · ${labels.join(' | ')}`;
      if(spread)caption='original spread halves · center fold';
    }
    $('sheet-position').textContent=position;
    $('preview-caption').textContent=`${(width/72).toFixed(2)} × ${(height/72).toFixed(2)} in · ${caption}`;
  }catch(error){if(version===previewVersion)status(`Preview failed: ${error.message}`,true);}
}
async function openFile(file){if(!file||busy)return;const ext=file.name.split('.').pop().toLowerCase();if(!['pdf','odt'].includes(ext)){status('Choose a .pdf or .odt file.',true);return;}if(file.size>50*1024*1024){status('This file exceeds the 50 MB limit. Try a smaller document.',true);return;}busy=true;source=null;layout=null;current=0;++previewVersion;const version=++loadingVersion;update();$('file').disabled=true;$('demo').disabled=true;$('preview-canvas').style.display='none';$('empty-preview').hidden=false;status('Opening your document…');try{const bytes=await file.arrayBuffer();const next=ext==='pdf'?await loadPdf(bytes,status):await (await import('./odt.js')).loadOdt(bytes,status);if(version!==loadingVersion)return;source=next;source.name=file.name;$('filename').textContent=file.name;$('fileinfo').textContent=`${source.pages.length} pages · ${(file.size/1024/1024).toFixed(2)} MB · ${ext.toUpperCase()}`;$('range').value='';status('Your document is ready. Choose a layout and review the sheets.');}catch(error){status(`Could not open document: ${error.message||'The file may be damaged or password protected.'}`,true);$('filename').textContent='Choose another PDF or OpenDocument Text file';$('fileinfo').textContent='The previous file could not be opened.';$('source-count').textContent='—';$('sheet-count').textContent='—';$('utilization').textContent='—';$('sheet-position').textContent='No document loaded';}finally{busy=false;$('file').disabled=false;$('demo').disabled=false;update();}}
async function openCover(file){
  if(!file||busy)return;
  const ext=file.name.split('.').pop().toLowerCase();
  if(!['pdf','odt','png','jpg','jpeg','webp'].includes(ext)){status('Choose a PDF, ODT, PNG, JPEG, or WebP cover.',true);return;}
  if(file.size>50*1024*1024){status('The cover exceeds the 50 MB limit.',true);return;}
  busy=true;update();status('Opening your cover…');
  try {
    let next;
    if(['pdf','odt'].includes(ext)){const bytes=await file.arrayBuffer();next=ext==='pdf'?await loadPdf(bytes,status,2):await (await import('./odt.js')).loadOdt(bytes,status);}
    else {const image=await createImageBitmap(file);try{if(image.width*image.height>40000000)throw new Error('Cover images are limited to 40 megapixels.');const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);next={kind:'image',pages:[{width:image.width*.75,height:image.height*.75,canvas,textSamples:[]}],warnings:[]};}finally{image.close();}}
    if(next.pages.length<1||next.pages.length>2)throw new Error('Choose a one- or two-page cover document.');
    next.name=file.name;cover=next;current=0;$('cover-info').textContent=`${file.name} · ${next.pages.length} cover ${next.pages.length===1?'side':'sides'}`;$('remove-cover').hidden=false;status('Cover is ready. Review the cover and trim marks.');
  }catch(error){status(`Could not load cover: ${error.message}`,true);$('cover-file').value='';}
  finally{busy=false;update();}
}
$('cover-file').addEventListener('change',event=>openCover(event.target.files[0]));
for(const id of ['cover-margin','cover-bleed','cover-orientation'])$(id).addEventListener('input',update);
$('cover-blank-back').addEventListener('change',()=>{current=0;update();});
$('remove-cover').addEventListener('click',()=>{cover=null;$('cover-file').value='';$('cover-info').textContent='No cover selected. Upload a one- or two-page PDF/ODT, or a PNG/JPEG/WebP image.';$('remove-cover').hidden=true;current=0;update();status('Cover removed.');});
$('file').addEventListener('change',event=>openFile(event.target.files[0]));
for(const name of ['dragenter','dragover'])$('dropzone').addEventListener(name,event=>{event.preventDefault();$('dropzone').classList.add('dragging');});
for(const name of ['dragleave','drop'])$('dropzone').addEventListener(name,event=>{event.preventDefault();$('dropzone').classList.remove('dragging');if(name==='drop')openFile(event.dataTransfer.files[0]);});
$('layout').addEventListener('submit',event=>event.preventDefault());
$('layout').addEventListener('input',event=>{
  if(event.target.id==='mode')return;
  if(event.target.id==='source-split')current=0;
  update();
});$('format').addEventListener('change',update);
let paperBeforeSpreads='letter';
$('mode').addEventListener('change',()=>{
  const mode=$('mode').value;
  if(mode==='spread'){
    paperBeforeSpreads=$('paper').value;
    $('paper').value='source';
  }else{
    if(!$('source-paper').hidden)$('paper').value=paperBeforeSpreads;
    if(mode==='passport'||mode==='booklet'){
      $('cols').value=mode==='passport'?1:2;$('rows').value=2;$('orientation').value='portrait';$('rotate').checked=false;
      if(mode==='passport')$('cover-orientation').value='portrait';
    }
  }
  current=0;update();
});
$('units').addEventListener('change',()=>{const factor=$('units').value==='mm'?25.4:1/25.4;for(const id of ['margin','gap','row-gap','trim-padding','cover-margin','cover-bleed'])$(id).value=(Number($(id).value)*factor).toFixed($('units').value==='mm'?2:4);update();});
for(const button of document.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>{const type=button.dataset.preset;$('paper').value=type==='tabloid'?'tabloid':'letter';$('mode').value=['booklet','passport'].includes(type)?type:'grid';$('cols').value=type==='passport'?1:type==='tabloid'?3:2;if(type==='passport')$('cover-orientation').value='portrait';$('rows').value=2;$('orientation').value=type==='tabloid'?'landscape':'portrait';$('rotate').checked=!['booklet','passport'].includes(type);current=0;update();});
$('prev').addEventListener('click',()=>{current--;update();});$('next').addEventListener('click',()=>{current++;update();});
$('download').addEventListener('click',async()=>{if(!layout||busy)return;const captured=layout,doc=outputSource,format=$('format').value;busy=true;update();try{const blob=format==='pdf'?await exportPdf(doc,captured,status):await (await import('./odt.js')).exportOdt(doc,captured,status);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${doc.name.replace(/\.[^.]+$/,'')}-${foldedModes.includes(captured.mode)?captured.mode:`${captured.cols}x${captured.rows}`}.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status(`Downloaded ${captured.sides.length} arranged ${format.toUpperCase()} pages.`);}catch(error){status(`Export failed: ${error.message}`,true);}finally{busy=false;update();}});
$('demo').addEventListener('click',async()=>{const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.TimesRoman);for(let i=1;i<=8;i++){const page=doc.addPage([396,612]);page.drawRectangle({x:24,y:24,width:348,height:564,borderWidth:1,borderColor:rgb(.5,.4,.3)});page.drawText('A SMALL COLLECTION',{x:50,y:530,size:12,font,color:rgb(.4,.3,.5)});page.drawText(['The beginning','A quiet morning','Along the way','A place to pause','Things gathered','A little wonder','Coming home','The last page'][i-1],{x:50,y:460,size:28,font});page.drawText(String(i).padStart(2,'0'),{x:160,y:260,size:70,font,color:rgb(.4,.3,.5)});page.drawText('Made for paper. Arranged by you.',{x:50,y:80,size:15,font});}await openFile(new File([await doc.save()],'a-small-collection.pdf',{type:'application/pdf'}));});
let savedTheme;try{savedTheme=localStorage.getItem('print-binder-theme');}catch{}document.documentElement.dataset.theme=savedTheme||'light';function themeLabel(){$('theme').setAttribute('aria-label',`Switch to ${document.documentElement.dataset.theme==='light'?'dark':'light'} theme`);}themeLabel();$('theme').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=theme;try{localStorage.setItem('print-binder-theme',theme);}catch{}themeLabel();update();});update();


