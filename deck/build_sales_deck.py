"""WIT Hospitality Sales CRM pitch deck (wit-deck-3). Run with a venv that has python-pptx:
    python deck/build_sales_deck.py
App screens are the demo workspace; the rules quoted are the console's default settings."""
import os, sys
sys.path.insert(0, os.path.expanduser('~/.claude/skills/wit-deck-3/scripts'))
from witdeck3 import *

HERE = os.path.dirname(os.path.abspath(__file__))
shot = lambda name: os.path.join(HERE, 'shots', 'sales', f'{name}.png')
out = os.path.join(HERE, 'WIT_ID_-_WIT_Hospitality_Sales_CRM_Pitch.pptx')
DEMO = 'Demo workspace. Names and figures are sample data.'

d = Deck('WIT Hospitality', 'Sales CRM', 2026)

d.cover('Sales CRM', 'From first lead to paid group', ['For villa and hotel sales.', 'Leads, groups, contracts.', 'One record per account.'])

d.agenda('Inside the Sales CRM', ['From lead', 'to paid', 'group.'], [
    ('The Problem', 'Where a deal gets lost between tools'), ('Accounts and Visits', 'One owner, one history, one next step'),
    ('Pipeline and Groups', 'Displacement before the proposal'), ('Approvals and Marketing', 'Contracts, discounts, campaigns and reviews'),
    ('Management', 'Dashboards, alerts and permissions'), ('How to Use It', 'Ten scenarios, step by step'),
    ('Technical Side and Delivery', 'Architecture, security, a four-month plan and the team')])

d.steps('01 / The Problem', ['Five places.', '!Nobody sees the whole deal.'], [
    ('Business card', 'The lead stays with one person.'), ('Chat', 'The client agrees a rate in private.'),
    ('Spreadsheet', 'Group value ignores who it replaces.'), ('Email', 'Approvals wait in an inbox.'),
    ('Month end', 'The forecast is rebuilt by hand.')],
    banner='When a salesperson leaves, the account history leaves too', highlight=5)

d.chain('One Flow', ['One record,', '!from lead to payment.'], [
    ('Lead', 'Checked against every account'), ('Visit', 'Check-in, result and next step'), ('Deal', 'Stage, value and chance'),
    ('Group', 'Displacement, space and deposit'), ('Event', 'BEO and rooming list'), ('Paid', 'Final invoice and feedback')],
    facts=['Each step names one owner', 'Each result needs a next step', 'Each change is on record'])

d.section('02 / Accounts and Visits', ['Every account', '!has one owner.'], 'platform', note=['Contacts, visits, deals, contracts', 'and production on one page.'])

d.showcase('Accounts and Leads', 'One page per company', shot('account'), [
    ('Profile', 'Contacts, tier, source and needs.'), ('Production', 'Nights and revenue this year.'),
    ('Contract', 'Nights sold against the commitment.'), ('Next', 'Plan an activity or open a deal.')],
    sub='The console flags a likely duplicate while the lead is still being typed.', note=DEMO, side='left')

d.tiles('Activities', ['A visit ends with', '!a next step.'], [
    ('Plan', 'Calls and visits by day and person.'), ('Check in', 'Time, location and a photo at the client.'),
    ('Result', 'An outcome and a dated next step.'), ('Review', 'The manager answers each weekly plan.')],
    image=shot('activities'), footer=['Planned', 'Checked in', 'Reported'], tone='light')

d.showcase('Pipeline', 'Every deal, by stage', shot('pipeline'), [
    ('Forecast', 'Value times the chance of each stage.'), ('Stuck', 'Deals over 14 days in one stage.'),
    ('Option', 'A hold ends on its option date.'), ('Lost', 'Each lost deal needs a reason.')],
    sub='A board for the weekly meeting, a table for the detail.', note=DEMO, side='left')

s, _ = d.bignum('03 / Pipeline and Groups', '403', 'million rupiah, net', ['A group is worth', '!what it adds.'], [
    ('Group brings', 'Rp 520 million, rooms and F&B'), ('Guests it replaces', 'Rp 117 million'),
    ('Group rate', '68% of BAR, under the 75% floor'), ('Decision', 'Needs a written exception')],
    note='The console runs this check before a group proposal can go out.',
    source='Worked example: 100 rooms, 2 nights, Rp 680,000 a room. The 75% floor is the default and can be changed.')
