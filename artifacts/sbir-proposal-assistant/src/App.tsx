import { useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  FilePenLine,
  Filter,
  Globe2,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Search,
  Send,
  Settings2,
  Sparkles,
  Target,
  UserRound,
  X,
} from "lucide-react";
import {
  getGetOpportunityQueryKey,
  getListDraftsQueryKey,
  useCreateDraft,
  useGenerateTtaDocument,
  useGenerateTtaSection,
  useGetCompanyProfile,
  useGetOpportunity,
  useHealthCheck,
  useListDrafts,
  useListOpportunities,
  useSaveCompanyProfile,
  useUpdateDraft,
} from "@workspace/api-client-react";
import { Link, Route, Switch, useLocation, useParams, Router as WouterRouter } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import "./index.css";

const queryClient = new QueryClient();

type Opportunity = {
  id: string;
  agency: string;
  topic: string;
  title: string;
  companyName: string;
  phase: string;
  deadline: string;
  awardCeiling: number;
  matchScore: number;
  tags: string[];
  summary: string;
  url: string;
  status?: string;
};

type DraftSection = { id: string; label: string; content: string; completion: number };
type Draft = {
  id: string;
  opportunityId: string;
  opportunityTitle: string;
  status: string;
  updatedAt: string;
  sections: DraftSection[];
};

const agencyColors: Record<string, string> = {
  NIH: "agency-nih",
  DARPA: "agency-darpa",
  NASA: "agency-nasa",
  DOE: "agency-doe",
  NSF: "agency-nsf",
  DOD: "agency-dod",
};

function formatDate(value: string) {
  if (!value) return "Date pending";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function formatMoney(value: number) {
  if (!value) return "Not listed";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "RS";
}

function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: health } = useHealthCheck();
  const isHome = location === "/";
  const navItems = [
    { href: "/", label: "Discover opportunities", icon: Search },
    { href: "/profile", label: "Company profile", icon: UserRound },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><span>SB</span><span>IR</span></div>
          <div>
            <div className="brand-name">Grantline</div>
            <div className="brand-caption">Proposal workspace</div>
          </div>
          <button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu" data-testid="button-close-menu"><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="company-avatar">R</div>
          <div className="workspace-copy"><strong>Radian Systems</strong><span>Workspace</span></div>
          <ChevronDown size={15} />
        </div>
        <div className="sidebar-label">Workspace</div>
        <nav className="main-nav">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`nav-link ${location === href ? "nav-link-active" : ""}`} data-testid={`link-${href === "/" ? "discover" : "profile"}`}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {href === "/" && <span className="nav-pulse" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-label drafts-label">Your drafts</div>
        <DraftNav onNavigate={() => setMobileOpen(false)} />
        <div className="sidebar-footer">
          <div className="help-card">
            <div className="help-icon"><Lightbulb size={15} /></div>
            <div><strong>Need a second pair of eyes?</strong><span>Review your profile match</span></div>
          </div>
          <Link href="/profile" className="profile-mini" data-testid="link-sidebar-profile">
            <div className="profile-mini-avatar">RS</div>
            <div><strong>Radian Systems</strong><span>Company settings</span></div>
            <Settings2 size={15} />
          </Link>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" data-testid="button-scrim" />}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu" data-testid="button-open-menu"><Menu size={21} /></button>
          <div className="breadcrumb">
            <span>Grantline</span><ChevronRight size={14} /><strong>{isHome ? "Discover" : location.startsWith("/opportunities") ? "Opportunity" : location.startsWith("/drafts") ? "Proposal draft" : "Company profile"}</strong>
          </div>
          <div className="topbar-actions">
            <div className="status-dot"><span />{health?.status ? "Workspace online" : "Connecting to workspace"}</div>
            <button className="icon-button" aria-label="Open help" onClick={() => window.alert("Grantline support is available through your workspace administrator.")} data-testid="button-help"><BookOpen size={18} /></button>
            <div className="top-avatar">RS</div>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

function DraftNav({ onNavigate }: { onNavigate: () => void }) {
  const { data: drafts, isLoading } = useListDrafts();
  const list = (drafts as Draft[] | undefined) ?? [];
  if (isLoading) return <div className="draft-nav-loading"><span /><span /></div>;
  if (!list.length) return <div className="draft-empty-nav">Your saved drafts will appear here.</div>;
  return (
    <div className="draft-nav-list">
      {list.slice(0, 3).map((draft) => (
        <Link href={`/drafts/${draft.id}`} key={draft.id} onClick={onNavigate} className="draft-nav-item" data-testid={`link-draft-${draft.id}`}>
          <FilePenLine size={15} /><span>{draft.opportunityTitle}</span><ChevronRight size={13} />
        </Link>
      ))}
    </div>
  );
}

function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="page-intro">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{children}</div>
    </div>
  );
}

