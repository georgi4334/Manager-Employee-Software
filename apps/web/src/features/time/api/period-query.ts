export const periodQuery = (p: { from: string; to: string; projectId: string }) => {
  const query = new URLSearchParams({ from: p.from, to: p.to });
  if (p.projectId) query.set('projectId', p.projectId);
  return query;
};
