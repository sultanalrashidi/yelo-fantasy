#!/usr/bin/env python3
"""Refresh squads.json from the public RSL Fantasy API.

Usage: python3 tools/refresh.py [output file]   (default: squads.json)
Squads of a round are public only after its deadline, so run it right after the
deadline, then after each match day until the round is final.
"""
import json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = 'https://fantasy.spl.com.sa/api/'
LEAGUE = 817
# members left out of the site altogether (stopped playing); their squads are not read or kept
HIDE = {118555}


def get(path):
    for i in range(3):
        try:
            req = urllib.request.Request(API + path, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:
            if i == 2:
                raise
            time.sleep(2)


def refresh(S, get=get):
    boot, fixtures = get('bootstrap-static/'), get('fixtures/')
    events = {e['id']: e for e in boot['events']}
    cur = next(e['id'] for e in boot['events'] if e['is_current'])
    nxt = next((e['id'] for e in boot['events'] if e['is_next']), None)
    entries = [r['entry'] for r in get(f'leagues-classic/{LEAGUE}/standings/')['standings']['results'] if r['entry'] not in HIDE]
    for h in map(str, HIDE):
        S['hist'].pop(h, None)
        for k in ('picks', 'subs', 'chip', 'tr'):
            for r in S[k].values():
                r.pop(h, None)

    # every round that is not final yet, plus any round missed since the last run
    for g in [g for g in range(1, cur + 1) if g not in S['final']]:
        k = str(g)
        with ThreadPoolExecutor(8) as ex:
            picks = dict(zip(entries, ex.map(lambda e: get(f'entry/{e}/event/{g}/picks/'), entries)))
        S['picks'][k], S['subs'][k], S['chip'][k] = {}, {}, {}
        for e, d in picks.items():
            e, h = str(e), d['entry_history']
            S['picks'][k][e] = [[p['element'], p['multiplier'], 1 if p['is_captain'] else 2 if p['is_vice_captain'] else 0]
                                for p in sorted(d['picks'], key=lambda p: p['position'])]
            if d['automatic_subs']:
                S['subs'][k][e] = [[x['element_in'], x['element_out']] for x in d['automatic_subs']]
            if d['active_chip']:
                S['chip'][k][e] = d['active_chip']
            S['hist'].setdefault(e, {})[k] = [h['points'], h['total_points'], h['event_transfers'], h['event_transfers_cost'],
                                              h['points_on_bench'], h['overall_rank'], h['value']]
        live = {x['id']: x['stats'] for x in get(f'event/{g}/live/')['elements']}
        owned = {p[0] for sq in S['picks'][k].values() for p in sq}
        for e in S['picks'][k]:  # and the squad each transfer came from (a "uteam" squad is not kept)
            b = g - 1
            while b >= 1 and S['chip'].get(str(b), {}).get(e) == 'uteam':
                b -= 1
            owned |= {p[0] for p in S['picks'].get(str(b), {}).get(e, [])}
        S['pts'][k] = {str(i): live[i]['total_points'] for i in owned if i in live}
        S['mins'][k] = {str(i): live[i]['minutes'] for i in owned if i in live}
        S['tr'].setdefault(k, {})  # the page works transfers out from the squads
        if g not in S['gws']:
            S['gws'].append(g)
        if events[g]['finished'] and events[g]['data_checked']:
            S['final'].append(g)

    used = {p[0] for r in S['picks'].values() for sq in r.values() for p in sq}
    for p in boot['elements']:
        if p['id'] in used:
            S['players'][str(p['id'])] = [p['web_name'], p['team'], p['element_type'], f"{p['first_name']} {p['second_name']}".strip(), p.get('selected_by_percent')]

    byev = {}
    for f in fixtures:
        byev.setdefault(f['event'], []).append(f)
    S['cur'], S['next'] = cur, nxt
    S['fx'] = {str(g): [[f['team_h'], f['team_a'], f['kickoff_time'], bool(f['started']), bool(f['finished']),
                         f['team_h_score'], f['team_a_score']]
                        for f in sorted(byev.get(g, []), key=lambda f: f['kickoff_time'] or '')] for g in (cur, nxt) if g}
    S['dl'] = {str(g): events[g]['deadline_time'] for g in range(nxt, nxt + 5) if g in events} if nxt else {}
    # rounds whose kick-off times are not announced yet: their deadline is only a placeholder
    S['tbc'] = [int(g) for g in S['dl'] if not byev.get(int(g)) or any(f.get('provisional_start_time') or not f['kickoff_time'] for f in byev[int(g)])]
    S['uns'] = [[f['team_h'], f['team_a']] for f in byev.get(None, [])]
    teams = [t['id'] for t in boot['teams']]
    S['ahead'], S['done'] = {}, {}
    for g in range(nxt, max(events) + 1) if nxt else []:
        n = [t for f in byev.get(g, []) for t in (f['team_h'], f['team_a'])]
        d, b = [t for t in teams if n.count(t) > 1], [t for t in teams if t not in n]
        if n and (d or b):
            S['ahead'][str(g)] = {'d': d, 'b': b}
    if cur not in S['final']:
        fs = byev.get(cur, [])
        S['done'][str(cur)] = [t for t in teams if (m := [f for f in fs if t in (f['team_h'], f['team_a'])]) and all(f['finished'] for f in m)]
    S['updated'] = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    return S


SITE = 'https://sultanalrashidi.github.io/yelo-fantasy/#live'


def calendar(S):
    """rsl.ics: a phone-calendar reminder for every coming deadline whose time is confirmed.

    The text is the same on every run unless a deadline moves or a new round gets its times,
    so a subscribed calendar follows the league without anyone editing the file."""
    L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yelo-fantasy//RSL//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
         'X-WR-CALNAME:ددلاين فانتزي دوري روشن']
    for g, t in sorted((int(g), t) for g, t in S.get('dl', {}).items()):
        if g in S.get('tbc', []):
            continue
        L += ['BEGIN:VEVENT', f'UID:rsl-gw{g}@yelo-fantasy', 'DTSTAMP:20260101T000000Z',
              'DTSTART:' + datetime.strptime(t, '%Y-%m-%dT%H:%M:%SZ').strftime('%Y%m%dT%H%M%SZ'), 'DURATION:PT15M',
              f'SUMMARY:⏰ ددلاين الجولة {g} · فانتزي', f'DESCRIPTION:عدّل تشكيلتك قبل يقفل الموقع. {SITE}', f'URL:{SITE}']
        for trig, txt in (('-P1D', 'يوم'), ('-PT3H', '3 ساعات'), ('-PT1H', 'ساعة')):
            L += ['BEGIN:VALARM', 'ACTION:DISPLAY', f'TRIGGER:{trig}', f'DESCRIPTION:باقي {txt} على ددلاين الجولة {g}', 'END:VALARM']
        L.append('END:VEVENT')
    return '\r\n'.join(L + ['END:VCALENDAR', ''])


if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'squads.json'
    S = refresh(json.loads((ROOT / 'squads.json').read_text()))
    out.write_text(json.dumps(S, ensure_ascii=False, separators=(',', ':')))
    out.with_name('rsl.ics').write_text(calendar(S), newline='')
    print(f"round {S['cur']}, squads {len(S['picks'].get(str(S['cur']), {}))}, final {S['cur'] in S['final']}, next {S['next']}")