d.notes(s, 'Group: 100 rooms x 2 nights x Rp 680,000 = Rp 136 million, plus Rp 384 million F&B = Rp 520 million. '
           'Transient guests replaced: 50 rooms x 2 nights x Rp 1,000,000 = Rp 100 million, plus 17% F&B = Rp 117 million. Net Rp 403 million, before costs.')

d.showcase('Displacement', ['The answer', '!before the offer.'], shot('displacement'), [
    ('Compare', 'Group revenue against guests replaced.'), ('Decide', 'Accept, or record an exception.'),
    ('Keep', 'Each version stays on the group.')], note=DEMO)

d.tiles('Groups and Events', ['One group,', '!one set of pages.'], [
    ('Function diary', 'Two groups never hold one space at one time.'), ('Deposits', 'Definite needs a contract and first deposit.'),
    ('BEO and rooming', 'Banquet and reservations share the record.'), ('Settlement', 'Attrition, final invoice and feedback.')],
    image=shot('diary'), footer=['Tentative', 'Definite', 'Closed'], tone='light')

d.showcase('04 / Approvals', 'Every request, one queue', shot('approvals'), [
    ('Contract', 'The Director signs, then the GM.'), ('Discount', 'Above 10% waits for the Director.'),
    ('Displacement', 'Accepted or declined with a note.'), ('Credit', 'Finance sets the terms.')],
    sub='Each request shows its step, its due date and how long it has waited.', note=DEMO, side='left')

d.showcase('Contract Rates', ['Commitment', '!against actual nights.'], shot('contracts'), [
    ('Track', 'Room nights sold per contract.'), ('Renew', 'A list 60 days before expiry.'),
    ('Version', 'Signed terms change by addendum.')], note=DEMO)

d.tiles('Marketing', ['Spend beside', '!the bookings it brought.'], [
    ('Approve', 'Budget and rate before the start.'), ('Measure', 'Spend, bookings and revenue per channel.'),
    ('Hand over', 'Campaign leads go to the sales team.'), ('Reviews', 'Reply times and repairs per review.')],
    image=shot('campaign'), footer=['Campaigns', 'Leads', 'Reviews'], tone='light')

d.showcase('05 / Management', 'The management view, per property', shot('executive'), [
    ('Rooms', 'Occupancy, ADR and RevPAR.'), ('Budget', 'Revenue to date and the variance.'),
    ('Market', 'MPI, ARI and RGI against the comp set.'), ('Pace', 'Nights on the books by month.')],
    sub='Hotel figures come from the same console that takes the bookings.', note=DEMO, side='left')

d.feature('Alerts and Control', ['Late work', '!finds its manager.'], [
    ('Escalation', 'Unanswered alerts reach the manager after 3 days.'), ('Dormant accounts', 'Listed after 180 days without production.'),
    ('Permissions', 'Read, edit, approve and export per position.'), ('Audit trail', 'Every change, and every refused attempt.')],
    image='shield', numbered=True)

d.table('What Is Inside', 'Five menus, 36 screens', ['Menu', 'What it covers'], [
    ['Workspace', 'Executive dashboard, sales dashboard with the leaderboard and forecast'],
    ['Sales', 'Accounts, activities, follow-ups, pipeline, groups, diary, contracts, approvals'],
    ['Marketing', 'Campaigns, results per channel, reviews and replies'],
    ['Management', 'Seven reports, action plans, report schedules, alerts'],
    ['Administration', 'Team, permissions, master data, targets, Excel import, audit, integrations']],
    widths=[3, 11], accent=1)

d.section('06 / How to Use It', ['Ten scenarios,', '!one sales team.'], 'workspace',
          note=['Taken from the test scenarios', 'in the Sales CRM blueprint.'])

d.table('Who Does What', 'Ten positions share one flow', ['Position', 'Works on', 'Decides'], [
    ['Sales Executive', 'Own accounts, visits, deals and groups', 'Next step on each account'],
    ['Sales Manager', "The team's accounts and weekly plans", 'Account owner, merges, weekly plans'],
    ['Director of Sales & Marketing', 'All sales and marketing', 'Discounts, displacement, first contract signature'],
    ['General Manager', 'Executive dashboard and reports', 'Second contract signature'],
    ['Revenue Manager', 'Displacement and availability', 'The displacement calculation'],
    ['Banquet, Reservation', 'BEO, function spaces, rooming list', 'Space and room readiness'],
    ['Finance', 'Deposits, invoices, expense claims', 'Credit terms and claims'],
    ['Marketing', 'Campaigns and reviews', 'Lead hand-over to sales'],
    ['Sales admin', 'Team, permissions, targets, import', 'Access and master data']],
    widths=[3.6, 5, 5], accent=1)


