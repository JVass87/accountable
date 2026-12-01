"""The fixed sample data of spec 3.11: a business that sells B2B software.

Every name is made up, and websites use the reserved `.example` domain. Dates are given
relative to the day the data is loaded, and placed so the rules hold on any day:

- open deals close a number of days from the load day;
- Won and Lost deals are placed by month (this month, last month...) and a day within it,
  never later than today; older ones are kept at least 31 days back, so exactly three Won
  and two Lost deals fall in the last 30 days, and at least one Won deal is this month;
- activities happen a number of days (or minutes) before now.
"""

from calendar import monthrange
from dataclasses import dataclass, field
from datetime import date, timedelta

# ---------- Teammates ----------


@dataclass(frozen=True)
class Teammate:
    id: str
    email: str
    full_name: str


# The made-up teammates of decision 11, with fixed made-up ids. They added and changed the
# sample records. They aren't Supabase accounts; in test mode the tests sign in as them.
TEAMMATES: list[Teammate] = [
    Teammate("00000000-0000-4000-8000-000000000001", "maya.ito@example.com", "Maya Ito"),
    Teammate("00000000-0000-4000-8000-000000000002", "jordan.hayes@example.com", "Jordan Hayes"),
    Teammate("00000000-0000-4000-8000-000000000003", "leo.martins@example.com", "Leo Martins"),
]


def teammate(n: int) -> Teammate:
    """The teammates in turn, so each adds some of every kind of record."""
    return TEAMMATES[n % len(TEAMMATES)]


# ---------- Organizations and contacts ----------


@dataclass(frozen=True)
class Org:
    key: str
    name: str
    industry: str
    domain: str
    notes: str | None = None


@dataclass(frozen=True)
class Person:
    key: str
    org: str
    name: str
    job_title: str
    status: str  # lead, qualified or customer
    has_phone: bool = True


ORGANIZATIONS: list[Org] = [
    Org(
        "harbor",
        "Harbor Point Health",
        "Healthcare",
        "harborpointhealth.example",
        "Regional hospital group with six sites. Replacing a patchwork of scheduling tools.",
    ),
    Org(
        "cobalt",
        "Cobalt Freight",
        "Logistics",
        "cobaltfreight.example",
        "Mid-size carrier, 400 trucks. Piloting fleet analytics on two depots.",
    ),
    Org(
        "larkspur", "Larkspur Learning", "Education", "larkspurlearning.example", "Private college with three campuses."
    ),
    Org(
        "tidewater",
        "Tidewater Credit Union",
        "Financial services",
        "tidewatercu.example",
        "Went live on mobile banking in November. Strong reference customer.",
    ),
    Org("juniper", "Juniper Row Hotels", "Hospitality", "juniperrow.example", "Boutique hotel chain, 14 properties."),
    Org("fernhill", "Fernhill Manufacturing", "Manufacturing", "fernhillmfg.example", None),
    Org(
        "meridian",
        "Meridian Logistics",
        "Logistics",
        "meridianlogistics.example",
        "Tracks customers in a shared spreadsheet today. Budget approved for Q1.",
    ),
    Org("saltmarsh", "Saltmarsh Media", "Media", "saltmarshmedia.example", None),
    Org(
        "oakline",
        "Oakline Legal",
        "Professional services",
        "oaklinelegal.example",
        "Security review is thorough. Expect a questionnaire with every deal.",
    ),
    Org(
        "bluestem",
        "Bluestem Retail",
        "Retail",
        "bluestemretail.example",
        "40 stores across the Midwest. Rolling out store systems in the new year.",
    ),
    Org("pinecrest", "Pinecrest Health Partners", "Healthcare", "pinecresthealth.example", None),
    Org("northgate", "Northgate Engineering", "Engineering", "northgateeng.example", None),
    Org("brightwater", "Brightwater Energy", "Energy", "brightwaterenergy.example", "Field teams in three states."),
    Org(
        "quarry",
        "Quarry Lane Construction",
        "Construction",
        "quarrylane.example",
        "Chose a cheaper tool last month. Worth a check-in next year.",
    ),
    Org(
        "silverbirch",
        "Silverbirch Insurance",
        "Financial services",
        "silverbirchins.example",
        "Met at the regional insurance summit.",
    ),
    Org("kestrel", "Kestrel Foods", "Food and beverage", "kestrelfoods.example", None),
    Org(
        "alder",
        "Alder & Finch Accounting",
        "Professional services",
        "alderfinch.example",
        "Referred by Isla Morgan at Oakline Legal.",
    ),
]

