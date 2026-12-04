BENEFITS = {'dental':'الأسنان','optical':'النظارات','maternity':'الولادة',
            'deductible':'التحمل','room':'الغرفة','network':'المستشفيات'}
ROOMS = {'shared':1,'semi_private':2,'private':3,'suite':4}

def compare_class(req, offers, cid):
    rows=[]
    wanted=req.get('requirements',{}).get(cid,{})
    for offer in offers:
        matches=[c for c in offer['classes'] if c.get('mapped_client_class')==cid]
        cls=matches[0] if len(matches)==1 else None
        ocid=cls['class_id'] if cls else None
        for benefit in BENEFITS:
            node=offer['core_benefits'].get(benefit,{}).get(ocid,{}) or {}
            target=wanted.get(benefit)
            value=None; required=None; unit=''; higher=True
            if benefit=='dental':
                value=node.get('basic_limit'); required=(target or {}).get('basic_limit_min'); unit='ريال'
            elif benefit=='optical':
                value=node.get('limit'); required=(target or {}).get('limit_min'); unit='ريال'
            elif benefit=='maternity':
                value=node.get('limit'); required=(target or {}).get('limit_min'); unit='ريال'
            elif benefit=='deductible':
                value=(node.get('outpatient') or {}).get('pct')
                required=(target or {}).get('outpatient_pct_max'); unit='%'; higher=False
            elif benefit=='room':
                value=node.get('type'); required=target
            status='يحتاج تأكيد'; reason='المعلومة أو المتطلب غير متوفر.'
            offered='غير مذكور' if value is None else f'{value} {unit}'.strip()
            if benefit=='room':
                offered={'shared':'مشتركة','semi_private':'شبه خاصة','private':'خاصة','suite':'جناح'}.get(value,offered)
                if node.get('daily_limit') is None: offered+='؛ الحد اليومي غير مذكور'
                else: offered+=f"؛ يومي {node['daily_limit']} ريال"
            if value is not None and required is not None:
                a,b=(ROOMS.get(value),ROOMS.get(required)) if benefit=='room' else (value,required)
                if isinstance(a,(int,float)) and isinstance(b,(int,float)):
                    status='يطابق' if a==b else ('أعلى' if (a>b)==higher else 'أقل')
                    reason='مقارنة مع متطلب العميل؛ أعلى تعني أكثر منفعة للعميل.'
            if benefit=='maternity' and (target or {}).get('required') is True:
                if node.get('status')=='not_covered': status='أقل'; offered='غير مغطى صراحةً'
                elif node.get('status') is None: status='يحتاج تأكيد'; reason='حالة تغطية الولادة غير مؤكدة.'
            if benefit=='network':
                summary=node.get('match_summary') or {}
                hospitals=node.get('requested_hospitals') or []
                covered,total=summary.get('covered'),summary.get('requested')
                offered='تحتاج تأكيداً'
                if isinstance(total,int) and total>0 and isinstance(covered,int) and 0<=covered<=total:
                    offered=f'{covered} من {total}'
                    states=[h.get('status') for h in hospitals]
                    if 'referral' in states: reason='توجد تغطية بالإحالة فقط.'
                    elif covered==total and not any(s in (None,'needs_confirmation') for s in states): status='يطابق'
                    elif 'not_covered' in states:
                        status='أقل'; offered+='؛ غير مشمول: '+', '.join(h.get('hospital') or h.get('hospital_id','') for h in hospitals if h.get('status')=='not_covered')
            if not wanted or (benefit!='network' and required is None):
                status='يحتاج تأكيد'; reason='متطلب العميل لهذا البند غير محدد؛ القيمة للعرض فقط.'
            if node.get('conflict') or node.get('flag'):
                status='يحتاج تأكيد'; reason=str(node.get('conflict') or node.get('flag'))
            if not cls or cls.get('mapping_by')=='order' and cls.get('mapping_confirmed') is not True:
                status='يحتاج تأكيد'; reason='ربط الفئة مفقود أو بالترتيب ولم يتم تأكيده.'
            source=node.get('source') or []
            if isinstance(source,dict): source=[source]
            rows.append({'offer_id':offer['offer_id'],'class':cid,'benefit':benefit,
                'required':required,'offered':offered,'status':status,'reason':reason,
                'mapping_confirmed':bool(cls and cls.get('mapping_confirmed')),
                'source':source,'raw_value':node})
    return rows

def class_table(cid,rows,offers):
    def safe(v): return str(v).replace('|','/').replace('\n',' ')
    lines=[f'### الفئة {cid}', '', '| البند | '+' | '.join(safe(o['insurer']['name']) for o in offers)+' |',
           '| --- | '+' | '.join('---' for _ in offers)+' |']
    for b,label in BENEFITS.items():
        values=[]
        for o in offers:
            r=next(r for r in rows if r['offer_id']==o['offer_id'] and r['benefit']==b)
            values.append(safe(r['status']+' — '+r['offered']))
        lines.append('| '+label+' | '+' | '.join(values)+' |')
    lines+=['','الفئات غير مؤكدة الربط تبقى مقارنتها مبدئية. أسقف التحمل لا تُقارن إلا لنفس سياق المزوّد والشبكة.']
    return '\n'.join(lines)
