import { Router, type IRouter } from "express";
import {
  CreateDraftBody,
  ExportTtaPackageParams,
  GenerateTtaDocumentParams,
  GenerateTtaDocumentResponse,
  GenerateTtaSectionBody,
  GenerateTtaSectionParams,
  GenerateTtaSectionResponse,
  GetOpportunityParams,
  ListOpportunitiesQueryParams,
  SaveCompanyProfileBody,
  UpdateDraftBody,
  UpdateDraftParams,
} from "@workspace/api-zod";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { buildFilledTtaTemplatePackage } from "../lib/tta-template-export";

const router: IRouter = Router();

function extractJsonObject(text: string) {
  const start = text.indexOf("{");
  if (start === -1) throw new Error("The drafting service did not return JSON");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === "\"") inString = false;
      continue;
    }
    if (character === "\"") inString = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  throw new Error("The drafting service returned incomplete JSON");
}

const opportunities = [
  {
    id: "navy-n264-011",
    agency: "Navy",
    topic: "N264-011",
    companyName: "AeroSense Technologies",
    title: "Autonomous navigation in GPS-denied environments",
    phase: "Phase I",
    deadline: "Awarded May 14, 2025",
    awardCeiling: 256000,
    matchScore: 94,
    tags: ["Autonomy", "Robotics", "Edge AI"],
    summary: "Develop resilient perception and navigation for small unmanned systems operating without reliable GPS.",
    url: "https://www.sbir.gov/",
    status: "Awarded",
  },
  {
    id: "doe-26-104",
    agency: "Department of Energy",
    topic: "26.1-104",
    companyName: "Gridwise Instruments",
    title: "Low-cost sensors for grid resilience",
    phase: "Phase I",
    deadline: "Awarded Feb 03, 2025",
    awardCeiling: 200000,
    matchScore: 86,
    tags: ["Energy", "Sensors", "Climate"],
    summary: "Create deployable sensing approaches that improve visibility and response across distributed energy assets.",
    url: "https://www.sbir.gov/",
    status: "Awarded",
  },
  {
    id: "nasa-hq-26-08",
    agency: "NASA",
    topic: "H-T5.08",
    companyName: "Orbital Learning Systems",
    title: "Onboard machine learning for space systems",
    phase: "Phase II",
    deadline: "Awarded Aug 22, 2024",
    awardCeiling: 1500000,
    matchScore: 78,
    tags: ["Space", "Machine Learning", "Flight Software"],
    summary: "Advance efficient, explainable onboard learning for spacecraft health monitoring and mission operations.",
    url: "https://www.sbir.gov/",
    status: "Awarded",
  },
  {
    id: "nih-rfa-ai-26",
    agency: "NIH",
    topic: "RFA-AI-26-003",
    companyName: "AccessPath Health",
    title: "Assistive technologies for independent living",
    phase: "Phase I",
    deadline: "Awarded Jan 16, 2025",
    awardCeiling: 275000,
    matchScore: 65,
    tags: ["Health", "Assistive Tech", "Human-Centered"],
    summary: "Build technology that expands independence and quality of life for people living with disabilities.",
    url: "https://www.sbir.gov/",
    status: "Awarded",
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
      const searchable = `${item.title} ${item.companyName} ${item.summary} ${item.tags.join(" ")} ${item.topic}`.toLowerCase();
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
      { id: "business-case", label: "3.1 Business case", content: `Explain the value of ${opportunity.title} for the transition sponsor. Quantify improvements over the current process, describe the value to the warfighter, and identify other transition opportunities.`, completion: 10 },
      { id: "operational-need", label: "3.2 Operational need", content: "Describe the mission gap, who experiences it, the current baseline, and how the awarded technology addresses the need.", completion: 0 },
      { id: "acquisition-program", label: "3.3 Target acquisition program", content: "Identify the program of record, program manager, technology manager, current life-cycle stage, next milestone, and planned technology insertion date.", completion: 0 },
      { id: "funding-history", label: "3.4 Phase I / II funding history", content: `Awardee: ${opportunity.companyName}. Topic: ${opportunity.topic}. Add Phase I, Phase II, and Phase II.5 contract numbers, amounts, fiscal years, contract end date, and the requested second Phase II amount.`, completion: 22 },
      { id: "integration-strategy", label: "4.1 Integration strategy", content: "Describe how the technology will mature from the current environment into the relevant operational environment, including integration partners and dependencies.", completion: 0 },
      { id: "readiness-levels", label: "4.1.1 Readiness levels", content: "Record initial and projected final TRL and MRL, plus the minimum acceptable levels for transition. Explain the evidence supporting each level.", completion: 0 },
      { id: "funding-roadmap", label: "4.1.3 Funding & sources roadmap", content: "Use the attached Appendix A roadmap to list each funding source, required funding, fiscal-year timing, procurement quantities, and totals.", completion: 0 },
      { id: "development-strategy", label: "4.1.4 Technology development strategy", content: "Describe the Phase II continuation work: design-to-cost, engineering testing, production tooling, prototype certification, and manufacturing research.", completion: 0 },
      { id: "risks-exit", label: "4.1.9–4.1.10 Risks & exit criteria", content: "List technical, schedule, funding, and business risks with mitigations. Define measurable technical exit criteria and the final capability demonstration required for transition.", completion: 0 },
      { id: "stakeholders", label: "6–7 Stakeholders & funding adequacy", content: "Assign roles and responsibilities to the OUSW(R&E) Transitions Program, sponsoring program office, awardee, and other stakeholders. Confirm whether the planned funding is adequate.", completion: 0 },
      { id: "program-plan", label: "8. Program plan — Appendices A/B", content: "Populate Appendix A with the funding roadmap and Appendix B with numbered tasks, task leaders, descriptions, milestones, and deliverables from the roadmap workbook.", completion: 0 },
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

router.post("/drafts/:id/generate", async (req, res) => {
  const { id } = GenerateTtaSectionParams.parse(req.params);
  const { sectionId } = GenerateTtaSectionBody.parse(req.body);
  const draft = drafts.find((item) => item.id === id);
  if (!draft) return res.status(404).json({ error: "Draft not found" });

  const section = draft.sections.find((item) => item.id === sectionId);
  if (!section) return res.status(404).json({ error: "TTA section not found" });

  const award = opportunities.find((item) => item.id === draft.opportunityId);
  if (!award) return res.status(404).json({ error: "Source award not found" });

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      system: `You help prepare an internal, review-ready draft for a Department of War SBIR/STTR Accelerated Research for Transition (ART) Technology Transition Agreement (TTA). Write only the requested section in clear professional prose. Use only the provided facts. Never invent contract numbers, funding, names, readiness levels, performance claims, acquisition commitments, or approvals. If a needed detail is missing, use a concise bracketed placeholder such as [Confirm sponsoring program] or [Insert verified Phase II contract number]. Do not state that the TTA is approved, binding, or ready to submit. This is an internal drafting aid, not legal, contracting, or program approval.`,
      messages: [{
        role: "user",
        content: `Source award:
- Awardee: ${award.companyName}
- Agency: ${award.agency}
- Topic: ${award.topic}
- Technology: ${award.title}
- Phase: ${award.phase}
- Award date: ${award.deadline}
- Amount: $${award.awardCeiling}
- Summary: ${award.summary}
- Focus areas: ${award.tags.join(", ")}

Applicant/company profile:
- Company: ${profile.companyName}
- State: ${profile.state}
- Mission: ${profile.mission}
- Capabilities: ${profile.capabilities}
- Keywords: ${profile.keywords}

Requested TTA section: ${section.label}
Section planning cue: ${section.content}

Write a first-draft replacement for this TTA section. Include only the section body, no title, no preamble, and no markdown.`
      }],
    });
    const content = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (!content) return res.status(502).json({ error: "The drafting service returned no text" });
    return res.json(GenerateTtaSectionResponse.parse({ content }));
  } catch (error) {
    req.log.error({ err: error, draftId: id, sectionId }, "TTA generation failed");
    return res.status(502).json({ error: "Unable to generate TTA draft language" });
  }
});

