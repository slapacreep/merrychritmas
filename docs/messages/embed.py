# keep.txt, inv.txt, local.txt -> the page's MSG and INV_MSG tables (run again after any change to those files)
import json,re
P='/home/claude/seven-reasons/index.html'; D='/home/claude/msgs/'
rd=lambda f:[l.split('|') for l in open(D+f,encoding='utf8').read().strip().split('\n')]
def table(f):
    d={}
    for k,s,t in rd(f): d.setdefault(k,[0,0])[0 if s=='c' else 1]=[x.strip() for x in t.split(';')]
    return d
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
s=open(P,encoding='utf8').read()
def block(name,val):
    global s
    r=re.compile(r'^  var '+name+r' = \{.*\};$',re.M); assert len(r.findall(s))==1,name; s=r.sub(lambda m:'  var '+name+' = '+j(val)+';',s)
block('MSG',table('keep.txt')); block('INV_MSG',table('inv.txt'))
for k,t in rd('local.txt'):
    r=re.compile(r"^(    "+k+r": \{ name: .*?rem: )\[[^\]]*\]",re.M); assert len(r.findall(s))==1,k; s=r.sub(lambda m:m.group(1)+j([x.strip() for x in t.split(';')]),s)
open(P,'w',encoding='utf8').write(s); print('messages in')