function ScorePill({ score }: { score: number }) {
  const tone = score >= 85 ? "score-high" : score >= 70 ? "score-mid" : "score-low";
  return <span className={`score-pill ${tone}`}><span className="score-dot" />{score}% match</span>;
}

function OpportunityCard({ opportunity }: { opportunity: Opportunity }) {
  return (
    <Link href={`/opportunities/${opportunity.id}`} className="opportunity-card" data-testid={`card-opportunity-${opportunity.id}`}>
      <div className="opportunity-card-top">
        <span className={`agency-badge ${agencyColors[opportunity.agency] ?? "agency-default"}`}>{opportunity.agency}</span>
        <ScorePill score={opportunity.matchScore} />
      </div>
      <div className="opportunity-card-body">
        <div className="topic-line">{opportunity.companyName} · {opportunity.topic || "SBIR / STTR award"}</div>
        <h3>{opportunity.title}</h3>
        <p>{opportunity.summary || "Review this awarded technology as a possible Phase II continuation and transition candidate."}</p>
      </div>
      <div className="opportunity-card-meta">
        <div><span className="meta-label">Award date</span><strong>{formatDate(opportunity.deadline)}</strong></div>
        <div><span className="meta-label">Award amount</span><strong>{formatMoney(opportunity.awardCeiling)}</strong></div>
        <ArrowUpRight size={17} className="card-arrow" />
      </div>
      <div className="tag-row">{(opportunity.tags ?? []).slice(0, 3).map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>
    </Link>
  );
}

function SkeletonCards() {
  return <div className="opportunity-grid">{[1, 2, 3, 4].map((item) => <div className="skeleton-card" key={item}><span /><i /><b /><em /><small /></div>)}</div>;
}

function SearchPrompt() {
  return (
    <div className="search-prompt">
      <div className="search-prompt-icon"><Search size={32} /></div>
      <h3>Search the SBIR/STTR award record</h3>
      <p>Type a company name, technology, agency, or topic keyword above to find awarded programs eligible for Phase II continuation.</p>
      <div className="search-prompt-hints">
        <span className="tag">Edge AI</span>
        <span className="tag">Autonomous systems</span>
        <span className="tag">Grid resilience</span>
        <span className="tag">DOE</span>
        <span className="tag">Navy</span>
      </div>
    </div>
  );
}

function Home() {
  const [query, setQuery] = useState("");
  const [agency, setAgency] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("match");
  const [showFilters, setShowFilters] = useState(false);

  const hasSearch = query.trim().length > 0 || agency.length > 0 || status.length > 0;
  const params = useMemo(() => ({ q: query || undefined, agency: agency || undefined, status: status || undefined, limit: 50 }), [query, agency, status]);
  const { data, isLoading, isError, refetch } = useListOpportunities(params, { query: { enabled: hasSearch, queryKey: ["opportunities", params] } });
  const { data: drafts } = useListDrafts();
  const opportunities = useMemo(() => {
    const items = [...(((data as Opportunity[] | undefined) ?? []))];
    return items.sort((a, b) => sort === "deadline" ? new Date(a.deadline).getTime() - new Date(b.deadline).getTime() : b.matchScore - a.matchScore);
  }, [data, sort]);
  const draftList = (drafts as Draft[] | undefined) ?? [];

  return (
    <div className="home-page">
      <PageIntro eyebrow="Award intelligence" title="Find a proven solution to take forward.">
        <p>Search awarded SBIR/STTR technologies by company, solution, agency, or topic, then build a Phase II continuation TTA around the transition path.</p>
      </PageIntro>
      <section className="search-panel">
        <div className="search-field"><Search size={18} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search awardee, technology, agency, or topic…" data-testid="input-search-opportunities" autoFocus />{query && <button className="clear-search" onClick={() => setQuery("")} aria-label="Clear search" data-testid="button-clear-search"><X size={14} /></button>}</div>
        <button className={`filter-button ${showFilters || agency || status ? "filter-active" : ""}`} onClick={() => setShowFilters(!showFilters)} data-testid="button-toggle-filters"><Filter size={16} /> Filters {agency || status ? <span className="filter-count">1</span> : null}</button>
        <div className="sort-field"><span>Sort</span><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort awards" data-testid="select-sort-opportunities"><option value="match">Best match</option><option value="deadline">Most recent</option></select><ChevronDown size={14} /></div>
      </section>
      {showFilters && <div className="filter-drawer">
        <label>Agency<select value={agency} onChange={(event) => setAgency(event.target.value)} data-testid="select-filter-agency"><option value="">All agencies</option><option value="NIH">NIH</option><option value="DARPA">DARPA</option><option value="NASA">NASA</option><option value="DOE">DOE</option><option value="NSF">NSF</option></select></label>
        <label>Award status<select value={status} onChange={(event) => setStatus(event.target.value)} data-testid="select-filter-status"><option value="">All statuses</option><option value="awarded">Awarded</option></select></label>
        {(agency || status) && <button className="clear-filters" onClick={() => { setAgency(""); setStatus(""); }} data-testid="button-clear-filters">Clear filters</button>}
      </div>}

      {!hasSearch ? (
        <>
          <SearchPrompt />
          <section className="drafts-strip">
            <div className="strip-title"><div><span className="eyebrow">In progress</span><h2>Continue a TTA draft</h2></div><Link href="/profile" className="text-link" data-testid="link-view-profile">Company profile <ArrowUpRight size={14} /></Link></div>
            {draftList.length ? <div className="draft-cards">{draftList.slice(0, 2).map((draft) => <DraftCard draft={draft} key={draft.id} />)}</div> : <div className="draft-empty-card"><div className="empty-doodle"><FilePenLine size={20} /></div><div><strong>No TTA drafts yet</strong><span>Search for an award above to start with a pre-filled Technology Transition Agreement.</span></div></div>}
          </section>
        </>
      ) : (
        <>
          <div className="results-heading">
            <div><span className="eyebrow">Matching SBIR/STTR awards</span><h2>{isLoading ? "Searching awards…" : `${opportunities.length} award${opportunities.length === 1 ? "" : "s"} found`}</h2></div>
            <div className="results-note"><span className="tiny-green-dot" /> Starter award index — live SBIR.gov sync next</div>
          </div>
          {isLoading ? <SkeletonCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : opportunities.length ? <div className="opportunity-grid">{opportunities.map((opportunity) => <OpportunityCard opportunity={opportunity} key={opportunity.id} />)}</div> : <EmptyOpportunities query={query} onReset={() => { setQuery(""); setAgency(""); setStatus(""); }} />}
        </>
      )}
    </div>
  );
}

function DraftCard({ draft }: { draft: Draft }) {
  const completion = draft.sections?.length ? Math.round(draft.sections.reduce((sum, section) => sum + section.completion, 0) / draft.sections.length) : 0;
  return <Link href={`/drafts/${draft.id}`} className="draft-card" data-testid={`card-draft-${draft.id}`}><div className="draft-card-icon"><FilePenLine size={17} /></div><div className="draft-card-copy"><strong>{draft.opportunityTitle}</strong><span>Edited {formatDate(draft.updatedAt)}</span></div><div className="draft-progress"><div className="progress-track"><span style={{ width: `${completion}%` }} /></div><strong>{completion}%</strong></div><ChevronRight size={16} /></Link>;
}

function EmptyOpportunities({ query, onReset }: { query: string; onReset: () => void }) {
  return <div className="empty-state"><div className="empty-symbol"><Search size={24} /></div><h3>No awards in this orbit</h3><p>{query ? `Nothing matched “${query}”. Try a broader company name, solution, or agency.` : "There are no awards to show right now."}</p>{query && <button className="secondary-button" onClick={onReset} data-testid="button-reset-search">Reset search</button>}</div>;
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return <div className="error-state"><div className="empty-symbol"><Globe2 size={24} /></div><h3>We lost the signal</h3><p>Funding data could not be loaded. Your workspace is safe — try reconnecting.</p><button className="secondary-button" onClick={onRetry} data-testid="button-retry-opportunities">Try again</button></div>;
}

function OpportunityDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { data, isLoading, isError, refetch } = useGetOpportunity(id, { query: { enabled: Boolean(id), queryKey: getGetOpportunityQueryKey(id) } });
  const { data: drafts } = useListDrafts();
  const createDraft = useCreateDraft();
  const opportunity = data as Opportunity | undefined;
  const existing = ((drafts as Draft[] | undefined) ?? []).find((draft) => draft.opportunityId === id);
  const beginDraft = () => {
    if (existing) { setLocation(`/drafts/${existing.id}`); return; }
    createDraft.mutate({ data: { opportunityId: id } }, { onSuccess: (draft) => setLocation(`/drafts/${draft.id}?onboarding=1`) });
  };
  if (isLoading) return <DetailLoading />;
  if (isError || !opportunity) return <div className="detail-wrap"><ErrorState onRetry={() => refetch()} /></div>;
  return <div className="detail-wrap">
    <Link href="/" className="back-link" data-testid="link-back-discover"><ArrowLeft size={15} /> Back to discover</Link>
    <div className="detail-layout">
      <article className="detail-main">
        <div className="detail-kicker"><span className={`agency-badge ${agencyColors[opportunity.agency] ?? "agency-default"}`}>{opportunity.agency}</span><span className="phase-label">{opportunity.phase || "SBIR Phase II"}</span><ScorePill score={opportunity.matchScore} /></div>
        <div className="topic-line">{opportunity.topic}</div>
        <h1>{opportunity.title}</h1>
        <p className="detail-summary"><strong>Awardee: {opportunity.companyName}</strong></p>
        <p className="detail-summary">{opportunity.summary}</p>
        <div className="detail-actions"><button className="primary-button" onClick={beginDraft} disabled={createDraft.isPending} data-testid="button-start-draft">{createDraft.isPending ? "Preparing TTA…" : existing ? "Continue TTA draft" : "Start TTA draft"}<ArrowUpRight size={17} /></button><a className="secondary-button" href={opportunity.url} target="_blank" rel="noreferrer" data-testid="link-view-source">View SBIR.gov record <Globe2 size={16} /></a></div>
        {createDraft.isError && <div className="inline-error">We couldn’t create that draft. Please try again.</div>}
        <div className="detail-rule" />
        <section className="detail-section"><div className="section-heading"><span className="section-number">01</span><div><span className="eyebrow">The award</span><h2>Technology transition starting point</h2></div></div><p>{opportunity.summary || "Review the SBIR.gov record and award history before preparing a continuation request."}</p></section>
        <section className="detail-section"><div className="section-heading"><span className="section-number">02</span><div><span className="eyebrow">Fit signals</span><h2>Why this rose to the top</h2></div></div><div className="fit-signals">{(opportunity.tags ?? []).map((tag) => <div className="fit-signal" key={tag}><CheckCircle2 size={16} /><span>{tag}</span></div>)}</div></section>
      </article>
      <aside className="detail-aside">
        <div className="aside-card match-card"><div className="aside-card-top"><span className="eyebrow">Profile match</span><Sparkles size={17} /></div><div className="score-orbit"><strong>{opportunity.matchScore}</strong><span>/ 100</span></div><p>Strong alignment with your company profile and stated capabilities.</p><Link href="/profile" className="text-link" data-testid="link-review-profile">Review profile <ArrowUpRight size={14} /></Link></div>
        <div className="aside-card"><span className="eyebrow">At a glance</span><div className="glance-list"><div><span>Submission deadline</span><strong>{formatDate(opportunity.deadline)}</strong></div><div><span>Award ceiling</span><strong>{formatMoney(opportunity.awardCeiling)}</strong></div><div><span>Program phase</span><strong>{opportunity.phase || "Not specified"}</strong></div></div></div>
        <div className="aside-card tags-card"><span className="eyebrow">Focus areas</span><div className="tag-row">{(opportunity.tags ?? []).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div></div>
      </aside>
    </div>
  </div>;
}

function DetailLoading() {
  return <div className="detail-wrap"><div className="skeleton-detail"><span /><i /><b /><em /><small /><small /></div></div>;
}

const ttaFillSteps = [
  { label: "Business case", detail: "Mapping the transition value and mission impact" },
  { label: "Operational need", detail: "Framing the mission gap from the award record" },
  { label: "Funding history", detail: "Structuring Phase I and Phase II award facts" },
  { label: "Integration strategy", detail: "Setting up the path into the target environment" },
  { label: "Readiness levels", detail: "Leaving evidence fields ready for confirmation" },
  { label: "Risks & exit criteria", detail: "Adding review prompts for measurable outcomes" },
  { label: "Appendices A / B", detail: "Preparing the funding roadmap and task plan" },
];

function TtaFillAnimation({
  title,
  onSkip,
  onOpenEditor,
  isReady,
  isSkipped,
  isError,
}: {
  title: string;
  onSkip: () => void;
  onOpenEditor: () => void;
  isReady: boolean;
  isSkipped: boolean;
  isError: boolean;
}) {
  const [step, setStep] = useState(0);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  useEffect(() => {
    const interval = window.setInterval(() => {
      setStep((current) => Math.min(current + 1, ttaFillSteps.length - 1));
    }, 330);
    return () => {
      window.clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    const minimum = window.setTimeout(() => setMinimumElapsed(true), 2860);
    return () => window.clearTimeout(minimum);
  }, []);
  useEffect(() => {
    if (isReady && (minimumElapsed || isSkipped)) onOpenEditor();
  }, [isReady, isSkipped, minimumElapsed, onOpenEditor]);

  const current = ttaFillSteps[step];
  const statusLabel = isError ? "Drafting paused" : isReady ? "All TTA sections" : isSkipped ? "Drafting all 11 sections" : current.label;
  const statusDetail = isError
    ? "We could not finish the draft. You can open the editor and try a section again."
    : isReady
      ? "Draft complete — opening your editable TTA"
      : isSkipped
        ? "The animation is skipped. Your editor will open as soon as the complete TTA is ready."
        : minimumElapsed
          ? "Finishing the full agreement draft"
          : current.detail;
  return (
    <div className="tta-fill-overlay" role="status" aria-live="polite">
      <div className={`tta-fill-modal ${isSkipped ? "tta-fill-modal-waiting" : ""}`}>
        <div className="tta-fill-topline"><span className="agent-pulse"><span /> Agent is preparing your TTA</span><span className="tta-fill-count">{step + 1} / {ttaFillSteps.length}</span></div>
        <div className="tta-fill-title"><div className="agent-orbit"><Sparkles size={19} /></div><div><span className="eyebrow">Technology Transition Agreement</span><h2>Filling the first draft</h2><p>{title}</p></div></div>
        {!isSkipped && <div className="tta-fill-document">
          <div className="document-ruler"><span /><span /><span /></div>
          <div className="document-heading"><span className="document-number">04</span><div><i /><b /></div></div>
          <div className="document-line document-line-long" />
          <div className="document-line document-line-medium" />
          <div className="document-lines"><span /><span /><span /><span /></div>
          <div className="document-fill-cursor"><span className="cursor-dot" /><span className="cursor-bar" /></div>
        </div>}
        {isSkipped && !isError && <div className="tta-fill-waiting-mark" data-testid="tta-skip-wait-state"><Sparkles size={24} /><span>Building the complete agreement</span></div>}
        <div className="tta-fill-status"><div><strong>{statusLabel}</strong><span>{statusDetail}</span></div><span className="typing-dots"><i /><i /><i /></span></div>
        <div className="tta-fill-progress"><span style={{ width: `${isReady ? 100 : ((step + 1) / ttaFillSteps.length) * 100}%` }} /></div>
        {isError ? (
          <button className="tta-skip" onClick={onOpenEditor} data-testid="button-open-editor-after-tta-error">Open editor <ChevronRight size={14} /></button>
        ) : isSkipped ? (
          <span className="tta-waiting-label">Drafting in progress…</span>
        ) : (
          <button className="tta-skip" onClick={onSkip} data-testid="button-skip-tta-fill-animation">Skip animation <ChevronRight size={14} /></button>
        )}
      </div>
    </div>
  );
}

function DraftEditor() {
  const { id = "" } = useParams<{ id: string }>();
  const { data, isLoading, isError, refetch } = useListDrafts();
  const updateDraft = useUpdateDraft();
  const generateTtaDocument = useGenerateTtaDocument();
  const generateTtaSection = useGenerateTtaSection();
  const [activeSection, setActiveSection] = useState("");
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [generatedCompletions, setGeneratedCompletions] = useState<Record<string, number>>({});
  const [shouldGenerateFullDraft] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("onboarding") === "1");
  const [showFillAnimation, setShowFillAnimation] = useState(shouldGenerateFullDraft);
  const [skipRequested, setSkipRequested] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const drafts = (data as Draft[] | undefined) ?? [];
  const draft = drafts.find((item) => item.id === id);
  const sections = draft?.sections ?? [];
  const active = sections.find((section) => section.id === (activeSection || sections[0]?.id));
  const currentValue = active ? draftValues[active.id] ?? active.content : "";
  const completion = sections.length ? Math.round(sections.reduce((sum, section) => sum + (generatedCompletions[section.id] ?? section.completion), 0) / sections.length) : 0;
  const updateContent = (value: string) => { if (active) setDraftValues((values) => ({ ...values, [active.id]: value })); };
  const saveSection = () => {
    if (!draft || !active) return;
    const updatedSections = sections.map((section) => section.id === active.id ? { ...section, content: currentValue, completion: currentValue.trim().length ? Math.max(section.completion, 72) : 0 } : section);
    updateDraft.mutate({ id: draft.id, data: { sections: updatedSections } });
  };
  const generateSection = () => {
    if (!draft || !active) return;
    generateTtaSection.mutate(
      { id: draft.id, data: { sectionId: active.id } },
      { onSuccess: (result) => setDraftValues((values) => ({ ...values, [active.id]: result.content })) },
    );
  };
  const finishFillAnimation = () => {
    setShowFillAnimation(false);
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };
  const skipFillAnimation = () => setSkipRequested(true);
  useEffect(() => {
    if (!draft || !shouldGenerateFullDraft || generateTtaDocument.isPending || generateTtaDocument.isSuccess || generateTtaDocument.isError) return;
    generateTtaDocument.mutate(
      { id: draft.id },
      {
        onSuccess: (result) => {
          setDraftValues(Object.fromEntries(result.sections.map((section) => [section.id, section.content])));
          setGeneratedCompletions(Object.fromEntries(result.sections.map((section) => [section.id, 72])));
          const generatedById = new Map(result.sections.map((section) => [section.id, section.content]));
          queryClient.setQueryData<Draft[]>(getListDraftsQueryKey(), (previous) => previous?.map((item) => item.id === draft.id
            ? {
                ...item,
                sections: item.sections.map((section) => ({
                  ...section,
                  content: generatedById.get(section.id) ?? section.content,
                  completion: generatedById.has(section.id) ? 72 : section.completion,
                })),
                status: "In progress",
                updatedAt: new Date().toISOString(),
              }
            : item));
        },
      },
    );
  }, [draft, shouldGenerateFullDraft, generateTtaDocument.isPending, generateTtaDocument.isSuccess, generateTtaDocument.isError]);
  const exportDraft = async () => {
    if (!draft) return;
    setExportError("");
    setIsExporting(true);
    try {
      const response = await fetch(`/api/drafts/${encodeURIComponent(draft.id)}/export`, { headers: { Accept: "application/zip" } });
      if (!response.ok) throw new Error("Template export failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const filename = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1]
        ?? `${draft.opportunityTitle.slice(0, 36).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-filled-art-tta-templates.zip`;
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("We couldn’t prepare the filled templates. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };
  if (isLoading) return <div className="editor-wrap"><div className="skeleton-editor"><span /><i /><b /><em /></div></div>;
  if (isError || !draft) return <div className="editor-wrap"><ErrorState onRetry={() => refetch()} /></div>;
  return <div className="editor-wrap">
        <div className="editor-header"><div><Link href={`/opportunities/${draft.opportunityId}`} className="back-link" data-testid="link-back-opportunity"><ArrowLeft size={15} /> Award</Link><div className="eyebrow">Technology Transition Agreement</div><h1>{draft.opportunityTitle}</h1><p>Use the May 2026 ART TTA structure to make the transition case, one section at a time.</p></div><div className="editor-actions"><span className="save-status">{exportError || (isExporting ? "Preparing filled templates…" : updateDraft.isPending ? "Saving…" : updateDraft.isSuccess ? "Saved just now" : "Autosave ready")}</span><button className="secondary-button" onClick={exportDraft} disabled={isExporting} data-testid="button-export-draft"><Download size={16} /> {isExporting ? "Preparing export…" : "Export filled templates"}</button></div></div>
    <div className="editor-grid">
      <aside className="section-sidebar"><div className="outline-title"><span className="eyebrow">Draft outline</span><strong>{completion}% complete</strong></div><div className="overall-progress"><span style={{ width: `${completion}%` }} /></div><div className="section-list">{sections.map((section, index) => { const sectionCompletion = generatedCompletions[section.id] ?? section.completion; return <button key={section.id} className={`section-item ${(active?.id === section.id) ? "section-item-active" : ""}`} onClick={() => { setActiveSection(section.id); }} data-testid={`button-section-${section.id}`}><span className={`section-index ${sectionCompletion >= 100 ? "section-done" : ""}`}>{sectionCompletion >= 100 ? <Check size={13} /> : String(index + 1).padStart(2, "0")}</span><span className="section-label">{section.label}<small>{sectionCompletion === 0 ? "Not started" : `${sectionCompletion}% drafted`}</small></span><ChevronRight size={14} /></button>; })}</div><div className="editor-tip"><Lightbulb size={16} /><span><strong>Writing cue</strong>Everything is editable—replace draft language with verified program facts before review.</span></div></aside>
      <section className="writing-pane">{active ? <><div className="writing-heading"><div><span className="section-index large-index">{String(sections.indexOf(active) + 1).padStart(2, "0")}</span><div><div className="eyebrow">Current TTA section</div><h2>{active.label}</h2></div></div><span className="completion-badge">{generatedCompletions[active.id] ?? active.completion}% complete</span></div><div className="writing-card"><div className="writing-toolbar"><span>TTA working language</span><span className="toolbar-hint">Use verified facts. This draft does not replace required approvals.</span><button className="secondary-button" onClick={generateSection} disabled={generateTtaSection.isPending} data-testid="button-generate-tta-section"><Sparkles size={15} />{generateTtaSection.isPending ? "Redrafting…" : "Redraft section"}</button></div>{generateTtaSection.isError && <div className="inline-error">The drafting assistant could not generate this section. Try again.</div>}<textarea value={currentValue} onChange={(event) => updateContent(event.target.value)} onBlur={saveSection} placeholder="Begin drafting this TTA section…" data-testid={`textarea-section-${active.id}`} /><div className="writing-footer"><span>{currentValue.length} characters</span><button className="primary-button small-button" onClick={saveSection} disabled={updateDraft.isPending} data-testid="button-save-section">{updateDraft.isPending ? "Saving…" : "Save section"}<Check size={15} /></button></div></div><div className="next-section-card"><div><span className="eyebrow">Next up</span><strong>{sections[sections.indexOf(active) + 1]?.label || "Final review"}</strong></div><button className="icon-button" onClick={() => { const next = sections[sections.indexOf(active) + 1]; if (next) setActiveSection(next.id); }} aria-label="Go to next section" data-testid="button-next-section"><ChevronRight size={18} /></button></div></> : <div className="empty-state"><div className="empty-symbol"><ClipboardList size={24} /></div><h3>Your TTA is waiting</h3><p>This draft does not have any sections yet.</p></div>}</section>
     </div>
     {showFillAnimation && <TtaFillAnimation title={draft.opportunityTitle} onSkip={skipFillAnimation} onOpenEditor={finishFillAnimation} isReady={generateTtaDocument.isSuccess} isSkipped={skipRequested} isError={generateTtaDocument.isError} />}
  </div>;
}

function Profile() {
  const { data, isLoading, isError, refetch } = useGetCompanyProfile();
  const saveProfile = useSaveCompanyProfile();
  const [form, setForm] = useState({ companyName: "", mission: "", capabilities: "", keywords: "", state: "" });
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (data && !initialized) {
      setForm(data as typeof form);
      setInitialized(true);
    }
  }, [data, initialized]);
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submit = () => saveProfile.mutate({ data: form });
  if (isLoading) return <div className="profile-wrap"><div className="skeleton-profile"><span /><i /><b /><em /><small /></div></div>;
  if (isError) return <div className="profile-wrap"><ErrorState onRetry={() => refetch()} /></div>;
  return <div className="profile-wrap">
    <PageIntro eyebrow="Company profile" title="Make your advantage legible."><p>This is the source of truth behind every match. Keep it focused, current, and unmistakably yours.</p></PageIntro>
    <div className="profile-layout"><section className="profile-form-card"><div className="profile-form-head"><div className="profile-seal">{initials(form.companyName)}</div><div><span className="eyebrow">Your company</span><h2>Tell the right story</h2></div><span className="profile-saved">{saveProfile.isSuccess ? <><CheckCircle2 size={15} /> Saved</> : "Private to your workspace"}</span></div><div className="form-grid"><label className="full-field">Company name<input value={form.companyName} onChange={(event) => update("companyName", event.target.value)} placeholder="e.g. Radian Systems" data-testid="input-company-name" /></label><label>State<select value={form.state} onChange={(event) => update("state", event.target.value)} data-testid="select-company-state"><option value="">Select state</option>{["CA", "CO", "MA", "MD", "NY", "TX", "VA", "WA"].map((state) => <option key={state} value={state}>{state}</option>)}</select></label><label className="full-field">Mission statement<textarea value={form.mission} onChange={(event) => update("mission", event.target.value)} placeholder="What important problem does your company exist to solve?" data-testid="textarea-company-mission" /><small>A crisp sentence helps reviewers understand your point of view.</small></label><label className="full-field">Capabilities<textarea value={form.capabilities} onChange={(event) => update("capabilities", event.target.value)} placeholder="Describe your technical capabilities, methods, and proof points." data-testid="textarea-company-capabilities" /><small>Use concrete nouns: sensors, materials, models, facilities, patents.</small></label><label className="full-field">Keywords<textarea value={form.keywords} onChange={(event) => update("keywords", event.target.value)} placeholder="e.g. edge AI, remote sensing, resilient infrastructure" data-testid="textarea-company-keywords" /><small>Separate terms with commas. These tune your opportunity matches.</small></label></div><div className="profile-form-footer"><span>{saveProfile.isError ? "Could not save. Check your connection and try again." : saveProfile.isPending ? "Saving profile…" : "Changes are saved only when you choose Save profile."}</span><button className="primary-button" onClick={submit} disabled={saveProfile.isPending} data-testid="button-save-profile">{saveProfile.isPending ? "Saving…" : "Save profile"}<Check size={16} /></button></div></section><aside className="profile-aside"><div className="profile-preview"><div className="eyebrow">How you show up</div><div className="preview-header"><div className="preview-avatar">{initials(form.companyName)}</div><div><strong>{form.companyName || "Your company"}</strong><span>{form.state || "State not set"}</span></div></div><div className="preview-mission">{form.mission || "Your mission statement will appear here."}</div><div className="preview-line" /><span className="eyebrow">Matching keywords</span><div className="tag-row">{form.keywords ? form.keywords.split(",").map((keyword) => keyword.trim()).filter(Boolean).slice(0, 5).map((keyword) => <span className="tag" key={keyword}>{keyword}</span>) : <span className="preview-muted">Add a few technical terms</span>}</div></div><div className="profile-note"><Sparkles size={17} /><div><strong>One thoughtful update goes far.</strong><span>Grantline uses your profile to rank opportunities — it never submits anything on your behalf.</span></div></div></aside></div>
  </div>;
}

function RoutedErrorBoundary({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Router() {
  return <RoutedErrorBoundary><Shell><Switch><Route path="/" component={Home} /><Route path="/opportunities/:id" component={OpportunityDetail} /><Route path="/drafts/:id" component={DraftEditor} /><Route path="/profile" component={Profile} /><Route component={NotFound} /></Switch></Shell></RoutedErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;