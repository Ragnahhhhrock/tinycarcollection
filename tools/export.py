"""Builds the spreadsheet, CSV and SQLite copies from data/collection.json. Usage: python tools/export.py OUT_DIR"""
import json, csv, datetime, sqlite3, sys, os, urllib.parse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
D = json.load(open(os.path.join(os.path.dirname(__file__), '../data/collection.json'), encoding='utf-8'))
H = {'th': 'Treasure Hunt', 'sth': 'Super Treasure Hunt', '': ''}
cols = [('ID', 8), ('Name', 40), ('Year', 7), ('Card number', 12), ('Series', 32), ('Series number', 10), ('Colour', 28), ('Release code', 10), ('Type', 13), ('Quantity', 9), ('Treasure Hunt', 15), ('Wiki colour', 28), ('Wheels', 24), ('Designer', 24), ('First released in', 28), ('Made in', 11), ('To check', 40), ('Photo files', 34), ('Wiki page', 46), ('Wiki picture', 46), ('Date bought', 13), ('Date is', 26)]
row = lambda c: [c['id'], c['name'], c['year'], f"{c['num']}/{c['total']}" if c['num'] else '', c['series'], c['series_no'], c['colour'], c['toy'], c['type'], c['qty'], H[c['hunt']], c['wiki_colour'], c['wheels'], c['designer'], c['debut'], c['country'], c['check_note'], c['photos'], 'https://hotwheels.fandom.com/wiki/' + c['page'] if c['page'] else '', c['image'], datetime.date.fromisoformat(c['bought']) if c['bought'] else '', 'Owned by this date' if c['bought_by'] else 'Photo date']
rows = [row(c) for c in D]
F = 'Arial'; head = PatternFill('solid', fgColor='17324D')
def table(ws, names, data):
    ws.append([n for n, _ in names])
    for r in data: ws.append(r)
    for i, (n, w) in enumerate(names, 1): ws.column_dimensions[get_column_letter(i)].width = w
    for r in ws.iter_rows():
        for c in r:
            c.font = Font(name=F, size=10, bold=c.row == 1, color='FFFFFF' if c.row == 1 else '17324D'); c.alignment = Alignment(vertical='top', wrap_text=c.row == 1)
            if c.row == 1: c.fill = head
            elif isinstance(c.value, str) and c.value.startswith('https://'): c.hyperlink = c.value
            if isinstance(c.value, datetime.date): c.number_format = 'd mmm yyyy'
            if c.row > 1 and isinstance(c.value, str) and '/' in c.value and len(c.value) < 9: c.number_format = '@'
    ws.freeze_panes = 'C2'; ws.auto_filter.ref = ws.dimensions
wb = Workbook(); s = wb.active; s.title = 'Summary'; ws = wb.create_sheet('Collection'); table(ws, cols, rows)
n = len(rows) + 1
s['A1'] = 'Tiny Car Collection'; s['A1'].font = Font(name=F, size=16, bold=True, color='17324D')
L = [('Total cars', f'=SUM(Collection!J2:J{n})'), ('Different releases', f'=COUNTA(Collection!A2:A{n})'), ('Releases with more than one', f'=COUNTIF(Collection!J2:J{n},">1")'), ('Treasure Hunts', f'=COUNTIF(Collection!K2:K{n},"*Hunt*")'), ('To check', f'=COUNTIF(Collection!Q2:Q{n},"?*")')]
for i, (a, b) in enumerate(L, 3): s.cell(i, 1, a); s.cell(i, 2, b)
s['A9'] = 'Release year'; s['B9'] = 'Cars'
ys = sorted({c['year'] for c in D}, reverse=True)
for i, y in enumerate(ys, 10): s.cell(i, 1, y); s.cell(i, 2, f'=SUMIFS(Collection!$J$2:$J${n},Collection!$C$2:$C${n},A{i})')
e = 10 + len(ys); s.cell(e, 1, 'Total'); s.cell(e, 2, f'=SUM(B10:B{e-1})')
s.cell(e + 2, 1, 'Release details and pictures: Hot Wheels Wiki (hotwheels.fandom.com), read 24 December 2026.')
for r in s.iter_rows(min_row=3):
    for c in r: c.font = Font(name=F, size=11, bold=c.row in (9, e), color='17324D'); c.alignment = Alignment(horizontal='left' if c.column == 1 else 'right')
s.column_dimensions['A'].width = 32; s.column_dimensions['B'].width = 12
table(wb.create_sheet('To check'), [('ID', 8), ('Name', 34), ('Colour', 24), ('Quantity', 9), ('What to check', 72), ('Photo files', 36)], [[c['id'], c['name'], c['colour'], c['qty'], c['check_note'], c['photos']] for c in D if c['check_note']])
wb.save(f'{out}/Tiny_Car_Collection.xlsx')
with open(f'{out}/tiny_car_collection.csv', 'w', newline='', encoding='utf-8-sig') as f: w = csv.writer(f); w.writerow([c for c, _ in cols]); w.writerows(rows)
p = f'{out}/tiny_car_collection.db'
if os.path.exists(p): os.remove(p)
k = [x for x in D[0] if x != 'new']; con = sqlite3.connect(p)
con.execute(f"create table items ({', '.join(x + (' text primary key' if x == 'id' else ' integer' if x in ('year', 'num', 'total', 'qty', 'bought_by') else ' text') for x in k)})")
con.executemany(f"insert into items values ({','.join('?' * len(k))})", [[c[x] for x in k] for c in D]); con.commit(); con.close()