def screen(n, title, name, sub, steps, demo):
    d.showcase(f'Scenario {n}', title, shot(name), steps, sub=sub, note=demo, side='left')


def walk(n, title, path, steps, result):
    d.steps(f'Scenario {n}', title, steps, banner=result, caption=path, highlight=len(steps))


screen(1, 'Record a lead without a duplicate', 'use-lead', 'Sales Executive, Sales Manager. Open Sales, Accounts and leads.', [
    ('1. Record', 'Company, contact, source and property.'), ('2. Compare', 'Read the duplicate warning.'),
    ('3. Merge', 'The manager keeps one account.'), ('4. Assign', 'One owner, with a reason.'),
    ('Result', 'One account, with its history.')], DEMO)

walk(2, ['Plan a visit,', '!report the result.'], 'Sales Executive and Sales Manager. Open Sales, Activities.', [
    ('Plan', 'Add the week and submit it.'), ('Approve', 'The manager reviews the plan.'),
    ('Check in', 'Location, time and a photo.'), ('Report', 'Pick an outcome and a next step.'),
    ('Deal opens', 'Opportunity creates one deal.')], 'The follow-up and the deal stay linked to the visit')

screen(3, 'Weigh a group before the offer', 'use-displacement', 'Sales, Revenue Manager, Director. Open Sales, MICE and groups.', [
    ('1. Try', 'The proposal stays blocked.'), ('2. Calculate', 'Revenue enters rates and guests.'),
    ('3. Send', 'Below 75% goes to the Director.'), ('4. Decide', 'Accept with a written reason.'),
    ('Result', 'Sales can send the proposal.')], 'Demo record: GRP-002, June cliff wedding, at 72% of BAR.')

walk(4, ['Take a group', '!from hold to event.'], 'Sales, Finance, Banquet and Reservation. Open Sales, MICE and groups.', [
    ('Hold', 'Book the space, set an option date.'), ('Confirm', 'File the contract and first deposit.'),
    ('BEO', 'File it signed, 7 days ahead.'), ('Rooming', 'Name the guests before cut-off.'),
    ('Settle', 'Invoice, payment and feedback.')], 'Definite stays blocked until the contract and deposit are in')

screen(5, 'Take a contract to two signatures', 'use-contract', 'Sales Executive, Director, GM. Open Sales, Contracts.', [
    ('1. Draft', 'Rates, commitment and dates.'), ('2. Director', 'Approve, or send back with a reason.'),
    ('3. GM', 'Signs second, never first.'), ('4. Activate', 'File the signed copy and rate code.'),
    ('Result', 'Active terms can no longer change.')], 'Demo record: CTR-003, PT Nusantara Energi, waiting for the Director.')

walk(6, ['Renew a contract', '!before it ends.'], 'Sales Executive. Open Sales, Contracts, then the Expiring filter.', [
    ('Alert', 'Arrives 60, 30 and 7 days ahead.'), ('Compare', 'Check actual nights with the commitment.'),
    ('Choose', 'Renew, or add an addendum.'), ('Approve', 'Director, then GM.')],
    'The old version stays on file, and its rate code stops on expiry')

screen(7, 'Answer a review, hand over a lead', 'use-review', 'Marketing, Operations. Open Marketing, Reputation or Campaigns.', [
    ('1. Reply', 'Within 24 hours.'), ('2. Escalate', 'Name a department and a person.'),
    ('3. Repair', 'Note the fix within 48 hours.'), ('4. Hand over', 'Send a campaign lead to sales.'),
    ('Result', 'The lead keeps its campaign.')], DEMO + ' Replies are recorded here, not posted to the platforms.')

walk(8, ['Read the month', '!across properties.'], 'General Manager and Director. Open Sales workspace, Executive dashboard.', [
    ('Filter', 'Pick the property and period.'), ('Read', 'Occupancy, ADR, RevPAR and budget.'),
    ('Compare', 'Market indices and booking pace.'), ('Act', 'Add an action plan with a name and date.')],
    'A missing source shows N/A, and each page shows its last sync')

