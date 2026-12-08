import { Policy } from "../utils/types";

// Redesign (7 Dec 2026): rebalanced so every bill is the best choice under at least one measure
// and none is best under all of them; at most three rules per bill; five new bills that split
// the measures (especially NFI vs NPS for Levels 3 and 4). Checked with the audit script:
// rank agreement NFI–NPS −0.21 (was 0.90), NALS–NPS 0.68 (was 0.92); in simulated decks the
// best bill differs between L3 and L4 on 53% of turns.

export const availablePolicies: Policy[] = [
  // ==========================================
  // RAISING THE FLOOR (focus: the lowest LS)
  // ==========================================
  {
    id: "universal-credit-uplift",
    policyName: "Universal Credit Uplift",
    description: "A financial boost directly targeting the most deprived citizens, with some help for the lower-middle. Funded by higher taxes on those already doing well.",
    summary: "Raises Universal Credit for the poorest households. The worst-off gain most; the better-off pay through higher taxes.",
    specificRules: [
      { note: "Primary welfare payment increase", maxLS: 4.5, affectEveryone: false, proportion: 1.00, impact: 1.6 },
      { note: "Secondary boost to the lower-middle", minLS: 4.5, maxLS: 6.0, affectEveryone: false, proportion: 0.40, impact: 0.5 },
      { note: "Tax rise on the better-off", minLS: 7.0, affectEveryone: false, proportion: 0.85, impact: -0.5 }
    ]
  },
  {
    id: "wealth-tax",
    policyName: "Aggressive Wealth Tax",
    description: "A progressive tax that takes proportionally more from the wealthy, redistributing the revenue to fund services for those struggling.",
    summary: "Taxes large fortunes to fund services. Those struggling gain; the wealthy pay.",
    specificRules: [
      { note: "Heavy tax burden on the wealthy", minLS: 7.5, affectEveryone: false, proportion: 0.60, impact: -0.95 },
      { note: "Moderate tax burden on the middle", minLS: 5.0, maxLS: 7.5, affectEveryone: false, proportion: 0.40, impact: -0.35 },
      { note: "Service funding for the lowest earners", maxLS: 4.5, affectEveryone: false, proportion: 0.90, impact: 1.95 }
    ]
  },
  {
    id: "minimum-wage-surge",
    policyName: "Statutory Minimum Wage Hike",
    description: "Forces businesses to raise baseline pay. Lifts the lowest-paid and gives a little to the lower-middle, while squeezing the profits of the better-off.",
    summary: "Raises the legal minimum wage. The lowest-paid gain; the better-off's profits are squeezed.",
    specificRules: [
      { note: "Pay rise for the lowest earners", minLS: 2.0, maxLS: 4.5, affectEveryone: false, proportion: 1.00, impact: 1.3 },
      { note: "Wage compression boost to the lower-middle", minLS: 4.5, maxLS: 6.5, affectEveryone: false, proportion: 0.50, impact: 0.4 },
      { note: "Profit squeeze on the better-off", minLS: 7.5, affectEveryone: false, proportion: 0.85, impact: -0.6 }
    ]
  },
  {
    id: "social-housing-blitz",
    policyName: "Social Housing Expansion",
    description: "A state-funded building programme for affordable homes. Gives real stability to those at the very bottom, paid for by modest taxes on everyone else.",
    summary: "Builds affordable homes. Those at the very bottom gain stability; everyone else pays a little.",
    specificRules: [
      { note: "Priority housing for the most deprived", maxLS: 4.0, affectEveryone: false, proportion: 1.00, impact: 1.3 },
      { note: "Reduced rent pressure on the lower-middle", minLS: 4.0, maxLS: 6.0, affectEveryone: false, proportion: 0.40, impact: 0.35 },
      { note: "Tax drag on the middle and above", minLS: 6.0, affectEveryone: false, proportion: 0.60, impact: -0.25 }
    ]
  },
  {
    id: "universal-basic-income",
    policyName: "Universal Basic Income Pilot",
    description: "A guaranteed monthly income for all. Transformative at the bottom and helpful in the middle, funded by a heavy tax rise on the better-off.",
    summary: "Pays every citizen a monthly income. A big lift at the bottom and help in the middle; heavy taxes at the top.",
    specificRules: [
      { note: "Transformative income for the lowest earners", maxLS: 4.0, affectEveryone: true, proportion: 1.0, impact: 1.55 },
      { note: "Supplemental income for the middle", minLS: 4.0, maxLS: 7.0, affectEveryone: true, proportion: 1.0, impact: 0.6 },
      { note: "Heavy tax funding from the better-off", minLS: 7.0, affectEveryone: true, proportion: 1.0, impact: -0.7 }
    ]
  },
  // ==========================================
  // MAXIMISING THE AVERAGE (focus: broad / middle LS)
  // ==========================================
  {
    id: "middle-income-tax-cut",
    policyName: "Broad Tax Cut",
    description: "Cuts the basic tax rate for most people, with the biggest relief at the top, paid for by frozen welfare budgets that hit the worst-off hard.",
    summary: "Cuts the basic rate of tax. Most gain, the top most of all; the worst-off lose out as welfare is frozen.",
    specificRules: [
      { note: "Tax cut for middle earners", minLS: 5.0, maxLS: 8.5, affectEveryone: false, proportion: 0.90, impact: 0.6 },
      { note: "Tax cut for the highest earners", minLS: 8.5, affectEveryone: false, proportion: 0.90, impact: 0.7 },
      { note: "Frozen welfare budgets", maxLS: 5.0, affectEveryone: false, proportion: 0.95, impact: -1.6 }
    ]
  },
  {
    id: "corporate-deregulation",
    policyName: "Corporate Deregulation",
    description: "Removes compliance barriers to spur rapid growth. Heavily boosts the top end and mildly boosts the middle, but strips protections from the worst-off.",
    summary: "Scraps rules on business. The top gains a lot and the middle a little; the worst-off lose protections.",
    specificRules: [
      { note: "Major boost to top earners", minLS: 8.0, affectEveryone: false, proportion: 0.85, impact: 1.3 },
      { note: "Secondary boost from market growth", minLS: 5.5, maxLS: 8.0, affectEveryone: false, proportion: 0.60, impact: 0.4 },
      { note: "Erosion of low-income protections", maxLS: 5.0, affectEveryone: false, proportion: 0.90, impact: -0.8 }
    ]
  },
  {
    id: "infrastructure-bonds",
    policyName: "Special Enterprise Zones",
    description: "Launches high-yield regional business zones. Raises most people's prospects, but disrupts and displaces the communities at the bottom.",
    summary: "Sets up regional business zones. Most people's prospects rise; communities at the bottom are displaced.",
    specificRules: [
      { note: "Regional economic gains", minLS: 6.0, maxLS: 9.0, affectEveryone: false, proportion: 0.75, impact: 0.7 },
      { note: "Job spillover to the lower-middle", minLS: 4.0, maxLS: 6.0, affectEveryone: false, proportion: 0.40, impact: 0.3 },
      { note: "Disruption and gentrification at the bottom", maxLS: 4.5, affectEveryone: false, proportion: 0.80, impact: -0.75 }
    ]
  },
  // ==========================================
  // TARGETED INTERVENTIONS
  // ==========================================
  {
    id: "tuition-fee-abolition",
    policyName: "Abolish Higher Education Fees",
    description: "Wipes out student debt. A large gain for some graduates in the middle and a few at the top, funded by cuts that fall on the lowest earners.",
    summary: "Wipes out student debt. Some graduates gain a lot; the lowest earners pay through cuts.",
    specificRules: [
      { note: "Debt relief for middle-earning graduates", minLS: 4.5, maxLS: 7.5, affectEveryone: false, proportion: 0.30, impact: 1.6 },
      { note: "Debt relief for higher-earning graduates", minLS: 7.5, affectEveryone: false, proportion: 0.20, impact: 0.55 },
      { note: "Opportunity cost for the lowest earners", maxLS: 4.5, affectEveryone: false, proportion: 0.90, impact: -0.4 }
    ]
  },
  {
    id: "commuter-rail-subsidies",
    policyName: "Commuter Fare Hard Caps",
    description: "Caps rail season-ticket prices. Eases costs for many in the middle, paid for by diverting local bus funding and a small tax on top earners.",
    summary: "Caps rail season-ticket prices. Many in the middle gain; bus cuts and a small top tax pay for it.",
    specificRules: [
      { note: "Commuting cost relief for the middle", minLS: 5.0, maxLS: 8.0, affectEveryone: false, proportion: 0.70, impact: 0.9 },
      { note: "Infrastructure tax on top earners", minLS: 8.0, affectEveryone: false, proportion: 0.70, impact: -0.2 },
      { note: "Diverted local bus funding", maxLS: 4.5, affectEveryone: false, proportion: 0.95, impact: -0.6 }
    ]
  },
  {
    id: "healthcare-backlog-blitz",
    policyName: "Elective Surgery Backlog Drive",
    description: "Surges hospital funding to clear waiting lists. A big quality-of-life gain for a scattered few, paid for by taxes at the top and cuts to local services.",
    summary: "Funds hospitals to clear waiting lists. A scattered few patients gain a lot; the top and local services pay.",
    specificRules: [
      { note: "Health and mobility restored", maxLS: 8.0, affectEveryone: false, proportion: 0.20, impact: 1.85 },
      { note: "Tax cost on top earners", minLS: 8.0, affectEveryone: false, proportion: 0.85, impact: -0.4 },
      { note: "Cuts to local services", maxLS: 5.0, affectEveryone: false, proportion: 0.90, impact: -0.4 }
    ]
  },
  {
    id: "community-policing-surge",
    policyName: "Neighbourhood Policing Revival",
    description: "Puts officers back on the beat in high-crime areas. Makes life safer at the bottom and in the middle, funded by taxes on the better-off.",
    summary: "Puts police officers back on the beat. Life gets safer at the bottom and in the middle; the better-off pay.",
    specificRules: [
      { note: "Greater safety for the most vulnerable", maxLS: 4.5, affectEveryone: false, proportion: 1.00, impact: 1.1 },
      { note: "Safer streets for the middle", minLS: 4.5, maxLS: 7.0, affectEveryone: false, proportion: 0.60, impact: 0.5 },
      { note: "Tax funding from the better-off", minLS: 7.0, affectEveryone: false, proportion: 0.80, impact: -0.5 }
    ]
  },
  {
    id: "prescription-charge-exemption",
    policyName: "Universal Prescription Fee Exemptions",
    description: "Scraps prescription charges for everyone. Relief across the lower and middle distribution, funded by reallocating budgets from specialist care.",
    summary: "Scraps prescription charges. The lower and middle gain; specialist care is cut to pay for it.",
    specificRules: [
      { note: "Medicine cost relief for the lowest earners", maxLS: 4.5, affectEveryone: true, proportion: 1.0, impact: 0.95 },
      { note: "Medicine cost relief for the middle", minLS: 4.5, maxLS: 7.0, affectEveryone: true, proportion: 1.0, impact: 0.45 },
      { note: "Strain on specialist care", minLS: 7.0, affectEveryone: false, proportion: 0.80, impact: -0.4 }
    ]
  },
  // ==========================================
  // SPLITTING THE UTILITY MEASURES (redesign, 7 Dec 2026)
  // A: NFI yes, NPS no. Lift the bottom, paid for by a broad cost on the many above.
  // B: NPS yes, NFI no. Gains for many in the middle, paid for by cuts at the bottom.
  // C: NALS yes, NPS no. Big gains near the top, small losses across the middle.
  // ==========================================
  {
    id: "targeted-hardship-fund",
    policyName: "Targeted Hardship Fund",
    description: "Emergency support aimed squarely at those in hardship. Lifts the people at the bottom, paid for by a small levy on almost everyone else.",
    summary: "Emergency support for people in hardship. The bottom gains; almost everyone else pays a little.",
    specificRules: [
      { note: "Emergency support for those in hardship", maxLS: 4.5, affectEveryone: false, proportion: 1.00, impact: 1.3 },
      { note: "Broad levy on everyone else", minLS: 5.0, affectEveryone: false, proportion: 0.90, impact: -0.25 }
    ]
  },
  {
    id: "disability-benefit-restoration",
    policyName: "Disability Benefit Restoration",
    description: "Restores disability and sickness benefits that had been cut. A real lift for many on low incomes, funded by freezing tax thresholds for the middle.",
    summary: "Restores cut disability benefits. Many on low incomes gain; the middle pays through frozen tax thresholds.",
    specificRules: [
      { note: "Restored disability and sickness benefits", maxLS: 5.5, affectEveryone: false, proportion: 0.80, impact: 1.3 },
      { note: "Frozen tax thresholds for the middle", minLS: 5.5, maxLS: 8.5, affectEveryone: false, proportion: 0.80, impact: -0.35 }
    ]
  },
  {
    id: "working-families-tax-credit",
    policyName: "Working Families Tax Credit Reform",
    description: "Bigger tax credits for working households, funded by cutting out-of-work benefits. Many in the middle gain; those at the bottom lose out.",
    summary: "Gives tax credits to working families. Many in the middle gain, but those at the bottom lose out.",
    specificRules: [
      { note: "Tax credits for working households", minLS: 5.0, maxLS: 8.5, affectEveryone: false, proportion: 0.95, impact: 0.6 },
      { note: "Cuts to out-of-work benefits", minLS: 2.0, maxLS: 4.5, affectEveryone: false, proportion: 0.95, impact: -0.8 }
    ]
  },
  {
    id: "council-tax-rebate",
    policyName: "Council Tax Rebate",
    description: "A council tax rebate for most households, funded by cutting the local support services that those at the bottom depend on.",
    summary: "Gives most households a council tax rebate. Most gain a little; the bottom lose local services.",
    specificRules: [
      { note: "Council tax rebate for most households", minLS: 5.5, maxLS: 9.0, affectEveryone: false, proportion: 0.85, impact: 0.55 },
      { note: "Cuts to local support services", maxLS: 5.0, affectEveryone: false, proportion: 0.90, impact: -0.9 }
    ]
  },
  {
    id: "capital-gains-relief",
    policyName: "Capital Gains Relief",
    description: "Cuts tax on investment gains. A large boost for the better-off, paid for by cuts to services used by those on middle incomes.",
    summary: "Cuts tax on investment gains. The better-off gain a lot; middle incomes lose services.",
    specificRules: [
      { note: "Relief on investment gains", minLS: 7.5, maxLS: 9.5, affectEveryone: false, proportion: 0.85, impact: 1.3 },
      { note: "Service cuts for middle incomes", minLS: 4.0, maxLS: 6.5, affectEveryone: false, proportion: 0.90, impact: -0.6 }
    ]
  }
];