router.post("/drafts/:id/generate-all", async (req, res) => {
  const { id } = GenerateTtaDocumentParams.parse(req.params);
  const draft = drafts.find((item) => item.id === id);
  if (!draft) return res.status(404).json({ error: "Draft not found" });

  const award = opportunities.find((item) => item.id === draft.opportunityId);
  if (!award) return res.status(404).json({ error: "Source award not found" });

  try {
    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 8192,
      system: `You prepare an internal first draft of a Department of War SBIR/STTR Accelerated Research for Transition (ART) Technology Transition Agreement (TTA). Return only valid JSON with this exact shape: {"sections":[{"id":"section-id","content":"section body"}]}. Include every requested section exactly once and preserve each id. Write concise, useful draft language: one or two short paragraphs or a compact list per section. Use only the facts supplied. Never invent contract numbers, funding, names, readiness levels, performance claims, acquisition commitments, milestones, or approvals. For missing information, use a concise bracketed placeholder such as [Confirm sponsoring program] or [Insert verified Phase II contract number]. Do not say the TTA is approved, binding, or ready to submit. This is an internal drafting aid, not legal, contracting, or program approval.`,
      messages: [{
        role: "user",
        content: `Source award:
${JSON.stringify({
  awardee: award.companyName,
  agency: award.agency,
  topic: award.topic,
  technology: award.title,
  phase: award.phase,
  awardDate: award.deadline,
  awardAmount: award.awardCeiling,
  summary: award.summary,
  focusAreas: award.tags,
})}

Applicant/company profile:
${JSON.stringify(profile)}

TTA sections to draft:
${JSON.stringify(draft.sections.map(({ id, label, content }) => ({ id, label, planningCue: content })))}`
      }],
    });
    const text = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");
    const generated = GenerateTtaDocumentResponse.parse(JSON.parse(extractJsonObject(text)));
    const generatedById = new Map(generated.sections.map((section) => [section.id, section.content]));
    draft.sections = draft.sections.map((section) => {
      const content = generatedById.get(section.id);
      return content ? { ...section, content, completion: 72 } : section;
    });
    draft.updatedAt = new Date().toISOString();
    draft.status = "In progress";
    return res.json({ sections: draft.sections.map(({ id, content }) => ({ id, content })) });
  } catch (error) {
    req.log.error({ err: error, draftId: id }, "Full TTA generation failed");
    return res.status(502).json({ error: "Unable to generate the full TTA draft" });
  }
});

router.get("/drafts/:id/export", async (req, res): Promise<void> => {
  const { id } = ExportTtaPackageParams.parse(req.params);
  const draft = drafts.find((item) => item.id === id);
  if (!draft) {
    res.status(404).json({ error: "Draft not found" });
    return;
  }

  const award = opportunities.find((item) => item.id === draft.opportunityId);
  if (!award) {
    res.status(404).json({ error: "Source award not found" });
    return;
  }

  try {
    const filledTemplates = await buildFilledTtaTemplatePackage({
      opportunity: award,
      profile,
      draft,
    });
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${filledTemplates.filename}"`);
    res.setHeader("Content-Length", String(filledTemplates.bytes.length));
    res.status(200).send(filledTemplates.bytes);
  } catch (error) {
    req.log.error({ err: error, draftId: id }, "Template export failed");
    res.status(500).json({ error: "Unable to prepare the filled TTA templates" });
  }
});

export default router;