PEOPLE: list[Person] = [
    Person("priya", "harbor", "Priya Raman", "VP Operations", "customer"),
    Person("daniel", "harbor", "Daniel Okoro", "IT Director", "customer"),
    Person("megan", "harbor", "Megan Hale", "Procurement Manager", "lead", has_phone=False),
    Person("marcus", "cobalt", "Marcus Bell", "Head of Fleet", "qualified"),
    Person("yuki", "cobalt", "Yuki Tanaka", "Chief Financial Officer", "qualified"),
    Person("chris", "cobalt", "Chris Doyle", "Operations Analyst", "lead", has_phone=False),
    Person("tomas", "larkspur", "Tomás Reyes", "Chief Information Officer", "customer"),
    Person("ana", "larkspur", "Ana Kim", "Head of Student Services", "lead"),
    Person("ben", "larkspur", "Ben Carter", "Finance Director", "customer"),
    Person("lily", "larkspur", "Lily Brooks", "IT Manager", "lead", has_phone=False),
    Person("elena", "tidewater", "Elena Ortiz", "Chief Digital Officer", "customer"),
    Person("paul", "tidewater", "Paul Grant", "Compliance Lead", "qualified"),
    Person("sara", "tidewater", "Sara Lind", "Member Services Manager", "lead"),
    Person("lucia", "juniper", "Lucia Marsh", "Director of Operations", "qualified"),
    Person("owen", "juniper", "Owen Price", "General Manager", "lead"),
    Person("hugo", "juniper", "Hugo Lambert", "Revenue Manager", "lead", has_phone=False),
    Person("hannah", "fernhill", "Hannah Lowe", "Plant Systems Manager", "customer"),
    Person("victor", "fernhill", "Victor Stone", "Chief Operating Officer", "customer"),
    Person("jade", "fernhill", "Jade Wilson", "Procurement Lead", "lead"),
    Person("dana", "meridian", "Dana Whitfield", "Head of Operations", "qualified"),
    Person("raj", "meridian", "Raj Mehta", "Chief Technology Officer", "qualified"),
    Person("claire", "meridian", "Claire Dubois", "Finance Manager", "lead", has_phone=False),
    Person("nora", "saltmarsh", "Nora Feld", "Head of Content Operations", "customer"),
    Person("felix", "saltmarsh", "Felix Moreau", "Senior Producer", "lead"),
    Person("ivy", "saltmarsh", "Ivy Collins", "Finance Lead", "qualified"),
    Person("grace", "oakline", "Grace Liu", "Managing Partner", "qualified"),
    Person("henry", "oakline", "Henry Walsh", "IT Manager", "lead"),
    Person("isla", "oakline", "Isla Morgan", "Practice Manager", "customer"),
    Person("sam", "bluestem", "Sam Okafor", "Chief Operating Officer", "customer"),
    Person("mia", "bluestem", "Mia Fischer", "Store Systems Lead", "lead"),
    Person("noah", "bluestem", "Noah Bennett", "Finance Director", "qualified"),
    Person("zoe", "bluestem", "Zoe Adams", "Ecommerce Manager", "lead", has_phone=False),
    Person("amir", "pinecrest", "Amir Khan", "Director of IT", "customer"),
    Person("laura", "pinecrest", "Laura Chen", "Clinical Operations Lead", "qualified"),
    Person("tom", "pinecrest", "Tom Fletcher", "Procurement Officer", "lead"),
    Person("olivia", "northgate", "Olivia Park", "Head of Projects", "customer"),
    Person("ethan", "northgate", "Ethan Ross", "IT Lead", "lead"),
    Person("rosa", "brightwater", "Rosa Patel", "Field Operations Director", "customer"),
    Person("liam", "brightwater", "Liam O'Neill", "Operations Analyst", "lead", has_phone=False),
    Person("kate", "brightwater", "Kate Simmons", "Chief Financial Officer", "customer"),
    Person("jack", "quarry", "Jack Whitaker", "Operations Manager", "qualified"),
    Person("emma", "quarry", "Emma Lawson", "Site Systems Coordinator", "lead"),
    Person("martin", "silverbirch", "Martin Shaw", "Head of Claims", "lead"),
    Person("priyanka", "silverbirch", "Priyanka Das", "IT Director", "lead"),
    Person("rachel", "kestrel", "Rachel Moore", "Supply Chain Manager", "lead"),
    Person("diego", "kestrel", "Diego Alvarez", "Chief Financial Officer", "qualified"),
    Person("sophie", "alder", "Sophie Turner", "Partner", "lead"),
    Person("aaron", "alder", "Aaron Blake", "Office Manager", "lead", has_phone=False),
]

