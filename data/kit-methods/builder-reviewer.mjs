// Kit method: one AI builds, a fresh one reviews against written checks, a person approves.
export default {
 id:'builder-reviewer',for:'business',
 title:'Build, then a fresh review, then your yes',
 rule:'- **Build, then a fresh review.** For anything that changes a system, a page, a workflow or a customer message: one AI chat builds it, a fresh chat (no memory of the build) reviews it against the written checks, and a person approves before it goes live. Use the builder-reviewer skill.',
 skill:`# Build, then a fresh review, then your yes

Use this whenever your AI builds or changes something real: a workflow, an automation, a page, a template, a customer message.

## 1. Write the checks first
Before any build, write 3 to 6 checks the finished work must pass, in plain words. Example: "The reply names the customer's order number", "Nothing is sent without my yes", "A wrong file is refused with a clear message". Save them with the job.

## 2. One chat builds
Give the builder the ask, the checks and the files it may touch. It builds the smallest version that passes the checks and says which checks it ran and what each showed.

## 3. A fresh chat reviews
Open a new chat (or a second AI) that has not seen the build. Give it only the ask, the checks and the result. Ask: "Review this as a hostile expert. For each check: pass or fail, with the line that proves it. Then list anything that could cost money, leak private data or break a promise." Never let the builder grade its own work.

## 4. Fix all of it in one round
Send every finding back to the builder at once, not one at a time. Then review again with a fresh chat.

## 5. A person says yes
Nothing goes live, is sent or touches an account until you, or whoever is named for that workflow, says yes. Note the date and what was approved.

## 6. Nothing left behind
A job is done only when every phase is built, the reviewer's findings are fixed and nothing for it is left open on OPEN-WORK.md. Anything not built goes on that list in the same answer: what, why, who has it, what it waits for. Ask the reviewer: "What was asked for that is not here, and is it on OPEN-WORK.md?"

## Never
- Never skip the review because the build "looks fine".
- Never weaken a check to make the work pass.
`};
