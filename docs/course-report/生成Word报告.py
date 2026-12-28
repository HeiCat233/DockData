from pathlib import Path
from copy import deepcopy
import re,json
from docx import Document
from docx.shared import Pt,Cm,RGBColor
from docx.enum.section import WD_SECTION_START
from docx.enum.text import WD_BREAK
from docx.oxml import OxmlElement as O
from docx.oxml.ns import qn
ROOT=Path(__file__).resolve().parent
TEMPLATE=Path('C:/Users/60143/Downloads/2.2-Web技术及应用开发-大作业评分表.docx')
out=ROOT/'20241120023王子涵_Web技术及应用开发课程报告.docx'
d=Document();template=Document(TEMPLATE)
for s in d.sections:
 s.page_width=Cm(21);s.page_height=Cm(29.7);s.top_margin=Cm(2.54);s.bottom_margin=Cm(2.54);s.left_margin=Cm(3);s.right_margin=Cm(2.5)
normal=d.styles['Normal'];normal.font.name='Times New Roman';normal.font.size=Pt(12);normal.element.rPr.rFonts.set(qn('w:eastAsia'),'宋体')
normal.paragraph_format.line_spacing=1.5;normal.paragraph_format.space_before=Pt(0);normal.paragraph_format.space_after=Pt(0);normal.paragraph_format.widow_control=True
for name,size,before,after in [('Heading 1',22,0,20),('Heading 2',18,16,8),('Heading 3',13.5,12,6)]:
 st=d.styles[name];st.font.name='Times New Roman';st.font.size=Pt(size);st.font.bold=True;st.font.color.rgb=RGBColor(0,0,0);st.element.rPr.rFonts.set(qn('w:eastAsia'),'宋体');st.paragraph_format.space_before=Pt(before);st.paragraph_format.space_after=Pt(after);st.paragraph_format.keep_with_next=True
 if name=='Heading 1':st.paragraph_format.page_break_before=True;st.paragraph_format.alignment=1
for n in ['TOC 1','TOC 2']:
 if n not in d.styles:continue
 st=d.styles[n];st.font.size=Pt(12);st.font.name='Times New Roman';st.paragraph_format.line_spacing=1.25;st.paragraph_format.space_after=Pt(3)
def para(s='',size=12,bold=False,align=None):
 p=d.add_paragraph();r=p.add_run(s);r.font.size=Pt(size);r.bold=bold
 if align is not None:p.alignment=align
 return p
def border(cell):
 tc=cell._tc.get_or_add_tcPr();b=O('w:tcBorders')
 for side in ['top','left','bottom','right']:
  e=O('w:'+side);e.set(qn('w:val'),'single');e.set(qn('w:sz'),'4');e.set(qn('w:color'),'808080');b.append(e)
 tc.append(b)
def table(src,size=10):
 el=deepcopy(src._tbl);d._body._body.insert(len(d._body._body)-1,el)
 from docx.table import Table
 t=Table(el,d._body);t.alignment=1
 for row in t.rows:
  row._tr.get_or_add_trPr().append(O('w:cantSplit'))
  for c in row.cells:
   border(c)
   for p in c.paragraphs:
    p.paragraph_format.line_spacing=1.1;p.paragraph_format.space_before=Pt(2);p.paragraph_format.space_after=Pt(2)
    for r in p.runs:r.font.size=Pt(size);r.font.name='Times New Roman';r._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'宋体')
 return t
para('云南大学软件学院期末课程报告',22,True,1)
para('Final Course Report',12,False,1);para('School of Software, Yunnan University',12,False,1)
para();para('个人成绩',18,False,1)
t=table(template.tables[0],12)
for c,v in zip(t.rows[1].cells,['1','20241120023','王子涵','']):c.text=v
for c in t.rows[2].cells:c.text=''
para();para('Dock Data 视频指标观测台的设计与实现',20,True,1)
for s in ['学　　期：2026年秋季学期','课程名称：Web技术及应用开发','任课教师：________________','姓　　名：王子涵','学　　号：20241120023','专　　业：网络空间安全','联系方式：________________']:
 p=para(s,14);p.paragraph_format.left_indent=Cm(1.7);p.paragraph_format.space_after=Pt(8)
para('完成提交时间：2026年12月28日（提交前确认）',12,False,1)
d.add_page_break();para('项目成员及分工',18,True,1)
t=table(template.tables[1],10)
for c,v in zip(t.rows[1].cells,['1','20241120023','王子涵','实际开发、测试、文档工作与贡献待本人确认','待确认']):c.text=v
para('注：工作量总和为100%；按实际贡献填写，不能根据Git作者显示名推定全部独立完成。',10)
para('Git地址及账号学号对应：见文末附录。',10)
para('小组期末成绩',18,True,1);t=table(template.tables[2],9)
for row in t.rows:row.height=None
para('自评分请本人确认填写；其余评分及教师评语不代填。原评分模板疑似重复项和笔误保留。',10)
d.add_page_break();para('个人期末报告成绩考核表',18,True,1);para('姓名：王子涵　　　　　　学号：20241120023',12)
t=table(template.tables[3],10)
for row in t.rows:row.height=None
seen=set()
for c in t.rows[-1].cells:
 if c._tc in seen:continue
 seen.add(c._tc)
 if '任课教师签名' in c.text:c.text='评语：\n\n\n\n\n\n任课教师签名：________________\n日期：________________'
