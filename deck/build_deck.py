"""WIT Hospitality promotion deck (wit-deck-3). Run with the venv that has python-pptx:
    python deck/build_deck.py deck/WIT_ID_-_WIT_Hospitality_Pitch.pptx
Market figures come from the sources in each slide's notes; app screens are the demo workspace."""
import os, sys
sys.path.insert(0, os.path.expanduser('~/.claude/skills/wit-deck-3/scripts'))
from witdeck3 import *

HERE = os.path.dirname(os.path.abspath(__file__))
shot = lambda name: os.path.join(HERE, 'shots', f'{name}.png')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'WIT_ID_-_WIT_Hospitality_Pitch.pptx')

d = Deck('WIT Hospitality', 'Villa and Hotel PMS', 2026)

d.cover('WIT Hospitality', 'One console for villas and hotels', ['Villa, hotel, or both.', 'Front desk to owner payout.', 'Built for Bali.'])

d.agenda('Inside WIT Hospitality', ['From', 'spreadsheets', 'to one', 'console.'], [
    ('The Market', 'Bali in numbers, 2025'), ('The Problem', 'Where margin leaks between tools'),
    ('The Console', 'Villa or hotel, set up in one wizard'), ('Operations', 'Front desk, housekeeping, maintenance'),
    ('Money', 'Folio to journal to owner statement'), ('Guests', 'Book direct, pay, check in online'),
    ('Getting Started', 'How a property goes live')])

s, _ = d.bignum('01 / The Market', '6.95 M', 'foreign arrivals', ['Bali, 2025.', '!Up 9.7% on 2024.'], [
    ('Top market', 'Australia, 23.4% of arrivals'), ('Star hotels', '61.0% occupancy, highest in Indonesia'),
    ('Nationally', 'Star hotels averaged 49.3%'), ('Villas', 'About 65% median occupancy')],
    note='Demand is growing, and supply is growing faster.',
    source='BPS Bali, Tourism Overview Dec 2025; Databoks citing BPS; Villa-Finder and Property Plaza (villa estimates).')
d.notes(s, 'Arrivals: BPS Bali release of 2 Feb 2026, 6,948,754 direct foreign arrivals in 2025, +9.7% (Antara). '
           'Australia 23.44% (Antara). Star hotel TPK: Bali 61.02% vs national 49.30% for 2025 (Databoks citing BPS). '
           'Villa median occupancy about 65% and ADR about Rp 1.53 jt (Villa-Finder, Property Plaza; vendor estimates).')

s, _ = d.statement('More Rooms Than Guests', 'About 39,000 Bali listings sit on Airbnb alone.', ['Price will not save the margin.', '!The operation will.'],
                   chip=['ADR fell about 14%', 'across Bali in 2025.'])
d.notes(s, 'Listings: Property Plaza, about 39,000 active Airbnb listings mid-2025 and over 84,000 across platforms. '
           'ADR drop: Prestige Property Bali, 14% market-wide in 2025. Both are industry estimates, not official statistics.')

s, _ = d.bignum('The Channel Cost', '15.5%', 'Airbnb host fee', ['Paid on every', '!OTA booking.'], [
    ('Airbnb', 'Host-only fee of 15.5% since late 2025'), ('Booking.com', 'About 15%, often more'),
    ('Visibility plans', '18% to 23% for Preferred tiers'), ('Direct', 'The property keeps the fee')],
    note='Each booking moved to the direct site keeps that share in the business.',
    source='Prenohq, SmartOrder and Rield RM commission guides, 2025-2026. Rates vary by market and programme.')
d.notes(s, 'Airbnb moved most hosts to a single host-only fee of 15.5% from late 2025. Booking.com typical commission about 15%, '
           'Preferred Partner about 18%, Preferred Plus about 23%. Sources are industry guides, not the platforms themselves.')

d.steps('Why Margin Leaks', ['Five tools.', '!Nobody sees the whole stay.'], [
    ('Airbnb inbox', 'Bookings arrive in each channel.'), ('Spreadsheet', 'Someone copies them to a sheet.'),
    ('WhatsApp', 'Housekeeping and repairs run in chats.'), ('Cash book', 'Payments land in a separate ledger.'),
    ('Owner report', 'Rebuilt by hand every month.')],
    banner='Every hand-off is a chance to lose a night, a fee or a receipt', highlight=5)

d.section('02 / The Console', ['One console.', '!Villa, hotel, or both.'], 'platform',
          note=['Front office, property, finance', 'and people in one place.'])

d.cards('Two Foundations', 'The wizard asks one question first', [
    dict(tone='white', rows=[('display', 'Hotel'), ('rule',), ('title', 'Sold by room type'),
                             ('text', 'Housekeeping serves every room in house each day.'), ('foot', 'Occupancy, ADR, RevPAR')]),
    dict(tone='black', rows=[('display', 'Villa'), ('rule',), ('title', 'Sold by the villa'),
                             ('text', 'Nightly or Airbnb rate, a deposit and a departure clean.'), ('foot', 'Per villa reporting')]),
    dict(tone='red', rows=[('display', 'Both'), ('rule',), ('title', 'Rooms and villas together'),
                           ('text', 'Each room type says which kind it holds.'), ('foot', 'One report, split by kind')])],
    sub='The answer sets pricing, cleaning, deposits and reports. Every default stays editable.')

