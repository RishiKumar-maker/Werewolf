// One place where a player dies (night, vote, Sheriff). Win checks are the caller's job.
export function killPlayer(ctx, id, cause) {
  const p = ctx.byId.get(id);
  if (!p || !p.alive) return false;
  p.alive = false;
  p.priv.poison = null;
  p.priv.poisoned = false;
  ctx.st.nominees = ctx.st.nominees.filter((n) => n.id !== id);
  ctx.emit('death', { id, cause });
  return true;
}
