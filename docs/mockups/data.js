// Sample data shared by the three mockups, so their figures agree.
// Today is Friday, November 27, 2026. The numbers follow the definitions in docs/spec.md.

window.MOCK = (() => {
  const today = 'Friday, November 27, 2026';

  const stages = [
    { key: 'new', name: 'New', prob: 5, color: '#CDD8DB', mark: '#9DB4BB', tint: '#E8EEF0' },
    { key: 'qualified', name: 'Qualified', prob: 20, color: '#118AB2', mark: '#118AB2', tint: '#DCEFF6' },
    { key: 'proposal', name: 'Proposal', prob: 50, color: '#FFC145', mark: '#FFC145', tint: '#FFF2D6' },
    { key: 'negotiation', name: 'Negotiation', prob: 80, color: '#F78C6B', mark: '#F78C6B', tint: '#FEE7DF' },
    { key: 'won', name: 'Won', prob: 100, color: '#06D6A0', mark: '#06D6A0', tint: '#D6F7ED' },
    { key: 'lost', name: 'Lost', prob: 0, color: '#073B4C', mark: '#073B4C', tint: '#DDE5E8' },
  ];

  const d = (stage, name, org, contact, value, close, late = false) => ({ stage, name, org, contact, value, close, late });

  const deals = [
    d('new', 'Patient portal licences', 'Harbor Point Health', 'PR', 42000, 'Feb 12, 2027'),
    d('new', 'Fleet analytics add-on', 'Cobalt Freight', 'MB', 18500, 'Jan 20, 2027'),
    d('new', 'Campus licence, 2 years', 'Larkspur Learning', 'TR', 64000, 'Mar 3, 2027'),
    d('new', 'Platform subscription', 'Tidewater Credit Union', 'EO', 36000, 'Feb 25, 2027'),
    d('new', 'Implementation services', 'Juniper Row Hotels', 'LM', 12000, 'Jan 8, 2027'),
    d('new', 'Data migration', 'Fernhill Manufacturing', 'HL', 9500, 'Dec 18, 2026'),

    d('qualified', 'Platform subscription, 3 years', 'Meridian Logistics', 'DW', 128000, 'Jan 29, 2027'),
    d('qualified', 'Onboarding and training', 'Saltmarsh Media', 'NF', 8000, 'Nov 20, 2026', true),
    d('qualified', 'Document vault licences', 'Oakline Legal', 'GL', 27000, 'Dec 22, 2026'),
    d('qualified', 'Analytics add-on', 'Bluestem Retail', 'SO', 21500, 'Feb 4, 2027'),
    d('qualified', 'Premium support renewal', 'Pinecrest Health Partners', 'AK', 15000, 'Dec 15, 2026'),
    d('qualified', '50 additional seats', 'Northgate Engineering', 'OP', 30000, 'Jan 14, 2027'),

    d('proposal', 'Platform subscription, 3 years', 'Cobalt Freight', 'MB', 185000, 'Jan 22, 2027'),
    d('proposal', 'Implementation services', 'Harbor Point Health', 'PR', 56000, 'Dec 30, 2026'),
    d('proposal', 'Premium support', 'Larkspur Learning', 'TR', 14500, 'Nov 24, 2026', true),
    d('proposal', 'Compliance module', 'Tidewater Credit Union', 'EO', 44000, 'Dec 11, 2026'),
    d('proposal', 'Platform subscription', 'Juniper Row Hotels', 'LM', 72000, 'Jan 30, 2027'),
    d('proposal', 'Field team licences', 'Brightwater Energy', 'RP', 38000, 'Dec 19, 2026'),

    d('negotiation', 'Store rollout, 40 sites', 'Bluestem Retail', 'SO', 210000, 'Jan 6, 2027'),
    d('negotiation', 'Route planning licences', 'Meridian Logistics', 'DW', 96000, 'Dec 4, 2026'),
    d('negotiation', 'Implementation services', 'Oakline Legal', 'GL', 24000, 'Nov 19, 2026', true),
    d('negotiation', 'Platform subscription, 2 years', 'Fernhill Manufacturing', 'HL', 148000, 'Dec 14, 2026'),
    d('negotiation', 'Premium support renewal', 'Northgate Engineering', 'OP', 17500, 'Nov 25, 2026', true),
    d('negotiation', 'Analytics add-on', 'Pinecrest Health Partners', 'AK', 33000, 'Dec 9, 2026'),

    d('won', 'Mobile banking licences', 'Tidewater Credit Union', 'EO', 86000, 'Nov 18, 2026'),
    d('won', 'Platform subscription', 'Saltmarsh Media', 'NF', 48000, 'Nov 6, 2026'),
    d('won', 'Implementation services', 'Brightwater Energy', 'RP', 26500, 'Oct 30, 2026'),

    d('lost', 'Analytics add-on', 'Juniper Row Hotels', 'LM', 19000, 'Nov 13, 2026'),
    d('lost', 'Project licences', 'Quarry Lane Construction', 'JW', 54000, 'Nov 2, 2026'),
  ];

  const columns = stages.map((s) => {
    const cards = deals.filter((x) => x.stage === s.key);
    const total = cards.reduce((a, x) => a + x.value, 0);
    return { ...s, cards, total, expected: (total * s.prob) / 100 };
  });
  const open = columns.slice(0, 4);
  const pipeline = {
    total: open.reduce((a, c) => a + c.total, 0),
    expected: open.reduce((a, c) => a + c.expected, 0),
    count: open.reduce((a, c) => a + c.cards.length, 0),
  };

  // The last 12 months, by month of close date.
  const months = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
  const monthsFull = ['December 2025', 'January 2026', 'February 2026', 'March 2026', 'April 2026', 'May 2026', 'June 2026', 'July 2026', 'August 2026', 'September 2026', 'October 2026', 'November 2026'];
  const revenueWon = [24000, 31000, 18500, 42000, 36000, 58000, 64000, 47500, 112000, 78000, 96500, 134000];
  const wonCount = [1, 1, 1, 1, 1, 2, 1, 1, 2, 1, 2, 2];
  const lostCount = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 2];

  const kpis = {
    wonThisMonth: 134000,
    wonLastMonth: 96500,
    wonDealsThisMonth: 2,
    openPipeline: pipeline.total,
    openDeals: pipeline.count,
    expected: pipeline.expected,
    winRate: 56,
    winRateWon: 5,
    winRateClosed: 9,
  };

  // Value that reached each stage, across all 48 deals.
  const funnel = [
    { key: 'new', name: 'New', value: 2342500, deals: 48, share: null },
    { key: 'qualified', name: 'Qualified', value: 2133000, deals: 40, share: 91 },
    { key: 'proposal', name: 'Proposal', value: 1862500, deals: 32, share: 87 },
    { key: 'negotiation', name: 'Negotiation', value: 1385000, deals: 24, share: 74 },
    { key: 'won', name: 'Won', value: 741500, deals: 16, share: 54 },
  ];

  const f = (group, text, on, date, when) => ({ group, text, on, date, when });
  const followUps = [
    f('overdue', 'Call about the revised proposal', 'Priya Raman · Harbor Point Health', 'Nov 23', '4 days overdue'),
    f('overdue', 'Send answers to the security questionnaire', 'Implementation services · Oakline Legal', 'Nov 24', '3 days overdue'),
    f('overdue', 'Ask for pilot feedback', 'Marcus Bell · Cobalt Freight', 'Nov 25', '2 days overdue'),
    f('overdue', 'Chase the countersigned order form', 'Premium support renewal · Northgate Engineering', 'Nov 26', '1 day overdue'),
    f('today', 'Send per-site pricing', 'Store rollout, 40 sites · Bluestem Retail', 'Nov 27', 'Due today'),
    f('today', 'Book the onboarding kickoff', 'Elena Ortiz · Tidewater Credit Union', 'Nov 27', 'Due today'),
    f('upcoming', 'Demo for the finance team', 'Platform subscription, 3 years · Meridian Logistics', 'Nov 30', 'Due in 3 days'),
    f('upcoming', 'Send the add-on quote', 'Analytics add-on · Pinecrest Health Partners', 'Dec 1', 'Due in 4 days'),
    f('upcoming', 'Set up a reference call', 'Platform subscription, 2 years · Fernhill Manufacturing', 'Dec 2', 'Due in 5 days'),
    f('upcoming', 'Intro call with the IT lead', 'Tomás Reyes · Larkspur Learning', 'Dec 3', 'Due in 6 days'),
    f('upcoming', 'Confirm field team numbers', 'Field team licences · Brightwater Energy', 'Dec 4', 'Due in 7 days'),
    f('upcoming', 'Follow up on the compliance demo', 'Compliance module · Tidewater Credit Union', 'Dec 8', 'Due in 11 days'),
    f('upcoming', 'Check budget timing', 'Grace Liu · Oakline Legal', 'Dec 10', 'Due in 13 days'),
    f('upcoming', 'Quarterly check-in', 'Nora Feld · Saltmarsh Media', 'Dec 15', 'Due in 18 days'),
  ];

  const a = (type, text, on, ago) => ({ type, text, on, ago });
  const activity = [
    a('stage', 'Moved from Proposal to Negotiation', 'Store rollout, 40 sites · Bluestem Retail', '25 min ago'),
    a('call', 'Walked the COO through the rollout plan. They want pricing per site.', 'Sam Okafor · Bluestem Retail', '1 hour ago'),
    a('email', 'Sent the order form back for countersignature.', 'Premium support renewal · Northgate Engineering', '3 hours ago'),
    a('note', 'Procurement asked for a three-year price lock.', 'Platform subscription, 2 years · Fernhill Manufacturing', 'Yesterday'),
    a('stage', 'Moved from Qualified to Proposal', 'Platform subscription · Juniper Row Hotels', 'Yesterday'),
    a('call', 'Intro call. They track customers in a shared spreadsheet today.', 'Dana Whitfield · Meridian Logistics', '2 days ago'),
    a('email', 'Shared the security overview and data processing terms.', 'Implementation services · Oakline Legal', '2 days ago'),
    a('stage', 'Moved from New to Qualified', '50 additional seats · Northgate Engineering', '3 days ago'),
    a('note', 'Budget approved for Q1. Decision expected mid-January.', 'Platform subscription, 3 years · Meridian Logistics', '4 days ago'),
    a('call', 'Checked in after go-live. Happy with onboarding so far.', 'Elena Ortiz · Tidewater Credit Union', '5 days ago'),
  ];

  const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const usdShort = (n) => {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'k';
    return '$' + n;
  };

  const paths = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  };
  const icon = (name, size = 18, stroke = 2) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

  const nav = [
    { key: 'dashboard', name: 'Dashboard' },
    { key: 'organizations', name: 'Organizations' },
    { key: 'contacts', name: 'Contacts' },
    { key: 'deals', name: 'Deals' },
    { key: 'pipeline', name: 'Pipeline' },
  ];

  // A smooth line through points that never overshoots them (monotone cubic).
  const smoothPath = (pts) => {
    const n = pts.length;
    const dx = [], dy = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    let p = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      p += ` C${pts[i][0] + h},${pts[i][1] + h * t[i]} ${pts[i + 1][0] - h},${pts[i + 1][1] - h * t[i + 1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
    }
    return p;
  };

  // Show one screen when the address ends in #dashboard or #pipeline (used for the screenshots).
  const only = location.hash.slice(1);
  if (only) document.documentElement.dataset.only = only;

  return { today, stages, deals, columns, pipeline, months, monthsFull, revenueWon, wonCount, lostCount, kpis, funnel, followUps, activity, usd, usdShort, icon, nav, smoothPath };
})();
