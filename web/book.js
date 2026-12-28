'use strict';
const Book=(()=>{
const enc=new TextEncoder(),fail=msg=>{throw Error(msg)};
function validate(a){
 const w=Math.max(...a.map(r=>r.length));
 if(!a.length||!a.some(r=>r.some(s=>s.trim())))fail('没有可导出的数据');
 if(w>200||a.length>10000||a.length*w>100000)fail('单表上限为 1 万行、200 列、10 万格，请拆分后再试');
 let n=0;
 for(const row of a)for(const t of row){
 if(t.length>32767||/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(t))fail('有超长单元格或不可显示字符，请先处理');
 if((n+=t.length)>3000000)fail('文字量超过 300 万字符，请拆分');}
 return w;
}
function parse(raw,sep){
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(raw.length>3200000)fail('文件过大，请分批处理');
 if(!sep)sep=raw.split('\n',1)[0].includes('\t')?'\t':',';
 const rows=[];let buf='',row=[],quoted=false,closed=false;
 for(let i=0;i<raw.length;i++){
 const k=raw[i];
 if(quoted){if(k==='"'){if(raw[i+1]==='"'){buf+='"';i++}else{quoted=false;closed=true}}else buf+=k;continue}
 if(k===sep||k==='\n'){row.push(buf);buf='';closed=false;
 if(row.length>200||rows.length>=10000)fail('行列超限，请拆分');
 if(k==='\n'){rows.push(row);row=[]}continue}
 if(closed)fail('引号后的分隔符不匹配，请检查格式');
 if(!buf&&k==='"'){quoted=true;continue}buf+=k;
 }
 if(quoted)fail('引号未闭合，请检查原始数据');
 if(row.length||buf||closed){row.push(buf);rows.push(row)}
 validate(rows);return {rows,merges:[]};
}
function col(i){let s='';for(++i;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
function risk(v){return /^\s*(?:0\d|[+-]?\d{16,}|[=+@-]|\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?$|\d+e[+-]?\d+$)/i.test(v)}
function xml(t){return t.replace(/_x([a-f0-9]{4})_/gi,'_x005F_x$1_').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r/g,'&#13;')}
const crcTable=Array.from({length:256},(_,i)=>{for(let n=8;n--; )i=i&1?0xedb88320^(i>>>1):i>>>1;return i});
function zip(files){
 const body=[],directory=[];let offset=0,dirsize=0;
 function fields(...vals){return Uint8Array.from(vals.flatMap(v=>Array.isArray(v)?[v[0],v[0]>>>8,v[0]>>>16,v[0]>>>24]:[v,v>>>8]))}
 for(const [path,str] of Object.entries(files)){
 const name=enc.encode(path),data=enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+str);
 let sum=-1;for(const b of data)sum=(sum>>>8)^crcTable[(sum^b)&255];
 const common=fields(20,0,0,0,33,[~sum],[data.length],[data.length],name.length,0);
 const head=fields([0x04034b50]),start=fields([0x02014b50],20),finish=fields(0,0,0,[0],[offset]);
 body.push(head,common,name,data);directory.push(start,common,finish,name);
 dirsize+=46+name.length;offset+=30+name.length+data.length;
 }
 let count=Object.keys(files).length;
 return new Blob([...body,...directory,fields([0x06054b50],0,0,count,count,[dirsize],[offset],0)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function write({rows,merges},fill){
 const width=validate(rows),a=rows.map(r=>r.slice());
 if(fill)for(const [y,x,h,w] of merges)for(let i=0;i<h;i++)for(let j=0;j<w;j++)a[y+i][x+j]=a[y][x];
 const pkg='http://schemas.openxmlformats.org/package/2006/',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main',mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const cols=Array.from({length:width},(_,i)=>{
 let size=12;for(const r of a)size=Math.max(size,Math.min(55,(r[i]||'').slice(0,55).replace(/[^\x00-\x7F]/g,'xx').length+4));
 return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+size+'" customWidth="1"/>'}).join('');
 const sheet=a.map((r,y)=>'<row r="'+(y+1)+'">'+r.map((t,x)=>'<c r="'+col(x)+(y+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(t)+'</t></is></c>').join('')+'</row>').join('');
 const ranges=fill||!merges.length?'':'<mergeCells count="'+merges.length+'">'+merges.map(([y,x,h,w])=>'<mergeCell ref="'+col(x)+(y+1)+':'+col(x+w-1)+(y+h)+'"/>').join('')+'</mergeCells>';
 const link=(type,target)=>'<Relationships xmlns="'+pkg+'relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
 return zip({'[Content_Types].xml':'<Types xmlns="'+pkg+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><sheets><sheet name="IDSheet" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ss+'"><cols>'+cols+'</cols><sheetData>'+sheet+'</sheetData>'+ranges+'</worksheet>'});
}
return {validate,parse,risk,col,write};
})();
if(typeof module!=='undefined')module.exports=Book;
