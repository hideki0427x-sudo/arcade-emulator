// __NAOMI_JS_LIBZIP_CHDSTREAM__ injected implementations for missing
// libzip/chdstream symbols (core was linked without them; the stock
// stubs abort). libzip is implemented over MEMFS bytes with a JS
// inflate; chdstream is a raw-file stream (Flycast's own CHD reader
// does not use chdstream -- verified headless -- so this only keeps
// optional frontend paths from aborting).
var __nzReg=new Map();
// v23 diagnostics: count GD-ROM/CHD reads. Flycast's own CHD reader
// reads the .chd through MEMFS (FS.read), not chdstream, so wrap
// FS.read and count reads whose stream path ends in .chd. Page polls
// globalThis.__naomiIoStats every 5s and logs deltas ([diag] lines).
var __nzStats={zipFread:0,zipBytes:0,chdstreamRead:0,chdstreamBytes:0,fsChdRead:0,fsChdBytes:0,fsChdLastPos:0,fsRead:0};
try{globalThis.__naomiIoStats=__nzStats;}catch(e){}
try{
 if(typeof FS!=="undefined"&&FS.read&&!FS.read.__naomiDiag){
  var __nzFsRead=FS.read;
  FS.read=function(stream,buffer,offset,length,position){
   var n=__nzFsRead.apply(this,arguments);
   try{
    __nzStats.fsRead++;
    var path=stream&&(stream.path||(stream.node&&FS.getPath(stream.node)));
    if(path&&/\.chd$/i.test(path)){__nzStats.fsChdRead++;__nzStats.fsChdBytes+=n>0?n:0;__nzStats.fsChdLastPos=position;}
   }catch(e){}
   return n;
  };
  FS.read.__naomiDiag=true;
 }
}catch(e){}
function __nzHandle(obj){var p=_malloc(16);HEAP32[p>>2]=0x4e5a4950;__nzReg.set(p,obj);return p;}
function __nzGet(p){return __nzReg.get(p);}
function __nzFree(p){__nzReg.delete(p);try{_free(p);}catch(e){}}
function __nzInflate(data,outLen){
 var pos=0,bitbuf=0,bitcnt=0;
 function bits(n){while(bitcnt<n){bitbuf|=data[pos++]<<bitcnt;bitcnt+=8;}var v=n?bitbuf&((1<<n)-1):0;bitbuf>>>=n;bitcnt-=n;return v;}
 function huff(lengths){
  var max=0,i;for(i=0;i<lengths.length;i++)if(lengths[i]>max)max=lengths[i];
  var bl=new Array(max+1).fill(0);for(i=0;i<lengths.length;i++)if(lengths[i])bl[lengths[i]]++;
  var code=0,next=new Array(max+1).fill(0);
  for(var b=1;b<=max;b++){code=(code+bl[b-1])<<1;next[b]=code;}
  var map={};for(i=0;i<lengths.length;i++)if(lengths[i])map[lengths[i]+':'+(next[lengths[i]]++)]=i;
  return function(){var c=0;for(var l=1;l<=max;l++){c=(c<<1)|bits(1);var v=map[l+':'+c];if(v!==undefined)return v;}throw new Error('inflate: bad code');};
 }
 var out=new Uint8Array(outLen),op=0;
 var lenBase=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
 var lenExtra=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 var distBase=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
 var distExtra=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 for(;;){
  var bfinal=bits(1),btype=bits(2);
  if(btype===0){
   bitbuf=0;bitcnt=0;var len=data[pos]|(data[pos+1]<<8);pos+=4;
   out.set(data.subarray(pos,pos+len),op);op+=len;pos+=len;
  }else{
   var litLen,distLen,i;
   if(btype===1){litLen=[];for(i=0;i<288;i++)litLen.push(i<144?8:i<256?9:i<280?7:8);distLen=new Array(32).fill(5);}
   else if(btype===2){
    var hlit=bits(5)+257,hdist=bits(5)+1,hclen=bits(4)+4;
    var order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    var cl=new Array(19).fill(0);for(i=0;i<hclen;i++)cl[order[i]]=bits(3);
    var clDec=huff(cl),lens=[];
    while(lens.length<hlit+hdist){var s=clDec();
     if(s<16)lens.push(s);
     else if(s===16){var r=3+bits(2),p=lens[lens.length-1];while(r-->0)lens.push(p);}
     else if(s===17){var r2=3+bits(3);while(r2-->0)lens.push(0);}
     else{var r3=11+bits(7);while(r3-->0)lens.push(0);}}
    litLen=lens.slice(0,hlit);distLen=lens.slice(hlit);
   }else throw new Error('inflate: bad btype '+btype);
   var litDec=huff(litLen),distDec=huff(distLen);
   for(;;){var sym=litDec();
    if(sym<256)out[op++]=sym;
    else if(sym===256)break;
    else{var li=sym-257,length=lenBase[li]+bits(lenExtra[li]);
     var ds=distDec(),dist=distBase[ds]+bits(distExtra[ds]);
     for(var k=0;k<length;k++){out[op]=out[op-dist];op++;}}}
  }
  if(bfinal)break;
 }
 return out.subarray(0,op);
}
function __nzParseZip(bytes){
 var dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 var eocd=-1;
 for(var i=bytes.length-22;i>=0&&i>=bytes.length-65557;i--){
  if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}}
 if(eocd<0)throw new Error('zip: EOCD not found');
 var count=dv.getUint16(eocd+10,true);
 var cdOff=dv.getUint32(eocd+16,true);
 var dec=new TextDecoder('utf-8',{fatal:false});
 var entries=[],p=cdOff;
 for(var n=0;n<count&&p+46<=bytes.length;n++){
  if(dv.getUint32(p,true)!==0x02014b50)break;
  var method=dv.getUint16(p+10,true),crc=dv.getUint32(p+16,true);
  var csize=dv.getUint32(p+20,true),usize=dv.getUint32(p+24,true);
  var nlen=dv.getUint16(p+28,true),elen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true);
  var lho=dv.getUint32(p+42,true);
  var name=dec.decode(bytes.subarray(p+46,p+46+nlen));
  entries.push({name:name,method:method,crc:crc,csize:csize,usize:usize,lho:lho,index:n,data:null});
  p+=46+nlen+elen+clen;
 }
 return {kind:'zip',bytes:bytes,entries:entries};
}
function __nzEntryData(z,e){
 if(e.data)return e.data;
 var dv=new DataView(z.bytes.buffer,z.bytes.byteOffset,z.bytes.byteLength);
 var p=e.lho;
 if(dv.getUint32(p,true)!==0x04034b50)throw new Error('zip: bad local header '+e.name);
 var nlen=dv.getUint16(p+26,true),elen=dv.getUint16(p+28,true);
 var off=p+30+nlen+elen;
 var comp=z.bytes.subarray(off,off+e.csize);
 if(e.method===0)e.data=new Uint8Array(comp);
 else if(e.method===8)e.data=__nzInflate(comp,e.usize);
 else throw new Error('zip: method '+e.method+' unsupported ('+e.name+')');
 return e.data;
}
function __nzFillStat(sb,e){
 var dv=new DataView(HEAPU8.buffer);
 dv.setBigUint64(sb,127n,true);              // valid
 var namePtr=e._namePtr;
 if(!namePtr){namePtr=_malloc(e.name.length+1);stringToUTF8(e.name,namePtr,e.name.length+1);e._namePtr=namePtr;}
 dv.setUint32(sb+8,namePtr,true);            // name
 dv.setUint32(sb+12,0,true);
 dv.setBigUint64(sb+16,BigInt(e.index),true);// index
 dv.setBigUint64(sb+24,BigInt(e.usize),true);// size
 dv.setBigUint64(sb+32,BigInt(e.csize),true);// comp_size
 dv.setBigInt64(sb+40,0n,true);              // mtime
 dv.setUint32(sb+48,e.crc>>>0,true);         // crc
 dv.setUint16(sb+52,e.method,true);          // comp_method
 dv.setUint16(sb+54,0,true);                 // encryption_method
 dv.setUint32(sb+56,0,true);                 // flags
}
function _zip_close(zp){var z=__nzGet(zp);if(!z)return -1;__nzFree(zp);return 0;}
function _zip_fclose(fp){var f=__nzGet(fp);if(!f)return -1;__nzFree(fp);return 0;}
function _zip_fopen(zp,namePtr,flags){
 var z=__nzGet(zp);if(!z)return 0;
 var name=UTF8ToString(namePtr);
 var e=z.entries.find(function(x){return x.name===name;});
 if(!e){console.log('[libzip-js] fopen not found: '+name);return 0;}
 try{return __nzHandle({kind:'zipfile',data:__nzEntryData(z,e),pos:0});}
 catch(err){console.log('[libzip-js] fopen failed '+name+': '+err.message);return 0;}
}
function _zip_fopen_index(zp,index,flags){
 var z=__nzGet(zp);if(!z)return 0;
 var e=z.entries[Number(index)];if(!e)return 0;
 try{return __nzHandle({kind:'zipfile',data:__nzEntryData(z,e),pos:0});}
 catch(err){console.log('[libzip-js] fopen_index failed '+e.name+': '+err.message);return 0;}
}
function _zip_fread(fp,buf,nbytes){
 var f=__nzGet(fp);if(!f)return -1n;
 var n=Math.min(Number(nbytes),f.data.length-f.pos);
 if(n>0){HEAPU8.set(f.data.subarray(f.pos,f.pos+n),buf);f.pos+=n;}
 __nzStats.zipFread++;__nzStats.zipBytes+=n>0?n:0;
 return BigInt(n);
}
function _zip_get_num_entries(zp,flags){var z=__nzGet(zp);return z?BigInt(z.entries.length):-1n;}
function _zip_open_from_source(src,flags,err){
 var s=__nzGet(src);if(!s||!s.bytes)return 0;
 try{var z=__nzParseZip(s.bytes);console.log('[libzip-js] opened zip: '+z.entries.length+' entries');return __nzHandle(z);}
 catch(e){console.log('[libzip-js] open failed: '+e.message);return 0;}
}
function _zip_source_buffer_create(data,len,freep,err){
 var bytes=HEAPU8.slice(data,data+Number(len));
 return __nzHandle({kind:'zipsource',bytes:bytes});
}
function _zip_source_filep_create(file,start,len,err){
 try{
  var fd=HEAP32[(file>>2)+15];
  var stream=(FS.streams||{})[fd];
  var path=stream&&(stream.path||(stream.node&&FS.getPath(stream.node)));
  if(!path)throw new Error('cannot resolve FILE* fd='+fd);
  var bytes=FS.readFile(path);
  var s=Number(start)||0;
  if(s>0||Number(len)>=0)bytes=bytes.subarray(s,Number(len)>=0?s+Number(len):undefined);
  console.log('[libzip-js] source_filep '+path+' ('+bytes.length+'B)');
  return __nzHandle({kind:'zipsource',bytes:new Uint8Array(bytes)});
 }catch(e){console.log('[libzip-js] source_filep failed: '+e.message);return 0;}
}
function _zip_source_free(src){if(__nzGet(src))__nzFree(src);}
function _zip_stat(zp,namePtr,flags,sb){
 var z=__nzGet(zp);if(!z)return -1;
 var name=UTF8ToString(namePtr);
 var e=z.entries.find(function(x){return x.name===name;});
 if(!e)return -1;
 __nzFillStat(sb,e);return 0;
}
function _zip_stat_index(zp,index,flags,sb){
 var z=__nzGet(zp);if(!z)return -1;
 var e=z.entries[Number(index)];if(!e)return -1;
 __nzFillStat(sb,e);return 0;
}
function _chdstream_open(pathPtr,mode){
 try{
  var path=UTF8ToString(pathPtr);
  var bytes=FS.readFile(path);
  console.log('[chdstream-js] open '+path+' ('+bytes.length+'B, raw stream)');
  return __nzHandle({kind:'chdstream',bytes:bytes,pos:0,path:path});
 }catch(e){console.log('[chdstream-js] open failed: '+e.message);return 0;}
}
function _chdstream_close(h){if(__nzGet(h))__nzFree(h);}
function _chdstream_get_size(h){var s=__nzGet(h);return s?s.bytes.length:0;}
function _chdstream_getc(h){var s=__nzGet(h);if(!s||s.pos>=s.bytes.length)return -1;return s.bytes[s.pos++];}
function _chdstream_gets(h,buf,len){
 var s=__nzGet(h);if(!s||s.pos>=s.bytes.length||len<=0)return 0;
 var n=0;while(n<len-1&&s.pos<s.bytes.length){var b=s.bytes[s.pos++];HEAPU8[buf+n++]=b;if(b===10)break;}
 HEAPU8[buf+n]=0;return buf;
}
function _chdstream_read(h,buf,len){
 var s=__nzGet(h);if(!s)return 0;
 var n=Math.min(len,s.bytes.length-s.pos);
 if(n>0){HEAPU8.set(s.bytes.subarray(s.pos,s.pos+n),buf);s.pos+=n;}
 __nzStats.chdstreamRead++;__nzStats.chdstreamBytes+=n>0?n:0;
 return n;
}
function _chdstream_rewind(h){var s=__nzGet(h);if(s)s.pos=0;}
function _chdstream_seek(h,offset,whence){
 var s=__nzGet(h);if(!s)return -1n;
 var base=whence===1?s.pos:whence===2?s.bytes.length:0;
 s.pos=Math.max(0,Math.min(s.bytes.length,base+Number(offset)));
 return BigInt(s.pos);
}
function _chdstream_tell(h){var s=__nzGet(h);return s?BigInt(s.pos):-1n;}
