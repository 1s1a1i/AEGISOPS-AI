import {
  Activity,
  Brain,
  Database,
  FilePlus2,
  LayoutDashboard,
  MessageSquareCheck,
  SearchCheck,
} from 'lucide-react'

export const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview Dashboard',
    shortLabel: 'Overview',
    subtitle: 'Live SOC posture, severity analytics, and recent incident queue',
    icon: LayoutDashboard,
  },
  {
    id: 'submit',
    label: 'New Incident Submission',
    shortLabel: 'Submit Incident',
    subtitle: 'Ingest alerts via structured telemetry, JSON payload, or log file upload',
    icon: FilePlus2,
  },
  {
    id: 'analysis',
    label: 'Incident Analysis Results',
    shortLabel: 'AI Analysis',
    subtitle: 'Groq triage findings separated cleanly from observed facts and Hindsight matches',
    icon: SearchCheck,
  },
  {
    id: 'memory',
    label: 'Hindsight Memory Intel',
    shortLabel: 'Hindsight Memory',
    subtitle: 'Persistent cybersecurity memory recall, reflection synthesis, and outcome retention',
    icon: Brain,
  },
  {
    id: 'history',
    label: 'Historical Incident Records',
    shortLabel: 'History',
    subtitle: 'Searchable SQLite operational incident records and audit timelines',
    icon: Database,
  },
  {
    id: 'feedback',
    label: 'Analyst Feedback',
    shortLabel: 'Feedback',
    subtitle: 'Human-in-the-loop verification and confirmed root-cause retention',
    icon: MessageSquareCheck,
  },
  {
    id: 'health',
    label: 'System Health & Settings',
    shortLabel: 'Health & Settings',
    subtitle: 'Live Hindsight, Groq, and SQLite diagnostics and backend endpoint settings',
    icon: Activity,
  },
]
