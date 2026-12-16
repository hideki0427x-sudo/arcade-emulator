import re,sys
src_path,impl_path,out_path=sys.argv[1:4]
s=open(src_path).read(); impl=open(impl_path).read()
names=['chdstream_close','chdstream_get_size','chdstream_getc','chdstream_gets','chdstream_open','chdstream_read','chdstream_rewind','chdstream_seek','chdstream_tell','zip_close','zip_fclose','zip_fopen','zip_fopen_index','zip_fread','zip_get_num_entries','zip_open_from_source','zip_source_buffer_create','zip_source_filep_create','zip_source_free','zip_stat','zip_stat_index']
# insert impl before first stub, then delete all stub definitions
first=min(s.find('function _%s(){abort'%n) for n in names)
s=s[:first]+impl+'\n'+s[first:]
for n in names:
    pat=r'function _%s\(\)\{abort\("missing function: %s"\)\}_%s\.stub=true;'%(n,n,n)
    s2=re.sub(pat,'',s,count=1)
    assert s2!=s, n
    s=s2
# v32: C abort() non-fatal (YUV ta_ctx verify crash on device)
old_abort='var __abort_js=()=>abort("");'
new_abort=('var __abort_js=()=>{try{var st=globalThis.__naomiIoStats;'
 'if(st){st.abortSwallowed=(st.abortSwallowed||0)+1;'
 'if(st.abortSwallowed===1||st.abortSwallowed%600===0)'
 'console.error("[naomi] abort() swallowed (non-fatal) count="+st.abortSwallowed);}'
 'else console.error("[naomi] abort() swallowed (non-fatal)");}catch(e){}};')
assert s.count(old_abort)==1
s=s.replace(old_abort,new_abort)
open(out_path,'w').write(s)
print('patched',len(s))
