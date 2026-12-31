/** Finds posts that offer a job, from their words alone, so the same post always gets the same answer. English only. */

/** Someone looking for work uses many of the same words. */
const SEEKER = new RegExp([
  String.raw`#?\bopen\s?to\s?work\b`,
  String.raw`\bhire me\b`,
  String.raw`\b(?:i'?m|i am|am|been) (?:\w+ ){0,3}(?:looking|searching|open|seeking) (?:for |to )?(?:\w+[ -]){0,5}(?:jobs?|roles?|opportunit(?:y|ies)|positions?|internships?)\b`,
].join('|'), 'i');

const NOT = String.raw`(?<!\b(?:not|nobody|no one|who|why|stopped|if|when|how|isn't|aren't|never) (?:\w+ )?)`;
/** Any one of these is enough. */
const OFFER = new RegExp([
  // "We're hiring", "Acme is actively hiring", but not "nobody is hiring"
  String.raw`${NOT}(?:\b(?:is|are|am|now|currently|actively|also|still|urgently)|'(?:re|m|s)) hiring\b(?! (?:manag|process|freeze))`,
  // "Acme Hiring | Software Engineer", "Hiring: SDE 2"
  String.raw`\bhiring(?: alert)?\s?[|:!🚨]`,
  // "URGENT HIRING Job Title: ..."
  String.raw`^[^\p{L}#]*(?:urgent|immediate|mega|walk-?in) hiring\b`,
  // A post that opens with "Hiring ..."
  String.raw`^[^\p{L}#]*(?:urgent(?:ly)? |now )?hiring (?:an?|for|our|\d+|senior|junior|founding|remote|interns?|freshers|engineers|developers)\b(?! (?:attitude|culture|potential))`,
  // "Hiring Product Engineer"
  String.raw`^[^\p{L}#]*hiring (?!your|the|good|bad|great|right|more)(?:[\p{L}\d/&+.-]+ ){1,3}(?:engineers?|developers?|managers?|designers?|analysts?|architects?|scientists?|leads?|interns?|recruiters?|executives?)\b`,
  String.raw`#(?:we'?(?:a?re)?)?(?:now)?hiring(?:now|alert)?(?![\p{L}\p{N}])`,
  String.raw`#(?:job(?:alert|openings?|opportunit(?:y|ies)|vacanc(?:y|ies))|vacanc(?:y|ies))(?![\p{L}\p{N}])`,
  String.raw`\b(?:looking|want|need) to hire\b`,
  String.raw`\b(?:have|has|got|with) (?:an?|\d+|multiple|several|some|two|three|few) (?:\w+ )?(?:open(?:ing)?s?|vacant) ?(?:roles?|positions?|for)\b`,
  String.raw`\b(?:job|role|position) (?:openings?|vacanc(?:y|ies)|alert)\b`,
  String.raw`\b(?:immediate joiners?|interested candidates|urgent requirement)\b`,
  String.raw`\blooking for (?:an?|our|someone|\d+)\b[^.!?]{0,80} to join (?:our|my|us|the)\b`,
  String.raw`\b(?:dm|send|share|drop|e?mail|forward) (?:(?:me|us|over|your|ur|the|an?|updated|latest) ){0,4}(?:resumes?|cvs?)\b`,
  String.raw`\b(?:resumes?|cvs?) (?:to|at|on) \S+@`,
].join('|'), 'iu');

/** From a recruiter, less is enough. */
const HINT = /\b(?:openings? (?:in|for|at|with)|vacanc(?:y|ies)|apply (?:now|here|today|via|at)|hiring (?:for|an?)|open (?:roles?|positions?))\b/i;

/** The lines of a job ad, such as "Location: Pune". Two different ones make it an ad. */
const LINES = [/\b(?:experience|exp|yoe)\s?[:–-]/i, /\blocations?\s?[:–-]/i, /\b(?:ctc|salary|stipend|package|compensation)\s?[:–-]/i, /\b(?:roles?|positions?|job title|designation)\s?[:–-]/i, /\b(?:notice period|job type|eligibility|batch|qualification)\s?[:–-]/i];

export const offersJob = (text: string, byRecruiter: boolean) =>
  !SEEKER.test(text) && (OFFER.test(text) || LINES.filter((line) => line.test(text)).length >= 2 || (byRecruiter && HINT.test(text)));
