"""Generate the two-page outreach CV from the site's current research data.
Run from any directory with: python scripts/generate-cv.py
Requires reportlab; output: public/Baixin_Guo_CV.pdf.
"""
import json
from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, KeepTogether

ROOT = Path(__file__).resolve().parents[1]
p = json.loads((ROOT / 'src/data/research-profile.json').read_text(encoding='utf-8'))
cv = json.loads((ROOT / 'src/data/cv.json').read_text(encoding='utf-8'))
OUT = ROOT / 'public/Baixin_Guo_CV.pdf'
pdfmetrics.registerFont(TTFont('CVSans', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('CVSans-Bold', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
ink = colors.HexColor('#20272d')
muted = colors.HexColor('#56616a')
accent = colors.HexColor('#17665c')
styles = {
 'name': ParagraphStyle('name',fontName='CVSans-Bold',fontSize=23,leading=27,textColor=ink,spaceAfter=6),
 'subtitle': ParagraphStyle('subtitle',fontName='CVSans',fontSize=10,leading=14,textColor=accent,spaceAfter=5),
 'body': ParagraphStyle('body',fontName='CVSans',fontSize=9.2,leading=13,textColor=ink,spaceAfter=3),
 'meta': ParagraphStyle('meta',fontName='CVSans',fontSize=8.5,leading=10.5,textColor=muted,spaceAfter=2),
 'section': ParagraphStyle('section',fontName='CVSans-Bold',fontSize=11,leading=15,textColor=accent,spaceBefore=8,spaceAfter=5),
 'title': ParagraphStyle('title',fontName='CVSans-Bold',fontSize=10,leading=13,textColor=ink,spaceAfter=3),
 'bullet': ParagraphStyle('bullet',fontName='CVSans',fontSize=9,leading=11.8,leftIndent=10,firstLineIndent=-8,textColor=ink,spaceAfter=2),
}
def clean(s):
 return s.replace('×','x').replace('·',' | ').replace('—','-').replace('–','-').replace('’',"'")
def para(s,style='body'):
 return Paragraph(escape(clean(s)),styles[style])
def section(s): story.append(para(s,'section'))
def work(w):
 bits=[para(w['title']+(' | '+w['date'] if w.get('date') else ''),'title')]
 if w.get('context'): bits.append(para(w['context'],'meta'))
 if w.get('status'): bits.append(para(w['status'],'meta'))
 for b in w.get('bullets', []):bits.append(para('- '+b,'bullet'))
 if w.get('url'):
  url=w['url']
  if url.startswith('/'):url='https://gbx-max1220.github.io/maxguo.dev'+url
  label='Public source'
  bits.append(Paragraph('<link href="'+escape(url,{'"':'&quot;'})+'" color="#17665c">'+label+'</link>',styles['meta']))
 bits.append(Spacer(1,3));story.append(KeepTogether(bits))
def footer(c,doc):
 c.setStrokeColor(colors.HexColor('#d9dfe2'));c.line(42,36,A4[0]-42,36)
 c.setFont('CVSans',8);c.setFillColor(muted)
 c.drawString(42,24,'Baixin (Max) Guo | Research CV | '+cv['updated'])
 c.drawRightString(A4[0]-42,24,str(doc.page))
story=[]
story.extend([para(cv['name'].upper(),'name'),para(cv['subtitle'],'subtitle')])
story.append(Paragraph('<link href="mailto:'+cv['email']+'">'+cv['email']+'</link> | <link href="'+cv['website']+'">Website</link> | <link href="'+cv['github']+'">GitHub</link> | <link href="'+cv['orcid']+'">ORCID</link>',styles['meta']))
section('EDUCATION')
work(cv['education'])
section('RESEARCH PROFILE')
story.append(para(p['profile']))
story.append(para('Interests: '+p['interests']))
for title, key in [('PREPRINTS & TECHNICAL REPORTS','preprints'),('RESEARCH EXPERIENCE','experience'),('SELECTED RESEARCH PROJECTS','projects'),('SELECTED MERGED RESEARCH ENGINEERING','engineering'),('TECHNICAL & RESEARCH SKILLS','skills')]:
 section(title)
 for entry in cv[key]: work(entry)
SimpleDocTemplate(str(OUT),pagesize=A4,rightMargin=42,leftMargin=42,topMargin=36,bottomMargin=46,title='Baixin (Max) Guo - Research CV',author='Baixin Guo').build(story,onFirstPage=footer,onLaterPages=footer)
print(OUT)
