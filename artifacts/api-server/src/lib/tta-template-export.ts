import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const docxTemplateName = "OUSW(R&E)_ART-Master_Sample_TTA-MAY_2026_(1)_1787357233921.docx";
const xlsxTemplateName = "OUSW(R&E)_Master_Sample_TTA_Funding_Program_Plan_Roadmap-Sept_1787357233930.xlsx";
const wordParagraphPattern = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const wordTextPattern = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;

type TtaSection = { id: string; content: string };

export type FilledTtaTemplateInput = {
  opportunity: {
    topic: string;
    title: string;
    companyName: string;
    awardCeiling: number;
  };
  profile: {
    companyName: string;
  };
  draft: {
    opportunityTitle: string;
    sections: TtaSection[];
  };
};

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(value: string) {
  return value
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function paragraphText(paragraph: string) {
  return Array.from(paragraph.matchAll(wordTextPattern))
    .map((match) => unescapeXml(match[1]))
    .join("");
}

function normalized(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function replaceTextAcrossWordRuns(paragraph: string, search: string, replacement: string) {
  const matches = Array.from(paragraph.matchAll(wordTextPattern)).map((match) => {
    const content = match[1];
    const start = (match.index ?? 0) + match[0].indexOf(content);
    return { start, end: start + content.length, content };
  });
  const plainText = matches.map((match) => unescapeXml(match.content)).join("");
  const matchStart = plainText.indexOf(search);
  if (matchStart === -1) return paragraph;

  const matchEnd = matchStart + search.length;
  let cursor = 0;
  let result = "";
  let lastIndex = 0;
  let replacementWritten = false;

  for (const match of matches) {
    const text = unescapeXml(match.content);
    const nodeStart = cursor;
    const nodeEnd = cursor + text.length;
    const overlapStart = Math.max(nodeStart, matchStart);
    const overlapEnd = Math.min(nodeEnd, matchEnd);
    let nextText = text;

    if (overlapStart < overlapEnd) {
      const before = text.slice(0, overlapStart - nodeStart);
      const after = text.slice(overlapEnd - nodeStart);
      nextText = `${before}${replacementWritten ? "" : replacement}${after}`;
      replacementWritten = true;
    }

    result += paragraph.slice(lastIndex, match.start);
    result += escapeXml(nextText);
    lastIndex = match.end;
    cursor = nodeEnd;
  }

  return `${result}${paragraph.slice(lastIndex)}`;
}

function replaceWordText(documentXml: string, replacements: Record<string, string>) {
  return documentXml.replace(wordParagraphPattern, (paragraph) => Object.entries(replacements)
    .reduce((updated, [search, replacement]) => replaceTextAcrossWordRuns(updated, search, replacement), paragraph));
}

function paragraphWithText(templateParagraph: string, content: string) {
  const paragraphProperties = templateParagraph.match(/<w:pPr(?:\s[^>]*)?>[\s\S]*?<\/w:pPr>/)?.[0] ?? "";
  const runProperties = templateParagraph.match(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
  const lines = content.replace(/\r\n/g, "\n").split(/\n+/).filter(Boolean);
  const runs = (lines.length ? lines : ["[Confirm details]"]).map((line, index) => {
    const breakRun = index ? `<w:r>${runProperties}<w:br/></w:r>` : "";
    return `${breakRun}<w:r>${runProperties}<w:t xml:space="preserve">${escapeXml(line.trim())}</w:t></w:r>`;
  }).join("");
  return `<w:p>${paragraphProperties}${runs}</w:p>`;
}

function replaceSectionExample(documentXml: string, heading: string, content: string) {
  const paragraphs = Array.from(documentXml.matchAll(wordParagraphPattern));
  const headingIndex = paragraphs.findIndex((match) => normalized(paragraphText(match[0])) === normalized(heading));
  if (headingIndex === -1) return documentXml;

  const targetIndex = paragraphs.findIndex((match, index) => index > headingIndex && Boolean(paragraphText(match[0]).trim()));
  if (targetIndex === -1) return documentXml;

  const target = paragraphs[targetIndex];
  const start = target.index ?? 0;
  return `${documentXml.slice(0, start)}${paragraphWithText(target[0], content)}${documentXml.slice(start + target[0].length)}`;
}

function clearTemplateGuidance(documentXml: string) {
  const guidance = [
    "(Quantify improvements over current processes, clearly state the Value to the Warfighter and in addition to the primary transition path, please call out other potential transition opportunities, organizations with strong interest)",
  ];
  return guidance.reduce((xml, text) => replaceWordText(xml, { [text]: "" }), documentXml);
}

function replaceSpreadsheetText(xml: string, replacements: Record<string, string>) {
  return Object.entries(replacements).reduce(
    (updated, [search, replacement]) => updated.replaceAll(search, escapeXml(replacement)),
    xml,
  );
}

function safeFilename(value: string) {
  return value.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "tta";
}

function templateRoot() {
  return path.resolve(process.cwd(), "../../attached_assets");
}

async function createArchive(sourceDirectory: string, outputPath: string) {
  await execFileAsync("zip", ["-qr", outputPath, "."], { cwd: sourceDirectory });
}

export async function buildFilledTtaTemplatePackage(input: FilledTtaTemplateInput) {
  const root = await fs.mkdtemp(path.join(tmpdir(), "tta-template-export-"));
  const docxDirectory = path.join(root, "tta-docx");
  const xlsxDirectory = path.join(root, "roadmap-xlsx");
  const filledDocxPath = path.join(root, "ART-Technology-Transition-Agreement.docx");
  const filledXlsxPath = path.join(root, "ART-Funding-Program-Plan-Roadmap.xlsx");
  const packageName = `${safeFilename(input.draft.opportunityTitle)}-filled-art-tta-templates.zip`;
  const packagePath = path.join(root, packageName);
  const docxTemplate = path.join(templateRoot(), docxTemplateName);
  const xlsxTemplate = path.join(templateRoot(), xlsxTemplateName);
  const sectionById = new Map(input.draft.sections.map((section) => [section.id, section.content]));
  const companyName = input.opportunity.companyName;
  const sponsorPlaceholder = "[Confirm sponsoring program]";

  try {
    await Promise.all([
      fs.access(docxTemplate),
      fs.access(xlsxTemplate),
    ]);
    await Promise.all([
      execFileAsync("unzip", ["-qq", docxTemplate, "-d", docxDirectory]),
      execFileAsync("unzip", ["-qq", xlsxTemplate, "-d", xlsxDirectory]),
    ]);

    const documentPath = path.join(docxDirectory, "word", "document.xml");
    let documentXml = await fs.readFile(documentPath, "utf8");
    documentXml = replaceWordText(documentXml, {
      "xxx-xxx": input.opportunity.topic,
      "xxxxxxxxxxx": input.opportunity.title,
      "xxxxxxx": companyName,
      "insert sponsoring program name": sponsorPlaceholder,
    });

    const sectionTargets = [
      { heading: "Business Case", sectionId: "business-case" },
      { heading: "Operational Need (Example)", sectionId: "operational-need" },
      { heading: "Target Acquisition Program Information (Example)", sectionId: "acquisition-program" },
      { heading: "SBIR Phase I, II / II.5 Funding History (Provide SBIR Topic & Contract Numbers)", sectionId: "funding-history" },
      { heading: "Integration Strategy", sectionId: "integration-strategy" },
      { heading: "Readiness Levels (Examples)", sectionId: "readiness-levels" },
      { heading: "Technology Development Strategy (Example)", sectionId: "development-strategy" },
      { heading: "Performance Risks (Examples)", sectionId: "risks-exit" },
      { heading: "STAKEHOLDERS ROLES & RESPONSIBILITIES (Example)", sectionId: "stakeholders" },
      { heading: "PROGRAM PLAN", sectionId: "program-plan" },
    ];

    for (const target of sectionTargets) {
      const content = sectionById.get(target.sectionId);
      if (content) documentXml = replaceSectionExample(documentXml, target.heading, content);
    }

    documentXml = clearTemplateGuidance(documentXml);
    await fs.writeFile(documentPath, documentXml, "utf8");

    const sharedStringsPath = path.join(xlsxDirectory, "xl", "sharedStrings.xml");
    let sharedStrings = await fs.readFile(sharedStringsPath, "utf8");
    sharedStrings = replaceSpreadsheetText(sharedStrings, {
      "SBIR Firm Name / SBIR Topic No. xxxx-xxx and Sponsoring Program Funding Development Plan": `${companyName} / SBIR Topic No. ${input.opportunity.topic} and Sponsoring Program Funding Development Plan`,
      "SBIR Firm / SBIR Topic No. xxxx-xxx and Sponsoring Program  Funding Development Plan": `${companyName} / SBIR Topic No. ${input.opportunity.topic} and Sponsoring Program Funding Development Plan`,
      "No. xxxx-xxx": `No. ${input.opportunity.topic}`,
      "xxxx-xxx": input.opportunity.topic,
      "SBIR Program Funding =": `SBIR Program Funding = $${input.opportunity.awardCeiling.toLocaleString("en-US")}`,
      "Non SBIR/PM Funding =": "Non SBIR/PM Funding = [Confirm sponsor funding]",
      "Total Funding required =": "Total Funding required = [Confirm total transition funding]",
      "FYxx Cost ($M)": "[Confirm FY] Cost ($M)",
      "PMA-xxx": sponsorPlaceholder,
    });
    await fs.writeFile(sharedStringsPath, sharedStrings, "utf8");

    await Promise.all([
      createArchive(docxDirectory, filledDocxPath),
      createArchive(xlsxDirectory, filledXlsxPath),
    ]);
    await execFileAsync("zip", ["-q", packagePath, path.basename(filledDocxPath), path.basename(filledXlsxPath)], { cwd: root });

    return {
      filename: packageName,
      bytes: await fs.readFile(packagePath),
    };
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}