# ---------- Deals ----------


@dataclass(frozen=True)
class DealSpec:
    key: str
    name: str
    contact: str
    stage: str
    value: int
    # Open deals: days from the load day. Won and Lost: see `when`.
    close_in_days: int | None = None
    # Won and Lost: (months ago, day of month), or ("days", n) for n days ago.
    when: tuple[str | int, int] | None = None
    # The stages it went through, from New, ending at its current stage. None: straight up.
    path: tuple[str, ...] | None = None
    probability: int | None = None
    # When its last stage change happened, as (days ago, hour, minute), or ("min", minutes ago).
    last_move: tuple[str | int, int, int] | tuple[str, int] | None = None


DEALS: list[DealSpec] = [
    # New
    DealSpec("portal", "Patient portal licences", "priya", "new", 42_000, close_in_days=77),
    DealSpec("fleet", "Fleet analytics add-on", "marcus", "new", 18_500, close_in_days=54),
    DealSpec("campus2", "Campus licence, 2 years", "tomas", "new", 64_000, close_in_days=96, probability=10),
    DealSpec("tide_sub", "Platform subscription", "elena", "new", 36_000, close_in_days=90),
    DealSpec("juniper_impl", "Implementation services", "lucia", "new", 12_000, close_in_days=42),
    DealSpec("migration", "Data migration", "hannah", "new", 9_500, close_in_days=21),
    # Qualified
    DealSpec(
        "meridian_sub", "Platform subscription, 3 years", "dana", "qualified", 128_000, close_in_days=63, probability=30
    ),
    DealSpec("onboarding", "Onboarding and training", "nora", "qualified", 8_000, close_in_days=-7),
    DealSpec("vault", "Document vault licences", "grace", "qualified", 27_000, close_in_days=25),
    DealSpec("bluestem_analytics", "Analytics add-on", "sam", "qualified", 21_500, close_in_days=69),
    DealSpec("pinecrest_support", "Premium support renewal", "amir", "qualified", 15_000, close_in_days=18),
    DealSpec("seats", "50 additional seats", "olivia", "qualified", 30_000, close_in_days=48, last_move=(3, 11, 0)),
    # Proposal
    DealSpec(
        "cobalt_sub", "Platform subscription, 3 years", "marcus", "proposal", 185_000, close_in_days=56, probability=40
    ),
    DealSpec("harbor_impl", "Implementation services", "priya", "proposal", 56_000, close_in_days=33),
    DealSpec("larkspur_support", "Premium support", "tomas", "proposal", 14_500, close_in_days=-3),
    DealSpec("compliance", "Compliance module", "elena", "proposal", 44_000, close_in_days=14),
    DealSpec(
        "juniper_sub", "Platform subscription", "lucia", "proposal", 72_000, close_in_days=64, last_move=(1, 15, 10)
    ),
    DealSpec("field", "Field team licences", "rosa", "proposal", 38_000, close_in_days=22),
    # Negotiation
    DealSpec(
        "rollout", "Store rollout, 40 sites", "sam", "negotiation", 210_000, close_in_days=40, last_move=("min", 25)
    ),
    DealSpec("route", "Route planning licences", "dana", "negotiation", 96_000, close_in_days=7),
    DealSpec("oakline_impl", "Implementation services", "grace", "negotiation", 24_000, close_in_days=-8),
    DealSpec(
        "fernhill_sub",
        "Platform subscription, 2 years",
        "hannah",
        "negotiation",
        148_000,
        close_in_days=17,
        probability=90,
    ),
    DealSpec("northgate_support", "Premium support renewal", "olivia", "negotiation", 17_500, close_in_days=-2),
    DealSpec("pinecrest_analytics", "Analytics add-on", "amir", "negotiation", 33_000, close_in_days=12),
    # Won: three in the last 30 days, at least one this month, rising over the year
    DealSpec("banking", "Mobile banking licences", "elena", "won", 86_000, when=(0, 18)),
    DealSpec("saltmarsh_sub", "Platform subscription", "nora", "won", 48_000, when=(0, 6)),
    DealSpec("brightwater_impl", "Implementation services", "rosa", "won", 26_500, when=("days", 28)),
    DealSpec("pinecrest_sub", "Platform subscription, 3 years", "amir", "won", 70_000, when=(1, 9)),
    DealSpec("store_analytics", "Store analytics licences", "sam", "won", 78_000, when=(2, 22)),
    DealSpec("harbor_sub", "Platform subscription, 2 years", "priya", "won", 72_000, when=(3, 25)),
    DealSpec("northgate_impl", "Implementation and training", "olivia", "won", 40_000, when=(3, 11)),
    DealSpec("planning", "Production planning licences", "hannah", "won", 47_500, when=(4, 16)),
    DealSpec("campus1", "Campus licence, 1 year", "tomas", "won", 64_000, when=(5, 20)),
    DealSpec(
        "vault_pilot",
        "Document vault pilot",
        "isla",
        "won",
        23_000,
        when=(6, 27),
        path=("new", "proposal", "won"),
    ),
    DealSpec("harbor_support", "Premium support, 2 years", "daniel", "won", 35_000, when=(6, 8)),
    DealSpec("finance", "Finance module", "ben", "won", 36_000, when=(7, 19)),
    DealSpec("fernhill_first", "Platform subscription", "victor", "won", 42_000, when=(8, 12)),
    DealSpec(
        "brightwater_onboarding",
        "Onboarding services",
        "kate",
        "won",
        18_500,
        when=(9, 24),
        path=("new", "qualified", "proposal", "won"),
    ),
    DealSpec("northgate_sub", "Platform subscription", "olivia", "won", 31_000, when=(10, 15)),
    DealSpec("tide_pilot", "Pilot licences", "elena", "won", 24_000, when=(11, 10)),
    # Lost: two in the last 30 days, lost from different stages. Two were lost from each
    # stage, so the funnel shows mockup 3's figures: $2,342,500 at New down to $741,500 Won.
    DealSpec(
        "juniper_analytics",
        "Analytics add-on",
        "lucia",
        "lost",
        19_000,
        when=("days", 14),
        path=("new", "qualified", "proposal", "negotiation", "lost"),
    ),
    DealSpec(
        "quarry_licences",
        "Project licences",
        "jack",
        "lost",
        54_000,
        when=("days", 25),
        path=("new", "qualified", "proposal", "lost"),
    ),
    DealSpec(
        "warehouse",
        "Data warehouse add-on",
        "yuki",
        "lost",
        32_000,
        when=(1, 20),
        path=("new", "qualified", "lost"),
    ),
    DealSpec("guest_app", "Guest app licences", "owen", "lost", 15_000, when=(2, 5), path=("new", "lost")),
    DealSpec("scheduling", "Clinic scheduling module", "laura", "lost", 12_500, when=(4, 23), path=("new", "lost")),
    DealSpec(
        "quarry_sub",
        "Platform subscription",
        "jack",
        "lost",
        96_000,
        when=(6, 14),
        path=("new", "qualified", "proposal", "negotiation", "lost"),
    ),
    DealSpec("reporting", "Reporting add-on", "raj", "lost", 9_000, when=(8, 9), path=("new", "qualified", "lost")),
    DealSpec(
        "mobile_app",
        "Mobile app licences",
        "zoe",
        "lost",
        14_000,
        when=(10, 26),
        path=("new", "qualified", "proposal", "lost"),
    ),
]

