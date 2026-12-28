'use strict';
const $=id=>document.getElementById(id);
let data,choices=[],serial=0,warning='';
const popup=location.protocol.endsWith('-extension:');
if(popup){document.body.classList.add('popup');$('read').hidden=false}
function msg(t,error=false){$('status').textContent=t;$('status').classList.toggle('error',error)}
function reset(wipe=true){
 serial++;data=null;choices=[];warning='';
 if(wipe)$('source').value='';
 $('grid').replaceChildren();$('list').replaceChildren();$('list').hidden=true;
 $('count').textContent='';$('save').disabled=true;$('fillbox').hidden=true;$('fill').checked=false;
 $('origin').textContent='等待读入';$('size').textContent='数据预览';
 msg('粘贴后请核对行列和分隔符。所有内容将按文本保存。')
}
function show(obj,label){
 const w=Book.validate(obj.rows);data=obj;
 const {rows,merges}=obj, fill=$('fill').checked;
 $('origin').textContent=label;$('fillbox').hidden=!merges.length;
 $('size').textContent=rows.length+' 行 × '+w+' 列';
 const values=rows.slice(0,40).map(r=>r.slice()),spans=new Map(),hide=new Set();
 for(const [y,x,h,b] of merges){
 if(y>=40)continue;
 if(!fill)spans.set(y*w+x,[Math.min(40-y,h),b]);
 for(let i=y;i<Math.min(40,y+h);i++)for(let j=x;j<x+b;j++){
 if(fill)values[i][j]=rows[y][x];else if(i!==y||j!==x)hide.add(i*w+j)
 }}
 const table=document.createElement('table');
 const head=table.insertRow();
 function th(tr,t){let el=document.createElement('th');el.textContent=t;tr.append(el)}
 th(head,'#');for(let j=0;j<w;j++)th(head,Book.col(j));
 values.forEach((row,i)=>{
 const tr=table.insertRow();th(tr,i+1);
 for(let j=0;j<w;j++){
 const k=i*w+j;if(hide.has(k))continue;
 const td=tr.insertCell(),v=row[j]||'';
 if(spans.has(k))[td.rowSpan,td.colSpan]=spans.get(k);
 td.textContent=v.length>160?v.slice(0,160)+'…':v;
 if(Book.risk(v))td.className='hot';
 }});
 $('grid').replaceChildren(table);$('grid').scrollTop=0;$('grid').scrollLeft=0;
 let n=0;for(const r of rows)for(const v of r)if(Book.risk(v))n++;
 $('count').textContent=n?'原表 '+n+' 格易变形':'全部按文本保存';
 $('save').disabled=false;
 msg(warning+(rows.length>40?'预览前 40 行，完整导出。':'')+(n?'浅黄标出易被转成数字、日期或公式的原值。':'')+' 请核对后导出，长内容可能折叠显示。')
}
function parse(label='粘贴内容'){
 reset(false);let text=$('source').value;
 if(text)try{show(Book.parse(text,$('sep').value==='tab'?'\t':$('sep').value),label)}catch(e){msg(e.message,true)}
}
$('source').oninput=()=>parse();
$('sep').onchange=()=>{if($('source').value)parse()};
$('clear').onclick=()=>{reset();$('sep').value='';$('source').focus()};
$('file').onclick=()=>$('pick').click();
$('pick').onchange=async()=>{
 const file=$('pick').files[0];$('pick').value='';if(!file)return;
 reset();const id=serial;if(file.size>10000000)return msg('文件超过 10 MB，请分批处理',true);
 try{
 const t=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 if(serial!==id)return;
 $('sep').value=/\.tsv$/i.test(file.name)?'tab':'';$('source').value=t;parse('本地文件');
 }catch{if(serial===id)msg('请另存为 UTF-8 编码的 CSV 或 TSV 后重试',true)}
};
$('read').onclick=async()=>{
 reset();const id=serial;msg('正在读取当前页面中的表格…');
 try{
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 if(id!==serial)return;
 const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readTables});
 if(serial!==id)return;
 const {found,skipped}=entry.result;
 if(!found.length)return msg(skipped?'表格过大或结构异常，请复制部分行后粘贴':'没有找到可读取的 HTML 表格。可复制页面上的表格后粘贴。',true);
 choices=found;
 warning=(skipped?'部分表格因大小或结构限制未读取。':'')+'仅含本页已加载的表格，不含翻页数据。';
 choices.forEach((o,i)=>$('list').add(new Option('表 '+(i+1)+' · '+o.rows.length+' 行',i)));
 $('list').hidden=choices.length<2;show(choices[0],'本页表格');
 }catch{if(id===serial){reset();msg('无法读取该页，请在普通网页使用，或直接粘贴表格。',true)}}
};
$('list').onchange=()=>{try{$('fill').checked=false;show(choices[$('list').selectedIndex],'本页表格')}catch(e){reset();msg(e.message,true)}};
$('fill').onchange=()=>{if(data)show(data,$('origin').textContent)};
$('demo').onclick=()=>{
 reset();$('sep').value='';
 show({rows:[['仓库','货号','物流编号','规格','数量'],['华东','000817','202612280000000018','雾白','18'],['','000912','202612280000000019','深灰','26'],['华南','03-04','102000000000000007','浅棕','10'],['华北','12E8','102000000000000008','海蓝','32']],merges:[[1,0,2,1]]},'示例数据')
};
$('save').onclick=()=>{
 if(!data)return;
 try{
 const url=URL.createObjectURL(Book.write(data,$('fill').checked)),a=document.createElement('a');
 a.href=url;a.download='IDSheet-'+new Date().toISOString().slice(0,10)+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 msg('已请求下载 '+data.rows.length+' 行，请查看浏览器下载记录。')
 }catch{msg('无法生成，请分批尝试。',true)}
};
if(!popup)$('demo').click();
