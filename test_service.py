import unittest
from copy import deepcopy
from ai.comparison import compare, analyze, chat


def fixture():
    req={'request_id':'fictional','census':{'total_members':2,'by_class':{'c1':2,'c2':0}},
         'requirements':{'c1':{'dental':{'basic_limit_min':2000},'optical':{'limit_min':400},
                              'room':'semi_private','deductible':{'outpatient_pct_max':20}}}}
    offer={'offer_id':'fictional-offer','insurer':{'name':'Fictional insurer','currency':'SAR'},
           'classes':[{'class_id':'x','mapped_client_class':'c1','mapping_confirmed':True}],
           'terms':{},'census_in_offer':{'total_members':2},'core_benefits':{
               'dental':{'x':{'basic_limit':1000}},'optical':{'x':{'limit':400,'conflict':'Unresolved exclusion'}},
               'room':{'x':{'type':'semi_private','daily_limit':None}},
               'deductible':{'x':{'outpatient':{'pct':0}}},'network':{}}}
    return req,[offer]


class ComparisonTests(unittest.TestCase):
    def test_rules_and_unknowns(self):
        req,offers=fixture(); result=compare(req,offers)
        self.assertEqual(len(result['comparisons']),12)
        rows={r['benefit']:r for r in result['comparisons'] if r['class']=='c1'}
        self.assertEqual(rows['dental']['status'],'أقل')
        self.assertEqual(rows['room']['status'],'يطابق')
        self.assertIn('غير مذكور',rows['room']['offered'])
        self.assertEqual(rows['deductible']['status'],'أعلى')
        self.assertEqual(rows['optical']['status'],'يحتاج تأكيد')
        self.assertEqual(rows['network']['status'],'يحتاج تأكيد')
        self.assertTrue(all(r['status']=='يحتاج تأكيد' for r in result['comparisons'] if r['class']=='c2'))

    def test_dynamic_inputs_chat_and_no_mutation(self):
        req,offers=fixture(); before=deepcopy(offers)
        fake=lambda model,prompt:'توصية اختبار مبدئية'
        result=analyze(req,offers,llm=fake)
        self.assertEqual(offers,before)
        reply=chat('لماذا؟',req,offers,result,llm=fake)
        self.assertEqual(len(reply['history']),2)
        req['requirements']['c1']['dental']['basic_limit_min']=500
        with self.assertRaisesRegex(ValueError,'Inputs changed'):
            chat('لماذا؟',req,offers,result,llm=fake)

    def test_ids_and_failures(self):
        req,offers=fixture(); offers[0]['offer_id']=None
        self.assertTrue(compare(req,offers)['overview'][0]['offer_id'].startswith('offer-'))
        self.assertIsNone(offers[0]['offer_id'])
        with self.assertRaises(ValueError): compare(req,offers*2)
        def failed(model,prompt): raise RuntimeError('503')
        with self.assertRaises(RuntimeError): analyze(req,offers,llm=failed)


if __name__=='__main__': unittest.main()
