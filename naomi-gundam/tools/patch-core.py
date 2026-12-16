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
open(out_path,'w').write(s)
print('patched',len(s))
