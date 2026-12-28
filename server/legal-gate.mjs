// The legal gate's printed sentences and the one rule on what it may hold. A leaf module: the writer's rules, the editor,
// the checker and the code that prints the gate all read it.

// The stop code prints under a counsel question, by what waits for the answer.
export const LEGAL_GATES=Object.freeze({
 workflow:Object.freeze({lead:'Legal gate before this goes live',stop:'It does not go live until that answer is in.'}),
 ai_step:Object.freeze({lead:'Legal gate before the AI step goes live',stop:'Only the AI step waits for that answer; until it is in, do that step by hand and run the rest as written.'})});

// What may narrow a gate to the AI step (review, 28 Dec 2026): a model reads the question; code only defaults to the whole.
export const LEGAL_WAITS_RULE='legal_waits is ai_step ONLY when the one open question is whether the AI tool itself may read or process the material, and the same work done by hand needs no answer. Every other question is workflow: whether something may be sent or to whom, whether a claim may be made, consent to contact, what may be collected, kept or shared, a licence, money. So is a question that asks more than one thing, and any case you are not sure of.';
