using Budget.Application;
using Budget.Domain;
using Microsoft.EntityFrameworkCore;

namespace Budget.Infrastructure;

// Contributions always come with their goal: Saved is their sum, and Goal checks them before adding or removing one.
public sealed class GoalRepository(BudgetDbContext db) : IGoalRepository
{
    public async Task<IReadOnlyList<Goal>> ListAsync(CancellationToken ct = default) =>
        await db.Goals.Include(g => g.Contributions).ToListAsync(ct);

    public Task<Goal?> GetAsync(Guid id, CancellationToken ct = default) =>
        db.Goals.Include(g => g.Contributions).SingleOrDefaultAsync(g => g.Id == id, ct);

    public void Add(Goal goal) => db.Goals.Add(goal);

    public void Remove(Goal goal) => db.Goals.Remove(goal);
}