# ---------- Activities ----------


@dataclass(frozen=True)
class ActivitySpec:
    """An activity on a contact (`contact`) or a deal (`deal`)."""

    kind: str
    description: str
    contact: str | None = None
    deal: str | None = None
    # (days ago, hour, minute) in local time, or ("min", n) for n minutes ago.
    at: tuple[str | int, int] | tuple[int, int, int] = (7, 10, 0)
    follow_up_in_days: int | None = None
    done: bool = False


# The ten newest entries, with the stage changes set in DEALS (spec 3.10, Recent activity).
RECENT: list[ActivitySpec] = [
    ActivitySpec(
        "call", "Walked the COO through the rollout plan. They want pricing per site.", contact="sam", at=("min", 62)
    ),
    ActivitySpec("email", "Sent the order form back for countersignature.", deal="northgate_support", at=("min", 185)),
    ActivitySpec("note", "Procurement asked for a three-year price lock.", deal="fernhill_sub", at=(1, 16, 20)),
    ActivitySpec(
        "call", "Intro call. They track customers in a shared spreadsheet today.", contact="dana", at=(2, 14, 30)
    ),
    ActivitySpec(
        "email", "Shared the security overview and data processing terms.", deal="oakline_impl", at=(2, 10, 5)
    ),
    ActivitySpec("note", "Budget approved for Q1. Decision expected mid-January.", deal="meridian_sub", at=(4, 16, 45)),
    ActivitySpec("call", "Checked in after go-live. Happy with onboarding so far.", contact="elena", at=(5, 9, 40)),
]