s, _ = d.showcase('The Morning View', ['Every property,', '!one dashboard.'], shot('dashboard'), [
    ('Revenue', 'Revenue, ADR and occupancy.'), ('Cash', 'Cash in, cash out and payroll cost.'),
    ('Split', 'Rooms and villas side by side.')],
    note='Demo workspace. Names and figures are sample data.')

d.table('What Is Inside', 'Eight areas. One database.', ['Area', 'What it covers'], [
    ['Front office', 'Calendar, bookings, groups, web enquiries, night audit, key log, wake-up calls'],
    ['Guests and services', 'Guest records, online check-in, room service orders, complaints, lost and found'],
    ['Property and revenue', 'Villas, units, room types, stay restrictions, Airbnb listings, budget'],
    ['Housekeeping', 'Unit status board, inventory checks, preventive plans, work orders, stock'],
    ['Finance', 'Payments, cashier shifts, petty cash, city ledger, receivables'],
    ['Accounting', 'Chart of accounts, journals, ledger, period close, tax and service'],
    ['Owners', 'Contracts, monthly owner statements, payouts, owner portal'],
    ['People', 'Employees, roster, attendance, leave, overtime, KPI, payroll, self-service']],
    widths=[3.4, 10.5], accent=1)

d.showcase('Front Office', 'Every unit on one calendar', shot('calendar'), [
    ('See', 'Stays, blocks and maintenance per unit.'), ('Book', 'New booking from any free night.'),
    ('Filter', 'Location, villa and source.'), ('Close', 'Night audit closes the business date.')],
    sub='Rooms and villas share one calendar.', side='left')

s, _ = d.tiles('Housekeeping', ['Dirty to ready,', '!in plain sight.'], [
    ('Status board', 'Every unit: dirty, cleaning, inspected, ready.'), ('Villa checks', 'Inventory counted before and after each stay.'),
    ('Work orders', 'A broken item becomes a job with an owner.'), ('Phone app', 'Staff update status from the room.')],
    image=shot('status'), footer=['Dirty', 'Cleaning', 'Ready'], tone='light')

d.chain('Money', ['One stay,', '!one trail to the owner.'], [
    ('Booking', 'Rate and deposit set'), ('Folio', 'Room, services and minibar'), ('Payment', 'QRIS, virtual account or card link'),
    ('Night audit', 'Charges post and the day closes'), ('Journal', 'Ledger updates itself'), ('Owner', 'Statement and payout')],
    facts=['No re-keying between steps', 'Cashier shifts reconcile daily', 'Owners see the same numbers'])

d.showcase('Villa Owners', ['Owner statements', '!without a spreadsheet.'], shot('owners'), [
    ('Close', 'Finance closes the month per villa.'), ('Approve', 'The owner approves online.'),
    ('Pay', 'Finance pays from the same record.')],
    note='Demo workspace. Owners and figures are sample data.')

s, _ = d.feature('03 / Guests', ['Book direct.', '!Stay without a queue.'], [
    ('Direct site', 'Villa and hotel search with a request to book.'), ('Payment link', 'QRIS, virtual account or card, sent by link.'),
    ('Online check-in', 'Passport and arrival details before landing.'), ('In-stay page', 'Wi-Fi, house rules and late check-out.'),
    ('Room service', 'A QR code in the room opens the menu.'), ('Messages', 'Templates for every stage of the stay.')],
    image='partner', numbered=True)
d.notes(s, 'Oracle Hospitality (2025, via secondary sources): 74% of travellers are more likely to choose a hotel with mobile check-in '
           'and digital keys. Treat as indicative; the original report was not checked.')

d.showcase('The Direct Site', ['A site that', '!books direct.'], shot('site'), [
    ('Search', 'Location, dates and guests.'), ('Request', 'Reply with a total and a pay link.'),
    ('Owners', 'Owners ask for management.')])

d.table('The Numbers Behind It', 'Market data, 2025', ['Metric', 'Figure', 'Source'], [
    ['Foreign arrivals, Bali', '6.95 M, +9.7%', 'BPS Bali'],
    ['Largest source market', 'Australia, 23.4%', 'BPS Bali via Antara'],
    ['Star hotel occupancy, Bali', '61.0% (national 49.3%)', 'BPS via Databoks'],
    ['Airbnb listings, Bali', 'About 39,000', 'Property Plaza'],
    ['Villa median occupancy', 'About 65%', 'Villa-Finder'],
    ['Villa median ADR', 'About Rp 1.53 jt', 'Villa-Finder'],
    ['Hotel PMS market', 'USD 3.8 B, 9.1% CAGR', 'GMI'],
    ['Cloud share of PMS', '64.9%', 'Mordor Intelligence']],
    widths=[5, 4.5, 4.5], accent=2, note='Villa figures are industry estimates. BPS figures are official statistics.')

d.steps('Getting Started', ['From wizard', '!to first check-in.'], [
    ('Set up', 'The wizard builds the property, units and rates.'), ('Connect', 'Airbnb accounts and payment methods.'),
    ('Train', 'Front desk, housekeeping and finance.'), ('Go live', 'First booking runs end to end.')],
    caption='Each step ends with the team working in the console, not in a sheet.', highlight=4)

d.closing('Make IT Happen', sub='WIT Hospitality, the PMS for villas and hotels.')

d.save(out)
print('saved', out)