# 前置部分独立分节，目录罗马页码，第一章重新从1开始。
s=d.add_section(WD_SECTION_START.NEW_PAGE);s.footer.is_linked_to_previous=False;s.header.is_linked_to_previous=False
pg=O('w:pgNumType');pg.set(qn('w:fmt'),'upperRoman');pg.set(qn('w:start'),'1');s._sectPr.append(pg)
p=s.footer.paragraphs[0];p.alignment=1;e=O('w:fldSimple');e.set(qn('w:instr'),'PAGE');p._p.append(e)
para('目　录',22,True,1);e=O('w:fldSimple');e.set(qn('w:instr'),'TOC \\o "1-2" \\h \\z \\u');d.add_paragraph()._p.append(e)
s=d.add_section(WD_SECTION_START.NEW_PAGE);s.header.is_linked_to_previous=False;s.footer.is_linked_to_previous=False
pg=O('w:pgNumType');pg.set(qn('w:fmt'),'decimal');pg.set(qn('w:start'),'1');s._sectPr.append(pg)
p=s.footer.paragraphs[0];p.alignment=1;e=O('w:fldSimple');e.set(qn('w:instr'),'PAGE');p._p.append(e)
p=s.header.paragraphs[0];p.alignment=1;p.add_run('Web技术及应用开发　课程报告').font.size=Pt(9)
code=False
for line in (ROOT/'报告正文.md').read_text(encoding='utf8').splitlines():
 if not line or line.startswith('# '):continue
 if line.startswith('```'):code=not code;continue
 if line.startswith('## '):
  p=d.add_heading(line[3:],1)
  if line[3:]=='摘要':p.paragraph_format.page_break_before=False
 elif line.startswith('### '):d.add_heading(line[4:],2)
 else:
  p=d.add_paragraph();p.alignment=0 if code else 3
  if code:
   p.paragraph_format.line_spacing=Pt(12);p.paragraph_format.space_after=Pt(0);p.paragraph_format.left_indent=Cm(.35)
   shade=O('w:shd');shade.set(qn('w:fill'),'F2F2F2');p._p.get_or_add_pPr().append(shade)
   r=p.add_run(line);r.font.name='Consolas';r.font.size=Pt(9)
  elif line.startswith('['):
   p.paragraph_format.first_line_indent=Pt(-24);p.paragraph_format.left_indent=Pt(24);p.paragraph_format.line_spacing=1.2;p.add_run(line).font.size=Pt(10.5)
  else:
   p.paragraph_format.first_line_indent=Pt(24)
   for chunk in re.split(r'(\[\d+\])',line):
    r=p.add_run(chunk)
    if re.fullmatch(r'\[\d+\]',chunk):r.font.superscript=True
# 精简、独立的课程要求对应表。
d.add_heading('附录　考核要求对应与提交说明',1)
para('表 A.1　课程要求与实现材料对应',10.5,False,1)
t=d.add_table(rows=1,cols=3);t.alignment=1
for c,v in zip(t.rows[0].cells,['考核要求','报告位置','实现材料／状态']):c.text=v
for row in [('需求与目标','第一章','README及业务需求'),('架构、通信和认证','第二章','Vue + NestJS + SQLite'),('API设计及实现','第三章','Node/TypeScript后端'),('前端详细设计','第四章','路由、组件、响应式状态'),('项目实现','第五章','实际源码片段与说明'),('测试验证','第六章','14项测试；构建与类型检查'),('现代CSS框架','2.1及4.4','Tailwind CSS 4.3.5，98处布局声明'),('个人分工','前置表及7.3','须本人核实真实贡献')]:
 for c,v in zip(t.add_row().cells,row):c.text=v
for row in t.rows:
 row._tr.get_or_add_trPr().append(O('w:cantSplit'))
 for c in row.cells:
  border(c)
  for p in c.paragraphs:
   p.paragraph_format.line_spacing=1.15
   for r in p.runs:r.font.size=Pt(10)
for s in ['Git远程：https://github.com/HeiCat233/DockData.git。远程配置已核对；账号与学号及真实贡献仍需本人确认。','源码基线为2684236，本次增量为Tailwind接入、2项样式测试及报告修订。提交前须填写任课教师、联系方式、成员贡献和自评分，教师评分及签名留空。','当前不执行云部署；不将历史Lighthouse数字作为本次结果。报告仅生成Word，不生成PDF；检查使用文档结构、文本和日志，不截图看图。']:
 p=para(s,10.5);p.paragraph_format.first_line_indent=Pt(21)
# 以临时文件原子替换；原版已备份。
tmp=out.with_name('_report.tmp.docx');d.save(tmp);tmp.replace(out)
print(out)