# Follow-ups: 4 overdue, 2 due today, 8 coming up over the next three weeks, and 6 done.
FOLLOW_UPS: list[ActivitySpec] = [
    ActivitySpec("call", "Call about the revised proposal", contact="priya", at=(9, 10, 0), follow_up_in_days=-4),
    ActivitySpec(
        "email",
        "Send answers to the security questionnaire",
        deal="oakline_impl",
        at=(10, 15, 30),
        follow_up_in_days=-3,
    ),
    ActivitySpec("call", "Ask for pilot feedback", contact="marcus", at=(11, 9, 15), follow_up_in_days=-2),
    ActivitySpec(
        "note", "Chase the countersigned order form", deal="northgate_support", at=(12, 16, 0), follow_up_in_days=-1
    ),
    ActivitySpec("note", "Send per-site pricing", deal="rollout", at=(8, 13, 0), follow_up_in_days=0),
    ActivitySpec("email", "Book the onboarding kickoff", contact="elena", at=(6, 11, 0), follow_up_in_days=0),
    ActivitySpec("note", "Demo for the finance team", deal="meridian_sub", at=(13, 14, 0), follow_up_in_days=3),
    ActivitySpec("email", "Send the add-on quote", deal="pinecrest_analytics", at=(14, 10, 30), follow_up_in_days=4),
    ActivitySpec("call", "Set up a reference call", deal="fernhill_sub", at=(15, 12, 0), follow_up_in_days=5),
    ActivitySpec("note", "Intro call with the IT lead", contact="tomas", at=(16, 9, 0), follow_up_in_days=6),
    ActivitySpec("email", "Confirm field team numbers", deal="field", at=(17, 15, 0), follow_up_in_days=7),
    ActivitySpec("note", "Follow up on the compliance demo", deal="compliance", at=(18, 11, 30), follow_up_in_days=11),
    ActivitySpec("call", "Check budget timing", contact="grace", at=(19, 16, 15), follow_up_in_days=13),
    ActivitySpec("note", "Quarterly check-in", contact="nora", at=(20, 10, 0), follow_up_in_days=18),
    ActivitySpec(
        "call",
        "Send the signed order form to finance",
        deal="banking",
        at=(24, 11, 0),
        follow_up_in_days=-20,
        done=True,
    ),
    ActivitySpec(
        "email",
        "Share the implementation timeline",
        deal="harbor_impl",
        at=(30, 14, 0),
        follow_up_in_days=-25,
        done=True,
    ),
    ActivitySpec(
        "note", "Book a demo with the clinical team", contact="laura", at=(35, 9, 30), follow_up_in_days=-30, done=True
    ),
    ActivitySpec(
        "call", "Confirm seat numbers for the renewal", deal="seats", at=(40, 15, 0), follow_up_in_days=-33, done=True
    ),
    ActivitySpec(
        "email",
        "Send the case study from Tidewater",
        contact="marcus",
        at=(44, 10, 0),
        follow_up_in_days=-38,
        done=True,
    ),
    ActivitySpec(
        "note", "Agree the go-live date", deal="saltmarsh_sub", at=(50, 13, 30), follow_up_in_days=-45, done=True
    ),
]

