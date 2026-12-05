import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const publicSources = [
  {
    title: "ComLab public landing page",
    url: "/",
    content: "What you can do with ComLab includes PC Logs for workstation activity, equipment records, condition reports, maintenance, and borrowing requests. Students can review PC station activity, report equipment problems, and track requests. Faculty can manage laboratory schedules and equipment requests. Laboratory staff manage inventory and maintenance workflows. Access depends on the account role.",
  },
  {
    title: "Registration page",
    url: "/register",
    content: "ComLab registration is for student accounts. Registration asks for a full name, email address, password, Student ID, program, year level, and section. Manual registration sends an email verification code. A user who scanned an equipment QR can continue to that item's borrow request after registering and verifying the account.",
  },
  {
    title: "Login page",
    url: "/login",
    content: "Sign in to ComLab with the email address and password on your account. Google or Facebook sign-in may be available when configured. Scanning a supported PC station QR or equipment QR before signing in continues to the related workflow after authentication.",
  },
  {
    title: "ComLab site footer",
    url: "/",
    content: "ComLab provides links to the Privacy Policy and Terms of Service.",
  },
  { file: "public/privacy-policy.html", title: "Privacy Policy", url: "/privacy-policy.html" },
  { file: "public/terms-of-service.html", title: "Terms of Service", url: "/terms-of-service.html" }
];

const stopWords = new Set([
  "about", "ang", "ano", "are", "can", "daw", "for", "from", "how", "is", "ito",
  "may", "na", "ng", "nito", "of", "on", "or", "sa", "the", "this", "to", "what",
  "when", "where", "which", "who", "with", "yung", "comlab", "system"
]);

const normalizeSearchTerm = (term) => {
  if (term.length > 4 && term.endsWith("ies")) return `${term.slice(0, -3)}y`;
  if (term.length > 4 && term.endsWith("s") && !term.endsWith("ss")) return term.slice(0, -1);
  return term;
};

const getSearchTerms = (value) => String(value || "")
  .toLocaleLowerCase()
  .match(/[\p{L}\p{N}@._+-]{2,}/gu)
  ?.map(normalizeSearchTerm)
  .filter((term) => !stopWords.has(term)) || [];

const extractVisibleText = (source) => source
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
  .replace(/\{\{[\s\S]*?\}\}/g, " ")
  .replace(/<\/(h[1-6]|p|li|section|article|div|footer|header|label|button|a)>/gi, "\n")
  .replace(/<[^>]*>/g, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&nbsp;/gi, " ")
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">")
  .replace(/[ \t\f\v]+/g, " ")
  .replace(/\s*\n\s*/g, "\n")
  .replace(/\n{2,}/g, "\n")
  .trim();

const getChunks = (text, maxLength = 1000) => {
  const sentences = text.split(/\n+|(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  const chunks = [];
  let chunk = "";
  for (const sentence of sentences) {
    if (chunk && chunk.length + sentence.length + 1 > maxLength) {
      chunks.push(chunk);
      chunk = "";
    }
    chunk = chunk ? `${chunk} ${sentence}` : sentence;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
};

const getSourceText = async (source) => {
  let content = source.content || await readFile(path.join(projectRoot, source.file), "utf8");
  if (source.file?.startsWith("public/")) {
    content = content.replace(/<footer\b[^>]*>[\s\S]*?<\/footer\s*>/gi, " ");
  }
  return extractVisibleText(content);
};

export const retrievePublicComlabKnowledge = async (question) => {
  const terms = [...new Set(getSearchTerms(question))];
  if (!terms.length) return [];

  const documents = await Promise.all(publicSources.map(async (source) => {
    return {
      ...source,
      chunks: getChunks(await getSourceText(source), 600)
    };
  }));

  if (/\bwhat can (i|we|you) do\b|\bwhat.*features\b|\btell me about (this )?system\b/i.test(question)) {
    const landingPage = documents.find((document) => document.url === "/" && document.title === "ComLab public landing page");
    return landingPage.chunks.slice(0, 5).map((content) => ({
      title: landingPage.title,
      url: landingPage.url,
      content,
      score: 1
    }));
  }

  return documents.flatMap((document) => document.chunks.map((content) => {
    const searchableTerms = new Set(getSearchTerms(content));
    const titleTerms = new Set(getSearchTerms(document.title));
    const matchedTerms = terms.filter((term) => searchableTerms.has(term));
    const titleMatches = terms.filter((term) => titleTerms.has(term));
    const containsPublishedEmail = /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(content);
    const emailIntent = /\b(e-?mail|mail address|contact)\b/i.test(question);
    return {
      title: document.title,
      url: document.url,
      content,
      score: matchedTerms.length + titleMatches.length * 0.1 + (emailIntent && containsPublishedEmail ? 3 : 0)
    };
  }))
    .filter((chunk) => chunk.score > 0)
    .sort((left, right) => right.score - left.score || left.content.length - right.content.length)
    .slice(0, 5);
};
