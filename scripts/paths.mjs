export function checkMasteryRoutes(start, beats, { content, requireValue, current } = {}) {
  requireValue ??= (ok, where, message) => { if (!ok) throw new Error(where + ": " + message); };
  const guards = [...beats.values()].filter(beat => beat.type === "branch");
  const skills = [...new Set(guards.map(beat => beat.skill ? "skill:" + beat.skill : "wrong:" + beat.misconception))];
  const masks = new Map(skills.map((skill, index) => [skill, 1n << BigInt(index)]));
  const states = new Map();
  const queue = [];
  const endings = [];
  const detours = new Map();
  function enter(id, earned, previous) {
    const key = id + ":" + earned;
    let state = states.get(key);
    if (!state) {
      requireValue(states.size < 20000, "plan", "too many distinct mastery states; simplify the skill branches");
      state = { key, id, earned, incoming: [], outgoing: [] };
      states.set(key, state);
      queue.push(state);
    }
    if (previous) {
      state.incoming.push(previous);
      states.get(previous).outgoing.push(key);
    }
    return key;
  }
  const initial = [...(current?.skills ?? []).map(id => "skill:" + id),
    ...(current?.misconceptions ?? []).map(id => "wrong:" + id)];
  enter(start, initial.reduce((bits, id) => bits | (masks.get(id) ?? 0n), 0n));
  for (let index = 0; index < queue.length; index++) {
    const { key, id, earned } = queue[index];
    const beat = beats.get(id);
    switch (beat.type) {
      case "end":
        endings.push(key);
        break;
      case "free-response":
      case "mcq": {
        const grants = (beat.grants ?? []).reduce((bits, skill) => bits | (masks.get("skill:" + skill) ?? 0n), earned);
        const wrong = Object.entries(beat.misconceptions ?? {});
        const cleared = wrong.reduce((bits, [id]) => bits & ~(masks.get("wrong:" + id) ?? 0n), grants);
        enter(beat.next, cleared, key);
        const choices = content?.beats[id].choices;
        if (!detours.has(id)) detours.set(id, new Set());
        const targets = detours.get(id);
        if (!choices || choices.some(choice => !choice.correct && !choice.misconception)) targets.add(enter(beat.onWrong, earned, key));
        for (const [misconception, target] of wrong) targets.add(enter(target, earned | (masks.get("wrong:" + misconception) ?? 0n), key));
        break;
      }
      case "branch":
        enter(earned & masks.get(beat.skill ? "skill:" + beat.skill : "wrong:" + beat.misconception) ? beat.ifMet : beat.ifMissing, earned, key);
        break;
      default:
        enter(beat.next, earned, key);
    }
  }
  for (const [checkpoint, targets] of detours) {
    const remaining = new Map(queue.map(state => [state.key, state.outgoing.length]));
    const proven = new Set(queue.filter(state => state.id === checkpoint).map(state => state.key));
    const pending = [...proven];
    while (pending.length) {
      for (const previous of states.get(pending.pop()).incoming) {
        if (proven.has(previous)) continue;
        const exits = remaining.get(previous) - 1;
        remaining.set(previous, exits);
        if (exits === 0) {
          proven.add(previous);
          pending.push(previous);
        }
      }
    }
    requireValue([...targets].every(key => states.get(key).id !== checkpoint && proven.has(key)), `beat ${checkpoint}`,
      "the incorrect-answer detour must lead back to this question in every reachable learner state");
  }
  const reached = new Set(queue.map(state => state.id));
  if (!current) for (const id of beats.keys()) requireValue(reached.has(id), `beat ${id}`, "unreachable with the available skill grants");
  const canFinish = new Set();
  while (endings.length) {
    const key = endings.pop();
    if (canFinish.has(key)) continue;
    canFinish.add(key);
    endings.push(...states.get(key).incoming);
  }
  for (const state of queue) requireValue(canFinish.has(state.key), `beat ${state.id}`, "a reachable mastery state has no path to an ending");
}