# Everyday notes, calls and emails over the past 90 days, by who or what they're on.
CONTACT_NOTES: dict[str, tuple[str, str]] = {
    "daniel": ("call", "Talked through the single sign-on setup. Their team will test it next week."),
    "megan": ("email", "Sent our standard terms and the security pack for procurement."),
    "yuki": ("call", "Wants to see the total cost over three years before going further."),
    "chris": ("note", "Asked for a sandbox account to try the reporting."),
    "ana": ("email", "Introduced ourselves after the open day. Interested in the student portal."),
    "ben": ("call", "Happy with the finance module. Asked about adding budgeting next year."),
    "lily": ("note", "Prefers email. Usually replies on Fridays."),
    "paul": ("call", "Went through the audit trail features for the compliance review."),
    "sara": ("email", "Sent the member services overview she asked for."),
    "owen": ("note", "Lost the guest app deal on price. Keep in touch for the spring budget."),
    "hugo": ("email", "Shared the revenue reporting one-pager."),
    "victor": ("call", "Quarterly review. Uptime and support both rated well."),
    "jade": ("email", "Sent the price list for additional plant licences."),
    "raj": ("call", "Technical deep dive on the API. Wants webhooks for shipment events."),
    "claire": ("note", "Handles invoicing. Needs purchase order numbers on every invoice."),
    "felix": ("email", "Sent the content workflow demo recording."),
    "ivy": ("call", "Confirmed the invoice schedule for the platform subscription."),
    "henry": ("note", "Owns the security questionnaire on their side."),
    "isla": ("call", "Glad with the pilot. Referred us to Alder & Finch."),
    "mia": ("email", "Sent store hardware requirements for the rollout."),
    "noah": ("call", "Wants the analytics add-on priced per store."),
    "zoe": ("note", "Ecommerce replatforming first; revisit mobile in a year."),
    "laura": ("call", "Clinical team liked the scheduling demo but chose to wait."),
    "tom": ("email", "Sent the vendor registration form back."),
    "ethan": ("call", "Checked the IT requirements for the extra seats."),
    "liam": ("note", "Runs the field reports. Good person for a reference call."),
    "kate": ("call", "Renewal looks safe. Budget confirmed for next year."),
    "jack": ("call", "They chose a cheaper tool for now. Open to a check-in next year."),
    "emma": ("email", "Sent the site reporting overview."),
    "martin": ("call", "Met at the insurance summit. Claims team spends hours on spreadsheets."),
    "priyanka": ("email", "Sent the integration guide for their policy system."),
    "rachel": ("call", "Discovery call. Supply chain visibility is their main pain."),
    "diego": ("note", "Budget cycle starts in March. Good time for a proposal."),
    "sophie": ("email", "Thanked her for the referral call and shared pricing."),
    "aaron": ("note", "Office manager. Books the meetings for the partners."),
    "olivia": ("call", "Planning the next phase of projects for spring."),
    "rosa": ("email", "Sent the field team rollout checklist."),
    "amir": ("note", "Prefers short demos. Bring the analytics dashboards."),
}

DEAL_NOTES: dict[str, tuple[str, str]] = {
    "portal": ("call", "First call about patient portal licences. Around 3,000 staff users."),
    "fleet": ("email", "Sent the fleet analytics brochure and a short video."),
    "campus2": ("note", "Two-year term would replace the current one-year licence."),
    "tide_sub": ("call", "Scoping the wider platform after the mobile banking go-live."),
    "juniper_impl": ("note", "Implementation depends on the platform subscription going ahead."),
    "migration": ("email", "Asked for a sample export from their current system."),
    "onboarding": ("call", "Training dates slipped. Waiting for their new starters."),
    "vault": ("email", "Sent the document vault pricing for 40 users."),
    "bluestem_analytics": ("call", "Analytics would follow the store rollout."),
    "pinecrest_support": ("note", "Support renewal due before year end."),
    "cobalt_sub": ("call", "Pricing review with their CFO. They asked for a discount on year one."),
    "harbor_impl": ("note", "Implementation proposal sent with a 12-week plan."),
    "larkspur_support": ("email", "Proposal sent. Waiting on the finance director's sign-off."),
    "juniper_sub": ("email", "Sent the proposal with per-property pricing."),
    "route": ("call", "Negotiating the term length. They want two years, not three."),
    "pinecrest_analytics": ("note", "Clinical analytics team is keen. Legal review next."),
}

# ---------- Dates ----------


def days_in_month(day: date) -> int:
    return monthrange(day.year, day.month)[1]


def first_of_month(today: date, months_ago: int) -> date:
    index = today.year * 12 + today.month - 1 - months_ago
    return date(index // 12, index % 12 + 1, 1)


def closed_on(today: date, when: tuple[str | int, int]) -> date:
    """The close date of a Won or Lost deal, never later than today."""
    kind, n = when
    if kind == "days":
        return today - timedelta(days=n)
    first = first_of_month(today, int(kind))
    day = first.replace(day=min(n, days_in_month(first)))
    if kind == 0:
        return min(day, today)
    # Older deals stay out of the last 30 days, whatever day the data is loaded.
    return min(day, today - timedelta(days=31))


@dataclass
class Loaded:
    """Keys to ids, filled in as the data is loaded."""

    organizations: dict[str, int] = field(default_factory=dict)
    contacts: dict[str, int] = field(default_factory=dict)
    deals: dict[str, int] = field(default_factory=dict)
