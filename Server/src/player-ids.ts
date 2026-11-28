// Player ids, shared by people (one per connection) and computer players, so
// they never clash. 0 is never used: it's the owner id of wild animals.

let nextId = 1;

export function nextPlayerId(): number {
  return nextId++;
}
