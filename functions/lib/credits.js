// Who to thank for photos or a transcript, used for magazines and for editions of albums and singles.
// Each credit is { name, type: "none" | "profile" | "social", url }. No name means no credit.
function cleanCredit(sent) {
  const name = String(sent?.name ?? "").trim().replace(/^@/, "");
  if (!name) return {};
  if (name.length > 100) return { error: "That credit is too long (100 characters at most)." };
  const type = ["profile", "social"].includes(sent.type) ? sent.type : "none";
  if (type !== "social") return { credit: { name, type } };
  const url = String(sent.url ?? "").trim();
  if (!/^https:\/\/\S+$/i.test(url) || url.length > 300) return { error: "The credit link should start with https://" };
  return { credit: { name, type, url } };
}

// a list of credits without the empty ones, or the first problem found
export function cleanCredits(sent) {
  const people = [sent ?? []].flat();
  if (people.length > 20) return { error: "Credit up to 20 people." };
  const credits = people.map(cleanCredit);
  const problem = credits.find(({ error }) => error);
  return problem || { credits: credits.map(({ credit }) => credit).filter(Boolean) };
}
