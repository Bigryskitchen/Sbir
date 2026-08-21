import { Router, type IRouter } from "express";
import {
  CreateDraftBody,
  GetOpportunityParams,
  ListOpportunitiesQueryParams,
  SaveCompanyProfileBody,
  UpdateDraftBody,
  UpdateDraftParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const opportunities = [
  {
    id: "navy-n264-011",
    agency: "Navy",
    topic: "N264-011",
    title: "Autonomous navigation in GPS-denied environments",
    phase: "Phase I",
    deadline: "Sep 18, 2026",
    awardCeiling: 256000,
    matchScore: 94,
    tags: ["Autonomy", "Robotics", "Edge AI"],
    summary: "Develop resilient perception and navigation for small unmanned systems operating without reliable GPS.",
    url: "https://www.sbir.gov/",
    status: "Open",
  },
  {
    id: "doe-26-104",
    agency: "Department of Energy",
    topic: "26.1-104",
    title: "Low-cost sensors for grid resilience",
    phase: "Phase I",
    deadline: "Oct 02, 2026",
    awardCeiling: 200000,
    matchScore: 86,
    tags: ["Energy", "Sensors", "Climate"],
    summary: "Create deployable sensing approaches that improve visibility and response across distributed energy assets.",
    url: "https://www.sbir.gov/",
    status: "Open",
  },
  {
    id: "nasa-hq-26-08",
    agency: "NASA",
    topic: "H-T5.08",
    title: "Onboard machine learning for space systems",
    phase: "Phase II",
    deadline: "Nov 11, 2026",
    awardCeiling: 1500000,
    matchScore: 78,
    tags: ["Space", "Machine Learning", "Flight Software"],
    summary: "Advance efficient, explainable onboard learning for spacecraft health monitoring and mission operations.",
    url: "https://www.sbir.gov/",
    status: "Open",
  },
  {
    id: "nih-rfa-ai-26",
    agency: "NIH",
    topic: "RFA-AI-26-003",
    title: "Assistive technologies for independent living",
    phase: "Phase I",
    deadline: "Dec 05, 2026",
    awardCeiling: 275000,
    matchScore: 65,
    tags: ["Health", "Assistive Tech", "Human-Centered"],
    summary: "Build technology that expands independence and quality of life for people living with disabilities.",
    url: "https://www.sbir.gov/",
    status: "Open",
  },
];

let profile = {
  companyName: "Northstar Robotics",
  mission: "Make autonomous systems safer and more useful in the real world.",
  capabilities: "Edge AI, sensor fusion, autonomy, embedded systems",
  keywords: "robotics, navigation, computer vision, resilient autonomy",
  state: "Massachusetts",
};

type Draft = {
  id: string;
  opportunityId: string;
  opportunityTitle: string;
  status: string;
  updatedAt: string;
  sections: { id: string; label: string; content: string; completion: number }[];
};

const drafts: Draft[] = [];

router.get("/opportunities", (req, res) => {
  const query = ListOpportunitiesQueryParams.parse(req.query);
  const q = (query.q ?? "").toLowerCase();
  const agency = (query.agency ?? "").toLowerCase();
  const status = (query.status ?? "").toLowerCase();
  const results = opportunities
    .filter((item) => {
      const searchable = `${item.title} ${item.summary} ${item.tags.join(" ")} ${item.topic}`.toLowerCase();
      return (!q || searchable.includes(q)) &&
        (!agency || item.agency.toLowerCase() === agency) &&
        (!status || item.status.toLowerCase() === status);
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, query.limit ?? 20);
  res.json(results);
});

router.get("/opportunities/:id", (req, res) => {
  const { id } = GetOpportunityParams.parse(req.params);
  const opportunity = opportunities.find((item) => item.id === id);
  if (!opportunity) return res.status(404).json({ error: "Opportunity not found" });
  return res.json(opportunity);
});

router.get("/profile", (_req, res) => res.json(profile));
router.put("/profile", (req, res) => {
  profile = SaveCompanyProfileBody.parse(req.body);
  return res.json(profile);
});

router.get("/drafts", (_req, res) => res.json(drafts));
router.post("/drafts", (req, res) => {
  const { opportunityId } = CreateDraftBody.parse(req.body);
  const opportunity = opportunities.find((item) => item.id === opportunityId);
  if (!opportunity) return res.status(404).json({ error: "Opportunity not found" });
  const draft: Draft = {
    id: `draft-${Date.now()}`,
    opportunityId,
    opportunityTitle: opportunity.title,
    status: "In progress",
    updatedAt: new Date().toISOString(),
    sections: [
      { id: "abstract", label: "Project abstract", content: `Draft a concise abstract for ${opportunity.title}.`, completion: 12 },
      { id: "technical", label: "Technical approach", content: `Describe the technical approach, milestones, and measurable outcomes for ${opportunity.topic}.`, completion: 8 },
      { id: "commercial", label: "Commercialization", content: "Explain the customer, market need, path to adoption, and Phase III opportunity.", completion: 0 },
      { id: "team", label: "Company & team", content: `${profile.companyName} — ${profile.capabilities}. Add key personnel and relevant past performance.`, completion: 24 },
      { id: "budget", label: "Budget narrative", content: "Outline labor, materials, travel, and other direct costs tied to the work plan.", completion: 0 },
    ],
  };
  drafts.unshift(draft);
  return res.status(201).json(draft);
});

router.patch("/drafts/:id", (req, res) => {
  const { id } = UpdateDraftParams.parse(req.params);
  const { sections } = UpdateDraftBody.parse(req.body);
  const draft = drafts.find((item) => item.id === id);
  if (!draft) return res.status(404).json({ error: "Draft not found" });
  draft.sections = sections;
  draft.updatedAt = new Date().toISOString();
  draft.status = sections.every((section) => section.completion >= 100) ? "Ready for review" : "In progress";
  return res.json(draft);
});

export default router;