screen(9, 'Clear the alerts', 'use-alerts', 'Sales Manager. Open Management, Sales alerts.', [
    ('1. Open', 'Start with High and Overdue.'), ('2. Act', 'Go to the deal or account.'),
    ('3. Resolve', 'Write what you did.'), ('4. Reassign', 'Hand it to someone else.'),
    ('Result', 'After 3 days the manager gets it.')], 'Demo workspace. A deal counts as stuck after 14 days in one stage.')

walk(10, ['Load a sheet,', '!move a portfolio.'], 'Sales admin. Open Administration, then Import a sheet or Sales team.', [
    ('Upload', 'Excel or CSV, then match columns.'), ('Validate', 'See valid, duplicate and invalid rows.'),
    ('Commit', 'Only the valid rows go in.'), ('Hand over', 'Pick who takes the accounts of a leaver.')],
    'The preview changes nothing until the admin commits')

d.section('07 / Technical Side', ['One codebase', '!behind the console.'], 'cover', note=['React console, Go API,', 'PostgreSQL and an event bus.'])

d.stack('Architecture', ['Five layers,', '!clear borders.'], [
    ('Console', 'React 19, TypeScript, Tailwind 4'), ('Gateway', 'nginx serves the app and proxies /api'),
    ('API', 'Go 1.26, 16 business contexts'), ('Events', 'Outbox and NATS JetStream'),
    ('Database', 'PostgreSQL 16, one schema per context')],
    label='In the repository', items=['276 API operations in OpenAPI', 'Docker images for console and API', 'A test guards the context borders'],
    caption='Sales will be the 17th context. Today it runs in the console.')

d.steps('Inside One Command', ['77 sales commands,', '!one path.'], [
    ('Access', 'Check role, position and property.'), ('Copy', 'Work on a copy of the records.'),
    ('Rules', 'Refuse with a reason, or go on.'), ('Save', 'Write all changes, or none.'),
    ('Log', 'Before, after, person and time.')],
    banner='A refused attempt leaves the records as they were and enters the log',
    caption='The rules sit in one module, apart from the screens and the storage.', highlight=3)

d.table('Data Model', 'What the sales database holds', ['Area', 'Records', 'Rule the data keeps'], [
    ['Accounts', 'Accounts, contacts, production, merge requests', 'One owner per account'],
    ['Activities', 'Activities, follow-ups, weekly plans', 'A result carries a next step'],
    ['Pipeline', 'Deals, stage history, proposals', 'Lost needs a reason'],
    ['Groups', 'Groups, displacement versions, spaces, holds, payments, BEO, rooming', 'No two holds overlap'],
    ['Contracts', 'Contracts, rate lines, approvals, versions', 'Active terms are locked'],
    ['Marketing', 'Campaigns, weekly results, reviews', 'Budget approved before the start'],
    ['System', 'Seats, permissions, targets, alerts, sync runs, audit log', 'Changes carry a name and time']],
    widths=[2.2, 6.6, 4.2], accent=1)

d.chain('Events', ['Save once,', '!inform every module.'], [
    ('Command', 'One database transaction'), ('Outbox', 'Event saved with the change'), ('Relay', 'Publishes in order'),
    ('Bus', 'In process or NATS'), ('Reader', 'Skips a repeated event'), ('View', 'Lists and reports update')],
    facts=['Delivered at least once', 'Applied one time', 'Same code in both modes'],
    caption='The hotel modules in the Go API work this way today. Sales will use the same path.')

d.table('Security', 'What the platform checks', ['Control', 'How it works'], [
    ['Passwords', 'Stored as argon2id hashes'],
    ['Sessions', '15-minute access token and a refresh token that rotates, in httpOnly cookies'],
    ['Permissions', 'Role matrix in the API; position matrix and data scope in sales'],
    ['Property scope', 'People read and change only the properties assigned to them'],
    ['Repeated requests', 'An idempotency key stops a retry from saving twice'],
    ['Exports', 'Over 500 sales rows needs a reason, and the log keeps it'],
    ['Audit', 'Before and after values, person and time; the logs mask secrets']],
    widths=[3, 11], accent=1, note='Sales permissions run in the browser today. The sales service will repeat every check on the server.', tone='dark')

