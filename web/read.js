'use strict';
// Runs in the isolated world only after pressing the read button.
function readTables(){
 const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
 const found=[],all=document.getElementsByTagName('table');
 let skipped=0,chars=0,cells=0;
 for(const table of all){
 if(!visible(table)||table.querySelector('table'))continue;
 if(found.length>=15||table.rows.length>10000){skipped++;continue}
 const lines=Array.from(table.rows).filter(visible);
 if(!lines.length)continue;
 const rows=lines.map(()=>[]),merges=[];let max=0;
 try{
 for(let i=0;i<lines.length;i++){
 let x=0;
 for(const cell of lines[i].cells){
 if(!visible(cell))continue;
 while(rows[i][x]!==undefined)x++;
 let span=cell.rowSpan||10000,h=1;
 while(h<span&&i+h<lines.length&&lines[i+h].parentNode===lines[i].parentNode)h++;
 const w=cell.colSpan;
 max=Math.max(max,x+w);
 if(max>200||max*lines.length>100000||cells+h*w>200000)throw Error();
 const value=cell.innerText.replace(/\r\n?/g,'\n');
 if(value.length>32767||chars+value.length>3000000)throw Error();
 chars+=value.length;cells+=h*w;
 for(let y=i;y<i+h;y++)for(let k=x;k<x+w;k++){
 if(rows[y][k]!==undefined)throw Error();
 rows[y][k]='';
 }
 rows[i][x]=value;
 if(w>1||h>1)merges.push([i,x,h,w]);x+=w
 }}
 for(const row of rows)for(let j=0;j<max;j++)row[j]??='';
 if(max&&rows.some(r=>r.some(t=>t.trim())))found.push({rows,merges});
 }catch{skipped++}
 }
 return {found,skipped}
}
if(typeof module!=='undefined')module.exports=readTables;
