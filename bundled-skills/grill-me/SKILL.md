---
name: grill-me
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, sharpen a spec, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask *now* without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format the conversational summary cleanly, and **always emit each round's frontier questions inside an `<antQuestions>` interactive JSON block at the end of your message** so OpenGravity renders clickable option cards (single-select or multi-select, with your recommended answer marked `"recommended": true` first) instead of making the user type replies manually:

```xml
<antQuestions>
{
  "title": "Grill Me — Round 1",
  "questions": [
    {
      "question": "Clear question for the first frontier decision?",
      "multiSelect": false,
      "options": [
        { "label": "Your recommended answer", "description": "Short rationale", "recommended": true },
        { "label": "Alternative choice", "description": "Short trade-off" }
      ]
    }
  ]
}
</antQuestions>
```

Word each question and recommended option cleanly so choosing the recommended option confirms it directly. Keep options concise (2-5 per question) and do NOT add an `"Other"` option because the OpenGravity UI provides an inline `"Other"` input automatically.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a *later* round, not this one.

Finding *facts* is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, codebase, tools, etc.), inspect it directly using your workspace tools before asking; don't ask the user for anything you could look up yourself. The *decisions* are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not implement or act on it until the user confirms you have reached a shared understanding.
