#!/usr/bin/env python3
"""Backup public-readable Supabase tables via REST (publishable key).
Private/RLS tables return empty/denied and are recorded, never invented.
Full DB backup still needs SUPABASE_DB_URL secret (workflow backup.yml)."""
import json,os,re,urllib.request,datetime,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
key=re.search(r'sb_publishable_[A-Za-z0-9_-]+',(root/'index.html').read_text()).group(0)
base='https://zlekvukjmjuxslxpacio.supabase.co/rest/v1/'
tables=['vpcl_fixtures','vpcl_ea_matches','vpcl_ea_match_players','club_socials',
 'player_placeholders','vpcl_award_registry','vpcl_results','profiles']
out={'taken_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'tables':{}}
for t in tables:
    rows=[];status='ok'
    for off in range(0,20000,1000):
        req=urllib.request.Request(base+t+f'?select=*&limit=1000&offset={off}',
            headers={'apikey':key})
        try:
            with urllib.request.urlopen(req,timeout=30) as r: page=json.load(r)
        except Exception as e:
            status=f'denied/error: {e}';break
        rows+=page
        if len(page)<1000:break
    out['tables'][t]={'status':status,'rows':len(rows),'data':rows}
    print(t,status,len(rows))
dest=pathlib.Path.home()/'workspace/vpcl-backups'/('vpcl-public-backup-'+datetime.date.today().isoformat()+'.json')
dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(json.dumps(out))
print(dest,dest.stat().st_size)