d.table('Integrations', 'Eight connectors, simulated today', ['Connector', 'Direction', 'Data', 'Schedule'], [
    ['Property system', 'In', 'Occupancy, ADR, segments, account production', 'Daily, 06:00'],
    ['Property system', 'Out', 'Rate codes, group blocks, rooming lists', 'On approval'],
    ['Banquet and catering', 'Both', 'Function spaces, holds, signed BEOs', 'Hourly'],
    ['Booking engine', 'In', 'Sessions, bookings, promo codes', 'Daily, 06:30'],
    ['Ads platforms', 'In', 'Spend and clicks', 'Daily, 07:00'],
    ['STR market report', 'In', 'Comp set occupancy and ADR', 'Monthly, day 5'],
    ['Review platforms', 'In', 'Reviews and scores', 'Hourly'],
    ['Finance', 'Both', 'Deposits, invoices, credit terms', 'Daily, 18:00']],
    widths=[3.4, 1.6, 6.4, 2.6], accent=1, note='Each live connection needs an account and access from its vendor.')

d.cards('Deployment', 'One image, two ways to run', [
    dict(tone='white', rows=[('head', 'Single service'), ('rule',), ('title', 'All modules in one process'),
                             ('text', 'One API container, one console container and PostgreSQL.'), ('foot', 'For one property or a small group')]),
    dict(tone='black', rows=[('head', 'Split services'), ('rule',), ('title', 'One process per module'),
                             ('text', 'NATS carries the events. Caddy routes each request.'), ('foot', 'For heavier load')])],
    sub='The business code is the same. Settings choose the mode.')

s, _ = d.bignum('Quality', '1,924', 'console tests pass', ['Rules tested,', '!screens opened.'], [
    ('Access', 'A refused attempt lands in the log'), ('Screens', 'Opened at 1440 and 375 pixels'),
    ('Missing data', 'Shows N/A, never a false zero'), ('Daily check', 'A second run changes nothing')],
    note='These rows cover part of the system scenarios U11 to U14 in the blueprint.',
    source='Vitest, whole WIT Hospitality console, 71 files, 21 December 2026.')
d.notes(s, 'Load tests and tests against live connectors have not run.')

d.columns('Status', ['What runs', 'today,', '!what comes', '!next.'], [
    [('label', 'Today'), ('title', 'The full flow in the console'), ('rule',), 'All 36 screens work with sample data.',
     'Excel import checks accounts and targets.', 'Managers change rules and permissions on screen.'],
    [('label', 'Next'), ('title', 'The live connections'), ('rule',), 'A sales service in the WIT Hospitality API.',
     'Ads, review, market report and finance feeds. The demo simulates them.', 'Scheduled reports sent by email.']])

d.timeline('Delivery Plan', 'Four months to go live', ['Month 1', 'Month 2', 'Month 3', 'Month 4'], [
    ('Foundation', 'Scope, sales database, staging', 1, 'Staging ready'),
    ('Sales core', 'Accounts, activities, pipeline', 2, 'Core on server'),
    ('Groups, contracts', 'Displacement, deposits, approvals', 3, 'Full flow'),
    ('Marketing, reports', 'Campaigns, alerts, email reports', 3, 'Reports sent'),
    ('Integrations', 'Connectors with vendor access', 4, 'First live feeds'),
    ('UAT and launch', 'Ten scenarios, training, data load', 4, 'Go live', True)],
    stat=('4 people', '1 PM, 2 fullstack engineers and 1 DevOps engineer'))

d.cards('The Team', 'Four people, four months', [
    dict(tone='white', rows=[('num', '1'), ('head', 'PM'), ('rule',), ('text', 'Scope, weekly demo, UAT with the sales team and vendor access.'), ('foot', 'Owns the plan')]),
    dict(tone='red', rows=[('num', '2'), ('head', 'Fullstack Engineer'), ('rule',), ('text', 'Sales service in Go, database, console connection and connectors.'), ('foot', 'Own the product')]),
    dict(tone='black', rows=[('num', '1'), ('head', 'DevOps'), ('rule',), ('text', 'Environments, releases, backups, monitoring and secrets.'), ('foot', 'Owns the servers')])])

d.steps('A Pilot', ['Start with', '!one sales team.'], [
    ('Import', 'Load accounts and targets from Excel.'), ('Set rules', 'Tiers, floors, limits and approvers.'),
    ('Run', 'Plan visits and log each result.'), ('Review', 'Meet each Monday on the dashboard.')],
    caption='Pilot dates and price are agreed with each property.', highlight=4)

d.closing('Make IT Happen', sub='WIT Hospitality Sales CRM, from lead to paid group.')

d.save(out)
print('saved', out)
