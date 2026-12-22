"""American transcription from the CMU dictionary, used only for words whose `ipa` cell is empty.
Needs `pip install cmudict`. Check the result: the dictionary has some odd entries."""
import re
from functools import lru_cache

V={'AA':'ɑː','AE':'æ','AH':'ə','AO':'ɔː','AW':'aʊ','AY':'aɪ','EH':'e','ER':'ər','EY':'eɪ','IH':'ɪ','IY':'iː','OW':'oʊ','OY':'ɔɪ','UH':'ʊ','UW':'uː'}
C={'B':'b','CH':'tʃ','D':'d','DH':'ð','F':'f','G':'ɡ','HH':'h','JH':'dʒ','K':'k','L':'l','M':'m','N':'n','NG':'ŋ','P':'p','R':'r','S':'s','SH':'ʃ','T':'t','TH':'θ','V':'v','W':'w','Y':'j','Z':'z','ZH':'ʒ'}
ON2={'P R','P L','B R','B L','T R','D R','K R','K L','G R','G L','F R','F L','TH R','S P','S T','S K','S M','S N','S L','S W','T W','K W','SH R','K Y','P Y','B Y','M Y','F Y','HH Y','V Y','S P R','S T R','S K R','S P L','S K W','N Y'}
def ipa(p):
    p=[re.match(r'([A-Z]+)(\d?)',x).groups() for x in p]
    vi=[i for i,(a,s) in enumerate(p) if a in V]
    st={} # onset start for each vowel
    for k,i in enumerate(vi):
        lo=vi[k-1]+1 if k else 0
        s=i
        while s-1>=lo:
            c=' '.join(a for a,_ in p[s-1:i])
            if k==0 or (len(c.split())==1 and c!='NG') or c in ON2: s-=1
            else: break
        # short stressed vowel keeps 's' cluster split like mɪˈsteɪk: fine
        st[i]=s
    o='';mark={}
    if len(vi)>1:
        for i in vi:
            if p[i][1]=='1': mark[st[i]]='ˈ'
            elif p[i][1]=='2' and i<next(j for j in vi if p[j][1]=='1'): mark[st[i]]='ˌ'
    for i,(a,s) in enumerate(p):
        o+=mark.get(i,'')
        if a in V:
            nr=i+1<len(p) and p[i+1][0]=='R'
            if a=='AH' and s in '12': o+='ʌ'
            elif a=='ER' and s in '12': o+='ɜːr'
            elif a=='IY' and s=='0': o+='i'
            elif a=='IH' and nr: o+='ɪ'
            else: o+=V[a]
        else: o+=C[a]
    return o


@lru_cache
def dictionary():
    import cmudict

    return cmudict.dict()


def transcribe(text):
    """Return IPA for a word or phrase, or None if the dictionary does not know it."""
    entries = dictionary()
    parts = []
    for word in re.split(r"[ -]", text.lower()):
        if word not in entries:
            return None
        part = ipa(entries[word][0])
        part = re.sub(r"^ˌ([ɪe][^ˈˌ]{0,2})(?=ˈ)", r"\1", part)  # ˌɪnˈvaɪt -> ɪnˈvaɪt
        parts.append(re.sub(r"ədʒ$", "ɪdʒ", part))
    if len(parts) == 2 and "ˈ" not in parts[1]:
        parts[1] = "ˈ" + parts[1]
    return " ".join(parts)
